import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, ensureLibraryTables, libraryEntriesTable, gamesTable, usersTable } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

// Make sure the table exists before any library request runs.
router.use("/library", async (_req, _res, next) => {
  try {
    await ensureLibraryTables();
    next();
  } catch (err) {
    next(err);
  }
});

type AuthedRequest = Request & { user: typeof usersTable.$inferSelect };

function parseGameId(raw: unknown): number | null {
  const id = parseInt(String(raw), 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /library — the signed-in user's saved games, newest first.
router.get("/library", requireAuth, async (req, res): Promise<void> => {
  const user = (req as AuthedRequest).user;
  const rows = await db
    .select({
      id: gamesTable.id,
      title: gamesTable.title,
      coverImageUrl: gamesTable.coverImageUrl,
      gameUrl: gamesTable.gameUrl,
      slug: gamesTable.slug,
      category: gamesTable.category,
      authorUsername: usersTable.username,
      addedAt: libraryEntriesTable.addedAt,
    })
    .from(libraryEntriesTable)
    .innerJoin(gamesTable, eq(libraryEntriesTable.gameId, gamesTable.id))
    .innerJoin(usersTable, eq(gamesTable.authorId, usersTable.id))
    .where(eq(libraryEntriesTable.userId, user.id))
    .orderBy(desc(libraryEntriesTable.addedAt));

  res.json(rows.map((r) => ({ ...r, addedAt: r.addedAt.toISOString() })));
});

// POST /library/:gameId — add a game (idempotent).
router.post("/library/:gameId", requireAuth, async (req, res): Promise<void> => {
  const user = (req as AuthedRequest).user;
  const gameId = parseGameId(req.params.gameId);
  if (!gameId) { res.status(400).json({ error: "Geçersiz oyun" }); return; }

  const [game] = await db.select({ id: gamesTable.id }).from(gamesTable).where(eq(gamesTable.id, gameId));
  if (!game) { res.status(404).json({ error: "Oyun bulunamadı" }); return; }

  await db.insert(libraryEntriesTable).values({ userId: user.id, gameId }).onConflictDoNothing();
  res.status(201).json({ inLibrary: true });
});

// DELETE /library/:gameId — remove a game.
router.delete("/library/:gameId", requireAuth, async (req, res): Promise<void> => {
  const user = (req as AuthedRequest).user;
  const gameId = parseGameId(req.params.gameId);
  if (!gameId) { res.status(400).json({ error: "Geçersiz oyun" }); return; }

  await db
    .delete(libraryEntriesTable)
    .where(and(eq(libraryEntriesTable.userId, user.id), eq(libraryEntriesTable.gameId, gameId)));
  res.json({ inLibrary: false });
});

// Readable JSON error instead of an empty 500.
router.use((err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error("[library] request failed:", err);
  res.status(500).json({ error: `Sunucu hatası: ${msg}`.slice(0, 300) });
});

export default router;
