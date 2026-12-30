import { pgTable, serial, integer, timestamp, unique } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { gamesTable } from "./games";

// A game a user saved to their personal library (launcher). Rows are removed
// automatically when either the user or the game is deleted.
export const libraryEntriesTable = pgTable(
  "library_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    gameId: integer("game_id").notNull().references(() => gamesTable.id, { onDelete: "cascade" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.gameId)],
);

export type LibraryEntry = typeof libraryEntriesTable.$inferSelect;
