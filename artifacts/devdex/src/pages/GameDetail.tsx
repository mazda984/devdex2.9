import React, { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetGame,
  getGetGameQueryKey,
  useDeleteGame,
  getGetUserGamesQueryKey,
  getListGamesQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { Loader } from "@/components/ui/Loader";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Play, Calendar, User as UserIcon, Tag, ExternalLink, X, Share2, Gamepad2, Trash2, Maximize, Minimize, MessageSquare, Send, Flag, Library as LibraryIcon, Check } from "lucide-react";
import { createPortal } from "react-dom";
import { format, formatDistanceToNow } from "date-fns";
import { useGameComments, useCreateGameComment, useDeleteGameComment, useReportGame, sendPresenceHeartbeat, stopPresence, useLibrary, useAddToLibrary, useRemoveFromLibrary } from "@/lib/extra-api";
import { Textarea } from "@/components/ui/textarea";

// Only devdex2s's own externally-embedded games (krunker.io, etc.) get "join
// my friend's exact server" support. devdexstudio3d games already put everything
// that matters (map + room) in gameUrl itself, so tracking a live sub-URL for
// them would be redundant and could interfere with their own room system.
function isDevdexStudio3DUrl(url: string) {
  return /devdexstudio3d/i.test(url);
}

function GameOverlay({ title, coverImageUrl, authorUsername, gameUrl, gameId, joinUrl, onClose }: { title: string; coverImageUrl?: string | null; authorUsername?: string; gameUrl: string; gameId: number; joinUrl?: string | null; onClose: () => void }) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showShareBox, setShowShareBox] = useState(false);
  const [shareInput, setShareInput] = useState("");
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const trackLiveUrl = !isDevdexStudio3DUrl(gameUrl);
  // If we got here via a friend's "Join" button with their exact server URL
  // captured, start there instead of the game's default landing URL.
  const [liveUrl, setLiveUrl] = useState(() => (trackLiveUrl && joinUrl ? joinUrl : gameUrl));

  // Presence: let this player's friends see "playing <title>" + a Join button
  // that lands them on the exact same URL (e.g. the same server/room), not just
  // the game's front page. Two ways this gets filled in:
  // 1. Automatic: the game itself postMessage({ type: 'devdex:url', url: ... })'s
  //    its current URL to us whenever it changes - most third-party games don't
  //    do this, since it requires them knowing about devdex2s specifically.
  // 2. Manual (see the "Share my server" box below): the player pastes in the
  //    link/code the GAME's own UI shows them (most multiplayer io-games have a
  //    "copy invite link" button somewhere) - this always works regardless of
  //    whether the game cooperates with #1, because it's the player doing it,
  //    not us reading across the cross-origin boundary.
  useEffect(() => {
    if (!trackLiveUrl) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data && data.type === "devdex:url" && typeof data.url === "string") {
        setLiveUrl(data.url);
        setShareConfirmed(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [trackLiveUrl]);

  useEffect(() => {
    const send = () => sendPresenceHeartbeat(gameId, trackLiveUrl ? liveUrl : undefined).catch(() => {});
    send();
    const interval = setInterval(send, 20_000);
    return () => {
      clearInterval(interval);
      stopPresence().catch(() => {});
    };
  }, [gameId, trackLiveUrl, liveUrl]);

  const submitShareUrl = () => {
    const raw = shareInput.trim();
    if (!raw) return;
    // Accept either a full URL they pasted, or just a bare room code (e.g. "DZ9SD4")
    // typed by hand - in that case we can't know the game's exact URL scheme
    // (query param vs #hash), so we just keep the current liveUrl but at least
    // surface the code was entered. A pasted full URL (http/https) is what
    // actually lets Join take a friend to the right place.
    if (/^https?:\/\//i.test(raw)) {
      setLiveUrl(raw);
    }
    setShareConfirmed(true);
    setShowShareBox(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.fullscreenElement) onClose(); };
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.body.style.overflow = "";
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [onClose]);

  // Loading screen: shown for a fixed short window regardless of whether the
  // iframe itself has actually finished loading (waiting on the iframe's own
  // 'load' event turned out to be unreliable for cross-origin games - it can
  // fire almost instantly for the shell page while the real game keeps
  // loading after, or not fire in a way we can observe at all).
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIsLoading(false), 1500);
    return () => clearTimeout(t);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return createPortal(
    <div ref={containerRef} className="fixed inset-0 z-[9999] flex flex-col bg-black">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 h-12 bg-black/80 backdrop-blur-sm border-b border-white/10 flex-shrink-0">
        <span className="text-white font-semibold text-sm truncate">{title}</span>
        <div className="flex items-center gap-1">
          {trackLiveUrl && (
            <button
              onClick={() => setShowShareBox((v) => !v)}
              className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-semibold transition-colors ${
                shareConfirmed ? "text-green-400 hover:bg-white/10" : "text-white/70 hover:text-white hover:bg-white/10"
              }`}
              title="Arkadaşların seni bu sunucuda bulabilsin"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">{shareConfirmed ? "Sunucun paylaşıldı" : "Sunucunu paylaş"}</span>
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            className="flex items-center justify-center w-9 h-9 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            title={isFullscreen ? "Tam ekrandan çık" : "Tam ekran"}
          >
            {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </button>
          <button
            onClick={onClose}
            className="flex items-center justify-center w-9 h-9 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close game"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {showShareBox && trackLiveUrl && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 px-4 py-3 bg-neutral-900 border-b border-white/10 flex-shrink-0">
          <p className="text-xs text-white/60 sm:max-w-xs">
            Oyunun kendi arayüzünde bir "davet linki kopyala" seçeneği varsa, o linki buraya yapıştır — arkadaşların "Katıl"a bastığında doğrudan bu sunucuya/odaya düşsün.
          </p>
          <div className="flex flex-1 gap-2">
            <input
              type="text"
              value={shareInput}
              onChange={(e) => setShareInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitShareUrl(); }}
              placeholder={`örn. ${gameUrl}#DZ9SD4`}
              className="flex-1 bg-black/40 border border-white/20 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-primary"
            />
            <Button size="sm" onClick={submitShareUrl} className="font-semibold shrink-0">
              Kaydet
            </Button>
          </div>
        </div>
      )}
      {/* Game iframe */}
      <iframe
        src={liveUrl}
        className="flex-1 w-full border-none"
        title={title}
        allow="fullscreen; gamepad; autoplay"
      />

      {/* Loading screen - shown over the iframe until it's ready. Styled like a
          classic game-platform loading splash: blurred cover art background,
          a glowing rounded cover-image card, the title/author, and a spinning
          logo in the bottom-right corner. */}
      {isLoading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black overflow-hidden">
          {coverImageUrl && (
            <div
              className="absolute inset-0 bg-cover bg-center opacity-40 blur-2xl scale-110"
              style={{ backgroundImage: `url(${coverImageUrl})` }}
            />
          )}
          <div className="absolute inset-0 bg-black/60" />

          <div className="relative flex flex-col items-center gap-6 px-6">
            <div className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-2xl overflow-hidden shadow-[0_0_70px_14px_rgba(255,255,255,0.15)] ring-1 ring-white/20">
              {coverImageUrl ? (
                <img src={coverImageUrl} alt={title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-neutral-800 flex items-center justify-center">
                  <Gamepad2 className="w-16 h-16 text-white/30" />
                </div>
              )}
            </div>
            <div className="text-center">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">{title}</h2>
              {authorUsername && <p className="text-white/50 text-sm mt-1.5">{authorUsername} tarafından</p>}
            </div>
          </div>

          <div className="absolute bottom-6 right-6 w-11 h-11 sm:w-14 sm:h-14">
            <img
              src={`${import.meta.env.BASE_URL}assets/devdex-logo.png`}
              alt="Devdex"
              className="w-full h-full animate-spin drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]"
              style={{ animationDuration: "1.8s" }}
            />
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

function LibraryButton({ gameId }: { gameId: number }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: library } = useLibrary(!!user);
  const add = useAddToLibrary();
  const remove = useRemoveFromLibrary();
  const inLibrary = !!library?.some((g) => g.id === gameId);
  const busy = add.isPending || remove.isPending;

  const onClick = () => {
    if (!user) {
      toast({ title: "Giriş yapman gerekiyor", description: "Kütüphaneye eklemek için önce giriş yap." });
      setLocation("/login");
      return;
    }
    if (inLibrary) {
      remove.mutate(gameId, {
        onSuccess: () => toast({ title: "Kütüphaneden çıkarıldı" }),
        onError: () => toast({ title: "Çıkarılamadı", variant: "destructive" }),
      });
    } else {
      add.mutate(gameId, {
        onSuccess: () => toast({ title: "Kütüphaneye eklendi", description: "Kütüphane sayfasından oynayabilirsin." }),
        onError: (err: any) => toast({ title: "Eklenemedi", description: err?.data?.error ?? err?.message, variant: "destructive" }),
      });
    }
  };

  return (
    <Button
      variant={inLibrary ? "default" : "outline"}
      className={inLibrary ? "w-full col-span-2" : "w-full col-span-2 bg-background"}
      onClick={onClick}
      disabled={busy}
      title={inLibrary ? "Kütüphaneden çıkar" : undefined}
    >
      {inLibrary ? <Check className="w-4 h-4 mr-2" /> : <LibraryIcon className="w-4 h-4 mr-2" />}
      {inLibrary ? "Kütüphanede" : "Kütüphaneye Ekle"}
    </Button>
  );
}

export default function GameDetail() {
  const { id } = useParams();
  const gameId = parseInt(id || "0", 10);
  const [, setLocation] = useLocation();
  const [isPlaying, setIsPlaying] = useState(false);
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // "Join" button on a friend's Home page links here with ?join=1 (and, for
  // devdex2s's own externally-embedded games, &url=<their exact server URL>),
  // which auto-opens the game overlay immediately instead of making them
  // click Play again, and drops them on the same server as their friend.
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("join") === "1") {
      setIsPlaying(true);
      const url = params.get("url");
      if (url) {
        try { setJoinUrl(decodeURIComponent(url)); } catch (e) { setJoinUrl(url); }
      }
    }
  }, []);

  const { data: game, isLoading, error } = useGetGame(gameId, {
    query: {
      enabled: !!gameId,
      queryKey: getGetGameQueryKey(gameId)
    }
  });

  const deleteGame = useDeleteGame({
    mutation: {
      onSuccess: () => {
        toast({ title: "Oyun silindi" });
        if (game) {
          queryClient.invalidateQueries({ queryKey: getGetUserGamesQueryKey(game.authorId) });
        }
        queryClient.invalidateQueries({ queryKey: getListGamesQueryKey() });
        setLocation(currentUser ? `/profile/${currentUser.id}` : "/games");
      },
      onError: () => {
        toast({
          title: "Oyun silinemedi",
          description: "Bir hata oluştu, lütfen tekrar dene.",
          variant: "destructive",
        });
      },
    },
  });

  const isOwner = !!currentUser && !!game && currentUser.id === game.authorId;
  const reportGame = useReportGame();
  const [reportReason, setReportReason] = useState("");

  if (isLoading) {
    return <div className="flex-1 flex items-center justify-center min-h-[60vh]"><Loader /></div>;
  }

  if (error || !game) {
    return (
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-3xl font-bold mb-4 text-foreground">Game Not Found</h1>
        <p className="text-muted-foreground mb-8">The requested game could not be found.</p>
        <Button onClick={() => setLocation("/games")}>Return to Games</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full flex-1 bg-background">
      {/* Header / Cover */}
      <div className="w-full h-[40vh] md:h-[50vh] relative bg-muted border-b border-border overflow-hidden">
        {game.coverImageUrl ? (
          <img 
            src={game.coverImageUrl} 
            alt={game.title} 
            className="w-full h-full object-cover opacity-50 blur-md scale-110"
          />
        ) : (
          <div className="w-full h-full bg-secondary/80"></div>
        )}
        
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent" />
        
        <div className="absolute inset-0 container mx-auto px-4 flex flex-col justify-end pb-8 z-10">
          <div className="flex flex-col md:flex-row gap-6 md:gap-8 items-end">
            <div className="w-32 h-32 md:w-48 md:h-48 rounded-2xl border-4 border-background bg-card overflow-hidden shadow-lg flex-shrink-0 relative z-20">
              {game.coverImageUrl ? (
                <img src={game.coverImageUrl} alt={game.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-secondary">
                  <Gamepad2 className="w-16 h-16 text-muted-foreground/40" />
                </div>
              )}
            </div>
            
            <div className="flex-1 space-y-3 pb-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {game.category && (
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground bg-secondary px-2.5 py-1 rounded-md">
                    {game.category}
                  </span>
                )}
                {game.featured && (
                  <span className="text-xs font-bold uppercase tracking-wider text-accent-foreground bg-accent px-2.5 py-1 rounded-md shadow-sm">
                    Featured
                  </span>
                )}
              </div>
              <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">{game.title}</h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground font-medium">
                <button className="flex items-center gap-1.5 hover:text-foreground transition-colors cursor-pointer" onClick={() => setLocation(`/profile/${game.authorId}`)}>
                  {game.author?.avatarUrl ? (
                    <img src={game.author.avatarUrl} alt={game.author.username} className="w-6 h-6 rounded-full object-cover border border-border" />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center border border-border">
                      <UserIcon className="w-3 h-3" />
                    </div>
                  )}
                  {game.author?.username}
                </button>
                <span>&bull;</span>
                <span className="flex items-center gap-1.5">
                  <Play className="w-4 h-4" /> {game.playCount.toLocaleString()} plays
                </span>
              </div>
            </div>
            
            <div className="flex-shrink-0 pb-2 w-full md:w-auto">
              <Button size="lg" className="w-full md:w-auto font-bold h-14 px-8 text-lg shadow-md" onClick={() => setIsPlaying(true)}>
                <Play className="w-6 h-6 mr-2 fill-current" />
                Play Game
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
          <div className="md:col-span-2 space-y-8">
            <section className="bg-card border border-border rounded-2xl p-6 md:p-8 shadow-sm">
              <h2 className="text-2xl font-bold mb-4 text-foreground">
                About this game
              </h2>
              <div className="prose prose-neutral dark:prose-invert max-w-none text-muted-foreground">
                {game.description ? (
                  game.description.split('\n').map((paragraph: string, i: number) => (
                    <p key={i} className="mb-4 leading-relaxed">{paragraph}</p>
                  ))
                ) : (
                  <p className="italic">No description provided.</p>
                )}
              </div>
            </section>

            <section className="bg-card border border-border rounded-2xl p-6 md:p-8 shadow-sm">
              <h2 className="text-2xl font-bold mb-4 text-foreground flex items-center gap-2">
                <MessageSquare className="w-5 h-5" /> Comments
              </h2>
              <GameComments gameId={game.id} currentUserId={currentUser?.id} isCurrentUserAdmin={!!currentUser?.isAdmin} gameAuthorId={game.authorId} />
            </section>
          </div>
          
          <div className="space-y-6">
            <section className="bg-card border border-border rounded-2xl p-6 shadow-sm">
              <h3 className="text-lg font-bold mb-4 text-foreground border-b border-border pb-3">Details</h3>
              <ul className="space-y-4 text-sm">
                <li className="flex justify-between items-center">
                  <span className="text-muted-foreground flex items-center gap-2"><UserIcon className="w-4 h-4" /> Creator</span>
                  <span className="font-semibold text-foreground">{game.author?.username}</span>
                </li>
                <li className="flex justify-between items-center">
                  <span className="text-muted-foreground flex items-center gap-2"><Calendar className="w-4 h-4" /> Published</span>
                  <span className="font-semibold text-foreground">{format(new Date(game.createdAt), "MMM d, yyyy")}</span>
                </li>
                <li className="flex justify-between items-center">
                  <span className="text-muted-foreground flex items-center gap-2"><Tag className="w-4 h-4" /> Genre</span>
                  <span className="font-semibold text-foreground">{game.category || "Uncategorized"}</span>
                </li>
              </ul>
              
              <div className="mt-6 pt-6 border-t border-border grid grid-cols-2 gap-3">
                <Button variant="outline" className="w-full bg-background" onClick={() => {
                  navigator.clipboard.writeText(window.location.href);
                }}>
                  <Share2 className="w-4 h-4 mr-2" /> Share
                </Button>
                <a href={game.gameUrl} target="_blank" rel="noopener noreferrer" className="w-full">
                  <Button variant="outline" className="w-full bg-background">
                    <ExternalLink className="w-4 h-4 mr-2" /> External
                  </Button>
                </a>
                <LibraryButton gameId={game.id} />
                {!isOwner && currentUser && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" className="w-full col-span-2 bg-background text-muted-foreground hover:text-foreground">
                        <Flag className="w-4 h-4 mr-2" /> Rapor Et
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Bu oyunu rapor et</AlertDialogTitle>
                        <AlertDialogDescription>
                          Uygunsuz içerik (18+/cinsel içerik dahil) gördüysen bildir, admin ekibi inceleyecek.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <Textarea
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        placeholder="Sebep belirt (ör. cinsel içerik, uygunsuz görsel...)"
                        rows={3}
                      />
                      <AlertDialogFooter>
                        <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                        <AlertDialogAction
                          disabled={reportGame.isPending || !reportReason.trim()}
                          onClick={() => {
                            reportGame.mutate(
                              { gameId: game.id, reason: reportReason.trim() },
                              {
                                onSuccess: () => {
                                  toast({ title: "Rapor gönderildi, teşekkürler" });
                                  setReportReason("");
                                },
                                onError: () => toast({ title: "Rapor gönderilemedi", variant: "destructive" }),
                              },
                            );
                          }}
                        >
                          {reportGame.isPending ? "Gönderiliyor..." : "Gönder"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
                {isOwner && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" className="w-full col-span-2 bg-background text-destructive hover:text-destructive-foreground hover:bg-destructive border-destructive/40">
                        <Trash2 className="w-4 h-4 mr-2" /> Delete Game
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Bu oyunu silmek istediğine emin misin?</AlertDialogTitle>
                        <AlertDialogDescription>
                          "{game.title}" kalıcı olarak silinecek. Bu işlem geri alınamaz.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          disabled={deleteGame.isPending}
                          onClick={() => deleteGame.mutate({ id: game.id })}
                        >
                          {deleteGame.isPending ? "Siliniyor..." : "Sil"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {isPlaying && (
        <GameOverlay
          title={game.title}
          coverImageUrl={game.coverImageUrl}
          authorUsername={game.author?.username}
          gameUrl={game.gameUrl}
          gameId={game.id}
          joinUrl={joinUrl}
          onClose={() => setIsPlaying(false)}
        />
      )}
    </div>
  );
}

function GameComments({
  gameId,
  currentUserId,
  isCurrentUserAdmin,
  gameAuthorId,
}: {
  gameId: number;
  currentUserId?: number;
  isCurrentUserAdmin: boolean;
  gameAuthorId: number;
}) {
  const { toast } = useToast();
  const { data: comments, isLoading } = useGameComments(gameId);
  const createComment = useCreateGameComment(gameId);
  const deleteComment = useDeleteGameComment(gameId);
  const [content, setContent] = useState("");

  const handleSubmit = () => {
    if (!content.trim()) return;
    createComment.mutate(content.trim(), {
      onSuccess: () => setContent(""),
      onError: (err: any) => {
        toast({
          title: "Yorum eklenemedi",
          description: err?.data?.error || "Giriş yapman gerekiyor.",
          variant: "destructive",
        });
      },
    });
  };

  const handleDelete = (commentId: number) => {
    deleteComment.mutate(commentId, {
      onSuccess: () => toast({ title: "Yorum silindi" }),
      onError: () => toast({ title: "Yorum silinemedi", variant: "destructive" }),
    });
  };

  return (
    <div>
      {currentUserId && (
        <div className="mb-6 flex flex-col gap-3">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Bu oyun hakkında ne düşünüyorsun?"
            rows={3}
            className="resize-none"
          />
          <Button
            onClick={handleSubmit}
            disabled={createComment.isPending || !content.trim()}
            className="self-end font-semibold"
          >
            <Send className="w-4 h-4 mr-2" />
            {createComment.isPending ? "Gönderiliyor..." : "Yorum Yap"}
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="py-8 flex justify-center"><Loader /></div>
      ) : comments && comments.length > 0 ? (
        <div className="space-y-4">
          {comments.map((comment: any) => {
            const canDelete = currentUserId && (currentUserId === comment.authorId || currentUserId === gameAuthorId || isCurrentUserAdmin);
            return (
              <div key={comment.id} className="flex gap-3 border-b border-border/50 last:border-0 pb-4 last:pb-0">
                <div className="w-9 h-9 rounded-full bg-secondary border border-border flex items-center justify-center overflow-hidden shrink-0">
                  {comment.author.avatarUrl ? (
                    <img src={comment.author.avatarUrl} alt={comment.author.username} className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">{comment.author.username}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                    {canDelete && (
                      <button
                        onClick={() => handleDelete(comment.id)}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Yorumu sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-foreground whitespace-pre-wrap mt-1">{comment.content}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-muted-foreground text-sm text-center py-8">Henüz yorum yok, ilk yorumu sen yap!</p>
      )}
    </div>
  );
}
