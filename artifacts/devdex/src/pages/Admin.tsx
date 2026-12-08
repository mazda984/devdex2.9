import React, { useState } from "react";
import { useLocation, Link } from "wouter";
import { useAuth } from "@/lib/auth";
import {
  useAdminUsers, useUpdateAdminUser, useBanUser, useUnbanUser, useAdminReports, useDismissReport, useAdminDeleteGame,
  useAdminAnnouncements, useCreateAnnouncement, useToggleAnnouncement, useDeleteAnnouncement,
  useAdminSponsors, useCreateSponsor, useToggleSponsor, useDeleteSponsor,
} from "@/lib/extra-api";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import type { User } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader } from "@/components/ui/Loader";
import { useToast } from "@/hooks/use-toast";
import { ShieldCheck, Coins, Flag, Trash2, X, Megaphone, Handshake } from "lucide-react";

export default function Admin() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: users, isLoading } = useAdminUsers();
  const updateUser = useUpdateAdminUser();
  const banUser = useBanUser();
  const unbanUser = useUnbanUser();
  const [dexbuxDraft, setDexbuxDraft] = useState<Record<number, string>>({});
  const { data: reports, isLoading: reportsLoading } = useAdminReports();
  const dismissReport = useDismissReport();
  const adminDeleteGame = useAdminDeleteGame();

  const { data: announcements, isLoading: annLoading } = useAdminAnnouncements();
  const createAnnouncement = useCreateAnnouncement();
  const toggleAnnouncement = useToggleAnnouncement();
  const deleteAnnouncement = useDeleteAnnouncement();
  const { data: sponsors, isLoading: sponsorsLoading } = useAdminSponsors();
  const createSponsor = useCreateSponsor();
  const toggleSponsor = useToggleSponsor();
  const deleteSponsor = useDeleteSponsor();
  const [annForm, setAnnForm] = useState({ message: "", linkUrl: "", hours: "" });
  const [sponsorForm, setSponsorForm] = useState({ name: "", tagline: "", imageUrl: "", linkUrl: "" });

  React.useEffect(() => {
    if (!authLoading && (!user || !user.isAdmin)) {
      setLocation("/");
    }
  }, [user, authLoading, setLocation]);

  if (authLoading || !user?.isAdmin) {
    return <div className="flex-1 flex items-center justify-center min-h-[60vh]"><Loader /></div>;
  }

  function toggleAdmin(id: number, current: boolean) {
    updateUser.mutate(
      { id, isAdmin: !current },
      {
        onSuccess: () => toast({ title: "Güncellendi" }),
        onError: (err: any) => toast({ title: "Güncellenemedi", description: err?.data?.error, variant: "destructive" }),
      },
    );
  }

  function handleBan(id: number) {
    banUser.mutate(
      { id, hours: 24 },
      {
        onSuccess: () => toast({ title: "Kullanıcı 24 saatliğine banlandı" }),
        onError: (err: any) => toast({ title: "Banlanamadı", description: err?.data?.error, variant: "destructive" }),
      },
    );
  }

  function handleUnban(id: number) {
    unbanUser.mutate(id, {
      onSuccess: () => toast({ title: "Ban kaldırıldı" }),
      onError: () => toast({ title: "Kaldırılamadı", variant: "destructive" }),
    });
  }

  function setDexbux(id: number) {
    const raw = dexbuxDraft[id];
    const value = parseInt(raw, 10);
    if (isNaN(value) || value < 0) {
      toast({ title: "Geçerli bir sayı gir", variant: "destructive" });
      return;
    }
    updateUser.mutate(
      { id, dexbux: value },
      {
        onSuccess: () => toast({ title: "DexBux güncellendi" }),
        onError: () => toast({ title: "Güncellenemedi", variant: "destructive" }),
      },
    );
  }

  function handleDismissReport(id: number) {
    dismissReport.mutate(id, {
      onSuccess: () => toast({ title: "Rapor kapatıldı" }),
      onError: () => toast({ title: "Kapatılamadı", variant: "destructive" }),
    });
  }

  function handleDeleteReportedGame(reportId: number, gameId: number) {
    adminDeleteGame.mutate(gameId, {
      onSuccess: () => {
        toast({ title: "Oyun silindi" });
        dismissReport.mutate(reportId);
      },
      onError: () => toast({ title: "Silinemedi", variant: "destructive" }),
    });
  }

  function submitAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annForm.message.trim()) { toast({ title: "Duyuru metni yaz", variant: "destructive" }); return; }
    const hours = parseFloat(annForm.hours);
    createAnnouncement.mutate(
      {
        message: annForm.message,
        linkUrl: annForm.linkUrl || undefined,
        expiresInHours: !isNaN(hours) && hours > 0 ? hours : undefined,
      },
      {
        onSuccess: () => { toast({ title: "Duyuru yayınlandı" }); setAnnForm({ message: "", linkUrl: "", hours: "" }); },
        onError: (err: any) => toast({ title: "Eklenemedi", description: err?.data?.error ?? err?.message ?? "Bilinmeyen hata", variant: "destructive" }),
      },
    );
  }

  function submitSponsor(e: React.FormEvent) {
    e.preventDefault();
    if (!sponsorForm.name.trim()) { toast({ title: "Sponsor adı yaz", variant: "destructive" }); return; }
    createSponsor.mutate(
      {
        name: sponsorForm.name,
        tagline: sponsorForm.tagline || undefined,
        imageUrl: sponsorForm.imageUrl || undefined,
        linkUrl: sponsorForm.linkUrl || undefined,
      },
      {
        onSuccess: () => { toast({ title: "Sponsor eklendi" }); setSponsorForm({ name: "", tagline: "", imageUrl: "", linkUrl: "" }); },
        onError: (err: any) => toast({ title: "Eklenemedi", description: err?.data?.error ?? err?.message ?? "Bilinmeyen hata", variant: "destructive" }),
      },
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 flex-1">
      <h1 className="text-4xl font-extrabold tracking-tight text-foreground flex items-center gap-3 mb-10">
        <ShieldCheck className="w-8 h-8 text-amber-500" />
        Admin Panel
      </h1>

      <Tabs defaultValue="moderation" className="w-full">
        <TabsList className="mb-8">
          <TabsTrigger value="moderation" className="gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Moderasyon</TabsTrigger>
          <TabsTrigger value="announcements" className="gap-1.5"><Megaphone className="w-3.5 h-3.5" /> Duyurular</TabsTrigger>
          <TabsTrigger value="sponsors" className="gap-1.5"><Handshake className="w-3.5 h-3.5" /> Sponsorluk</TabsTrigger>
        </TabsList>

        <TabsContent value="moderation">
      <div className="mb-10">
        <h2 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
          <Flag className="w-5 h-5 text-destructive" /> Reports
          {reports && reports.length > 0 && (
            <span className="text-xs font-bold bg-destructive text-destructive-foreground rounded-full px-2 py-0.5">
              {reports.length}
            </span>
          )}
        </h2>

        {reportsLoading ? (
          <div className="flex items-center justify-center py-10"><Loader /></div>
        ) : reports && reports.length > 0 ? (
          <div className="space-y-3">
            {reports.map((r: any) => (
              <div key={r.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-secondary shrink-0">
                  {r.game.coverImageUrl && (
                    <img src={r.game.coverImageUrl} alt={r.game.title} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/games/${r.game.id}`} className="font-bold text-foreground hover:text-primary transition-colors">
                    {r.game.title}
                  </Link>
                  <p className="text-sm text-muted-foreground truncate">
                    <span className="font-medium">{r.reporter.username}</span>: {r.reason}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" variant="outline" onClick={() => handleDismissReport(r.id)} disabled={dismissReport.isPending}>
                    <X className="w-3.5 h-3.5 mr-1" /> Reddet
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleDeleteReportedGame(r.id, r.game.id)} disabled={adminDeleteGame.isPending}>
                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Oyunu Sil
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Bekleyen rapor yok.</p>
        )}
      </div>

      <h2 className="text-xl font-bold text-foreground mb-4">Users</h2>

      {isLoading ? (
        <div className="flex items-center justify-center py-20"><Loader /></div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-4">Kullanıcı</th>
                <th className="p-4">Email</th>
                <th className="p-4">DexBux</th>
                <th className="p-4">Admin</th>
                <th className="p-4">Ban</th>
              </tr>
            </thead>
            <tbody>
              {users?.map((u: User) => (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="p-4 font-semibold text-foreground">{u.username}</td>
                  <td className="p-4 text-muted-foreground">{u.email}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <Coins className="w-4 h-4 text-amber-500" />
                      <Input
                        type="number"
                        className="w-24 h-8"
                        defaultValue={u.dexbux}
                        onChange={(e) =>
                          setDexbuxDraft((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                      />
                      <Button size="sm" variant="outline" onClick={() => setDexbux(u.id)} disabled={updateUser.isPending}>
                        Kaydet
                      </Button>
                    </div>
                  </td>
                  <td className="p-4">
                    <Button
                      size="sm"
                      variant={u.isAdmin ? "default" : "outline"}
                      onClick={() => toggleAdmin(u.id, u.isAdmin)}
                      disabled={updateUser.isPending}
                    >
                      {u.isAdmin ? "Admin ✓" : "Admin yap"}
                    </Button>
                  </td>
                  <td className="p-4">
                    {u.isAdmin ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (u as any).bannedUntil && new Date((u as any).bannedUntil) > new Date() ? (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-destructive font-semibold">
                          {new Date((u as any).bannedUntil).toLocaleString("tr-TR")}'e kadar
                        </span>
                        <Button size="sm" variant="outline" onClick={() => handleUnban(u.id)} disabled={unbanUser.isPending}>
                          Banı Kaldır
                        </Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="destructive" onClick={() => handleBan(u.id)} disabled={banUser.isPending}>
                        24s Banla
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </TabsContent>

        <TabsContent value="announcements">
          <p className="text-sm text-muted-foreground mb-4">
            Aktif duyuru varsa sitenin üstündeki barda duyuru gösterilir. Hiç aktif duyuru yoksa sponsorlar gösterilir.
          </p>
          <form onSubmit={submitAnnouncement} className="bg-card border border-border rounded-2xl p-4 mb-6 grid gap-3 md:grid-cols-[1fr_1fr_140px_auto] items-end">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Duyuru metni</label>
              <Input value={annForm.message} maxLength={300} onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })} placeholder="Yeni güncelleme yayında!" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Link (opsiyonel, https://)</label>
              <Input value={annForm.linkUrl} onChange={(e) => setAnnForm({ ...annForm, linkUrl: e.target.value })} placeholder="https://..." />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Süre (saat, ops.)</label>
              <Input type="number" min={0} value={annForm.hours} onChange={(e) => setAnnForm({ ...annForm, hours: e.target.value })} placeholder="24" />
            </div>
            <Button type="submit" disabled={createAnnouncement.isPending}>Yayınla</Button>
          </form>

          {annLoading ? (
            <div className="flex justify-center py-10"><Loader /></div>
          ) : announcements && announcements.length > 0 ? (
            <div className="space-y-3">
              {announcements.map((a) => {
                const expired = a.expiresAt && new Date(a.expiresAt) < new Date();
                return (
                  <div key={a.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                    <Megaphone className="w-5 h-5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground break-words">{a.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.linkUrl ? `${a.linkUrl} · ` : ""}
                        {a.expiresAt ? `Bitiş: ${new Date(a.expiresAt).toLocaleString("tr-TR")}` : "Süresiz"}
                        {expired ? " · süresi doldu" : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={a.isActive ? "default" : "outline"}
                      onClick={() => toggleAnnouncement.mutate({ id: a.id, isActive: !a.isActive })}
                      disabled={toggleAnnouncement.isPending}
                    >
                      {a.isActive ? "Aktif" : "Kapalı"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => deleteAnnouncement.mutate(a.id, { onSuccess: () => toast({ title: "Duyuru silindi" }) })}
                      disabled={deleteAnnouncement.isPending}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">Henüz duyuru yok.</p>
          )}
        </TabsContent>

        <TabsContent value="sponsors">
          <p className="text-sm text-muted-foreground mb-4">
            Sponsorlar, aktif duyuru olmadığı sürece üstteki barda dönüşümlü olarak gösterilir.
          </p>
          <form onSubmit={submitSponsor} className="bg-card border border-border rounded-2xl p-4 mb-6 grid gap-3 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] items-end">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Sponsor adı</label>
              <Input value={sponsorForm.name} maxLength={80} onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })} placeholder="Acme Games" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Slogan (ops.)</label>
              <Input value={sponsorForm.tagline} maxLength={160} onChange={(e) => setSponsorForm({ ...sponsorForm, tagline: e.target.value })} placeholder="Oyunun yeni adresi" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Logo URL (ops.)</label>
              <Input value={sponsorForm.imageUrl} onChange={(e) => setSponsorForm({ ...sponsorForm, imageUrl: e.target.value })} placeholder="https://.../logo.png" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Link (ops.)</label>
              <Input value={sponsorForm.linkUrl} onChange={(e) => setSponsorForm({ ...sponsorForm, linkUrl: e.target.value })} placeholder="https://..." />
            </div>
            <Button type="submit" disabled={createSponsor.isPending}>Ekle</Button>
          </form>

          {sponsorsLoading ? (
            <div className="flex justify-center py-10"><Loader /></div>
          ) : sponsors && sponsors.length > 0 ? (
            <div className="space-y-3">
              {sponsors.map((sp) => (
                <div key={sp.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-secondary shrink-0 flex items-center justify-center">
                    {sp.imageUrl ? <img src={sp.imageUrl} alt={sp.name} className="w-full h-full object-cover" /> : <Handshake className="w-5 h-5 text-muted-foreground" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-foreground">{sp.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{[sp.tagline, sp.linkUrl].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={sp.isActive ? "default" : "outline"}
                    onClick={() => toggleSponsor.mutate({ id: sp.id, isActive: !sp.isActive })}
                    disabled={toggleSponsor.isPending}
                  >
                    {sp.isActive ? "Aktif" : "Kapalı"}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => deleteSponsor.mutate(sp.id, { onSuccess: () => toast({ title: "Sponsor silindi" }) })}
                    disabled={deleteSponsor.isPending}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">Henüz sponsor yok.</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
