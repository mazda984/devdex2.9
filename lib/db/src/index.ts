import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool, { schema });

// --------------------------------------------------------------------------
// Self-healing migration for columns added after the initial deploy.
// Running `drizzle-kit push` by hand against production is easy to forget,
// so instead of erroring with "column does not exist" whenever the schema
// gets ahead of the live database, we make sure these specific columns
// exist as soon as the pool is created. This is intentionally narrow (just
// ALTER TABLE ... ADD COLUMN IF NOT EXISTS for the columns this app adds
// over time) rather than a general migration runner.
// --------------------------------------------------------------------------
async function ensureSchemaIsUpToDate() {
  try {
    await pool.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "avatar_item_type" text NOT NULL DEFAULT 'hat';
    `);
    await pool.query(`
      ALTER TABLE "catalog_items"
        ADD COLUMN IF NOT EXISTS "item_type" text NOT NULL DEFAULT 'hat';
    `);
    await pool.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "current_game_id" integer;
    `);
    await pool.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "current_activity_at" timestamptz;
    `);
    await pool.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "current_url" text;
    `);
    await pool.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "current_play_url" text;
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id"),
        "token_hash" text NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
  } catch (err) {
    // Don't crash the whole process over this — if the tables themselves
    // don't exist yet (fresh database), the normal app queries below will
    // surface a clearer error anyway.
    console.error("[db] Failed to auto-migrate missing columns:", err);
  }
}


// Announcements + sponsors tables (top bar). Kept separate from the block
// above so a failure in an unrelated older migration can never stop these
// from being created. Idempotent and memoised; the routes also call this
// before every use, so the tables appear even if the boot-time run failed.
let barTablesPromise: Promise<void> | null = null;
export function ensureBarTables(): Promise<void> {
  if (!barTablesPromise) {
    barTablesPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "announcements" (
          "id" serial PRIMARY KEY,
          "message" text NOT NULL,
          "link_url" text,
          "is_active" boolean NOT NULL DEFAULT true,
          "expires_at" timestamptz,
          "created_by" integer REFERENCES "users"("id"),
          "created_at" timestamptz NOT NULL DEFAULT now()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "sponsors" (
          "id" serial PRIMARY KEY,
          "name" text NOT NULL,
          "tagline" text,
          "image_url" text,
          "link_url" text,
          "is_active" boolean NOT NULL DEFAULT true,
          "sort_order" integer NOT NULL DEFAULT 0,
          "created_at" timestamptz NOT NULL DEFAULT now()
        );
      `);
    })().catch((err) => {
      barTablesPromise = null; // allow a retry on the next request
      console.error("[db] Failed to ensure announcements/sponsors tables:", err);
      throw err;
    });
  }
  return barTablesPromise;
}

ensureBarTables().catch(() => { /* logged above */ });


// Library (launcher) table. Same approach as ensureBarTables: idempotent,
// memoised, and called by the routes before every use so the table appears
// even if the boot-time migration failed.
let libraryTablesPromise: Promise<void> | null = null;
export function ensureLibraryTables(): Promise<void> {
  if (!libraryTablesPromise) {
    libraryTablesPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS "library_entries" (
          "id" serial PRIMARY KEY,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "game_id" integer NOT NULL REFERENCES "games"("id") ON DELETE CASCADE,
          "added_at" timestamptz NOT NULL DEFAULT now(),
          CONSTRAINT "library_entries_user_id_game_id_unique" UNIQUE ("user_id", "game_id")
        );
      `);
    })().catch((err) => {
      libraryTablesPromise = null;
      console.error("[db] Failed to ensure library_entries table:", err);
      throw err;
    });
  }
  return libraryTablesPromise;
}

ensureLibraryTables().catch(() => { /* logged above */ });

// Fire immediately when this module is first imported (i.e. on server boot),
// before any request handlers run.
export const schemaReady = ensureSchemaIsUpToDate();

export * from "./schema";
