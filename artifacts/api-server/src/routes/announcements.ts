import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, ensureBarTables, announcementsTable, sponsorsTable, usersTable } from "@workspace/db";
import { eq, desc, asc, and, or, isNull, gt } from "drizzle-orm";
import { requireAdmin } from "../lib/auth";

const router: IRouter = Router();

// Make sure the tables exist before any announcement/sponsor request runs.
router.use(["/announcements", "/admin/announcements", "/admin/sponsors"], async (_req, _res, next) => {
  try {
    await ensureBarTables();
    next();
  } catch (err) {
    next(err);
  }
});

function fmtAnnouncement(a: typeof announcementsTable.$inferSelect) {
  return {
    id: a.id,
    message: a.message,
    linkUrl: a.linkUrl,
    isActive: a.isActive,
    expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
  };
}

function fmtSponsor(s: typeof sponsorsTable.$inferSelect) {
  return {
    id: s.id,
    name: s.name,
    tagline: s.tagline,
    imageUrl: s.imageUrl,
    linkUrl: s.linkUrl,
    isActive: s.isActive,
    sortOrder: s.sortOrder,
    createdAt: s.createdAt.toISOString(),
  };
}

// Only allow http(s) links so nobody can plant javascript: URLs in the bar.
function cleanUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = v.trim();
  return /^https?:\/\//i.test(t) ? t.slice(0, 500) : null;
}

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

// GET /announcements/bar — public. Active announcements win; if there are
// none, the active sponsors are shown instead.
router.get("/announcements/bar", async (_req, res): Promise<void> => {
  try {
    const now = new Date();
    const anns = await db
      .select()
      .from(announcementsTable)
      .where(and(eq(announcementsTable.isActive, true), or(isNull(announcementsTable.expiresAt), gt(announcementsTable.expiresAt, now))))
      .orderBy(desc(announcementsTable.createdAt))
      .limit(5);

    if (anns.length > 0) {
      res.json({ mode: "announcements", announcements: anns.map(fmtAnnouncement), sponsors: [] });
      return;
    }

    const spons = await db
      .select()
      .from(sponsorsTable)
      .where(eq(sponsorsTable.isActive, true))
      .orderBy(asc(sponsorsTable.sortOrder), desc(sponsorsTable.createdAt))
      .limit(10);

    res.json({
      mode: spons.length > 0 ? "sponsors" : "none",
      announcements: [],
      sponsors: spons.map(fmtSponsor),
    });
  } catch {
    // Tables may not exist yet on a fresh DB — the bar just stays hidden.
    res.json({ mode: "none", announcements: [], sponsors: [] });
  }
});

// ---------------- Admin: announcements ----------------

router.get("/admin/announcements", requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db.select().from(announcementsTable).orderBy(desc(announcementsTable.createdAt));
  res.json(rows.map(fmtAnnouncement));
});

router.post("/admin/announcements", requireAdmin, async (req, res): Promise<void> => {
  const { message, linkUrl, expiresInHours } = req.body as { message?: string; linkUrl?: string; expiresInHours?: number };
  const msg = cleanText(message, 300);
  if (!msg) { res.status(400).json({ error: "Duyuru metni gerekli" }); return; }

  const expiresAt =
    typeof expiresInHours === "number" && expiresInHours > 0
      ? new Date(Date.now() + Math.min(expiresInHours, 24 * 365) * 60 * 60 * 1000)
      : null;

  const user = (req as Request & { user: typeof usersTable.$inferSelect }).user;
  const [row] = await db
    .insert(announcementsTable)
    .values({ message: msg, linkUrl: cleanUrl(linkUrl), expiresAt, createdBy: user.id })
    .returning();
  res.status(201).json(fmtAnnouncement(row));
});

router.patch("/admin/announcements/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(404).json({ error: "Not found" }); return; }
  const { isActive } = req.body as { isActive?: boolean };
  if (typeof isActive !== "boolean") { res.status(400).json({ error: "isActive gerekli" }); return; }
  const [row] = await db.update(announcementsTable).set({ isActive }).where(eq(announcementsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "Duyuru bulunamadı" }); return; }
  res.json(fmtAnnouncement(row));
});

router.delete("/admin/announcements/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(404).json({ error: "Not found" }); return; }
  await db.delete(announcementsTable).where(eq(announcementsTable.id, id));
  res.json({ success: true });
});

// ---------------- Admin: sponsors ----------------

router.get("/admin/sponsors", requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db.select().from(sponsorsTable).orderBy(asc(sponsorsTable.sortOrder), desc(sponsorsTable.createdAt));
  res.json(rows.map(fmtSponsor));
});

router.post("/admin/sponsors", requireAdmin, async (req, res): Promise<void> => {
  const { name, tagline, imageUrl, linkUrl, sortOrder } = req.body as {
    name?: string; tagline?: string; imageUrl?: string; linkUrl?: string; sortOrder?: number;
  };
  const n = cleanText(name, 80);
  if (!n) { res.status(400).json({ error: "Sponsor adı gerekli" }); return; }
  const [row] = await db
    .insert(sponsorsTable)
    .values({
      name: n,
      tagline: cleanText(tagline, 160),
      imageUrl: cleanUrl(imageUrl),
      linkUrl: cleanUrl(linkUrl),
      sortOrder: typeof sortOrder === "number" && Number.isInteger(sortOrder) ? sortOrder : 0,
    })
    .returning();
  res.status(201).json(fmtSponsor(row));
});

router.patch("/admin/sponsors/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(404).json({ error: "Not found" }); return; }
  const { isActive } = req.body as { isActive?: boolean };
  if (typeof isActive !== "boolean") { res.status(400).json({ error: "isActive gerekli" }); return; }
  const [row] = await db.update(sponsorsTable).set({ isActive }).where(eq(sponsorsTable.id, id)).returning();
  if (!row) { res.status(404).json({ error: "Sponsor bulunamadı" }); return; }
  res.json(fmtSponsor(row));
});

router.delete("/admin/sponsors/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(404).json({ error: "Not found" }); return; }
  await db.delete(sponsorsTable).where(eq(sponsorsTable.id, id));
  res.json({ success: true });
});

// Return a readable JSON error (instead of an empty 500) so the admin UI can
// show what actually went wrong.
router.use((err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error("[announcements] request failed:", err);
  res.status(500).json({ error: `Sunucu hatası: ${msg}`.slice(0, 300) });
});

export default router;
