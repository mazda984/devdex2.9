import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useAuth } from "@/lib/auth";
import { useLibrary } from "@/lib/extra-api";
import { sendPresenceHeartbeat, stopPresence } from "@/lib/extra-api";
import { isStandalone } from "@/lib/pwa";
import { Loader } from "@/components/ui/Loader";
import { Button } from "@/components/ui/button";
import { ExternalLink, Maximize, Minimize, X, TriangleAlert } from "lucide-react";

// The "Devdex app" shell: slim top bar + the game's URL in an iframe. Opened
// ONLY from the library's Play button (the normal game page keeps its own
// overlay). The game must be in the signed-in user's library.
export default function Launcher() {
  const { id } = useParams();
  const gameId = parseInt(id || "0", 10);
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { data: library, isLoading } = useLibrary(!!user);
  const game = library?.find((g) => g.id === gameId);
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (game) document.title = `${game.title} · Devdex`;
    return () => { document.title = "DevDex"; };
  }, [game?.title]);

  // Friends can see "playing <game>" like with the normal Play overlay.
  useEffect(() => {
    if (!game) return;
    const send = () => sendPresenceHeartbeat(game.id).catch(() => {});
    send();
    const t = setInterval(send, 20_000);
    return () => { clearInterval(t); stopPresence().catch(() => {}); };
  }, [game?.id]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) rootRef.current?.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  const close = () => {
    // Popup opened by the library -> close it. Installed app / normal tab -> back to the library.
    if (!isStandalone() && window.opener) {
      window.close();
      setTimeout(() => setLocation("/library"), 200); // if the browser refused to close
    } else {
      setLocation("/library");
    }
  };

  const screen = (children: React.ReactNode) => (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-[#0e1622] px-6 text-center text-white">
      {children}
    </div>
  );

  if (authLoading || (user && isLoading)) {
    return screen(<Loader />);
  }
  if (!user) {
    return screen(
      <>
        <p className="text-lg font-semibold">Devdex</p>
        <p className="text-white/70">Oyunu açmak için giriş yapman gerekiyor.</p>
        <Link href="/login"><Button>Giriş Yap</Button></Link>
      </>,
    );
  }
  if (!game) {
    return screen(
      <>
        <p className="text-lg font-semibold">Bu oyun kütüphanende değil</p>
        <p className="text-white/70">Önce oyunun sayfasından "Kütüphaneye Ekle"ye bas.</p>
        <div className="flex gap-2">
          <Link href="/library"><Button>Kütüphane</Button></Link>
          {gameId > 0 && <Link href={`/games/${gameId}`}><Button variant="outline" className="text-foreground">Oyun Sayfası</Button></Link>}
        </div>
      </>,
    );
  }

  const insecure = window.location.protocol === "https:" && /^http:\/\//i.test(game.gameUrl);

  return (
    <div ref={rootRef} className="fixed inset-0 flex flex-col bg-black">
      <div className="flex h-11 flex-shrink-0 items-center justify-between border-b border-white/10 bg-[#0e1622] px-3 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}assets/devdex-logo.png`}
            alt=""
            className="h-6 w-auto"
            draggable={false}
          />
          <span className="font-huge-promo text-lg leading-none">Devdex</span>
          <span className="hidden h-4 w-px bg-white/20 sm:block" />
          <span className="hidden truncate text-sm text-white/70 sm:block">{game.title}</span>
        </div>
        <div className="flex items-center gap-1">
          <a
            href={game.gameUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Yeni sekmede aç"
            aria-label="Yeni sekmede aç"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <button
            onClick={toggleFullscreen}
            title={isFullscreen ? "Tam ekrandan çık" : "Tam ekran"}
            aria-label={isFullscreen ? "Tam ekrandan çık" : "Tam ekran"}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
          <button
            onClick={close}
            title="Kapat"
            aria-label="Kapat"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {insecure && (
        <div className="flex items-center gap-2 bg-amber-500/15 px-4 py-2 text-xs text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          Bu oyun güvenli olmayan (http) bir adreste; tarayıcı burada göstermeyebilir. Sağ üstten "Yeni sekmede aç"ı dene.
        </div>
      )}

      {/* No allow-top-navigation: a game can't redirect the Devdex window itself. */}
      <iframe
        key={game.id}
        src={game.gameUrl}
        title={game.title}
        className="w-full flex-1 border-0 bg-black"
        allow="fullscreen; gamepad; autoplay; clipboard-write; microphone; camera"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-pointer-lock allow-modals allow-downloads allow-orientation-lock allow-presentation"
      />
    </div>
  );
}
