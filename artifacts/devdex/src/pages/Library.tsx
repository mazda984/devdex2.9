import React from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useLibrary, useRemoveFromLibrary, type LibraryGame } from "@/lib/extra-api";
import { launchLibraryGame, usePwaInstall } from "@/lib/pwa";
import { Loader } from "@/components/ui/Loader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Library as LibraryIcon, Gamepad2, Download, X } from "lucide-react";

function LibraryCard({ game, onPlay, onRemove, removing }: {
  game: LibraryGame;
  onPlay: () => void;
  onRemove: () => void;
  removing: boolean;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onPlay}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlay(); } }}
      className="group relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-900 ring-1 ring-border shadow-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      {game.coverImageUrl ? (
        <img
          src={game.coverImageUrl}
          alt={game.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-neutral-800 to-neutral-900">
          <Gamepad2 className="h-14 w-14 text-white/20" />
        </div>
      )}

      {/* darkening layer so the title never blends into the cover art */}
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

      <button
        type="button"
        aria-label="Kütüphaneden çıkar"
        title="Kütüphaneden çıkar"
        disabled={removing}
        onClick={(e) => { e.stopPropagation(); onRemove(); }}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white/80 hover:bg-black/80 hover:text-white transition sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="absolute inset-x-3 bottom-3 flex items-center gap-3">
        <h3 className="font-huge-promo text-shadow-cover min-w-0 truncate text-xl leading-none text-white sm:text-2xl">
          {game.title}
        </h3>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onPlay(); }}
          className="font-huge-promo shrink-0 rounded-md bg-blue-600 px-4 py-1.5 text-base leading-none text-white shadow-lg transition hover:bg-blue-500 active:scale-95"
        >
          Oyna
        </button>
      </div>
    </div>
  );
}

export default function Library() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { data: games, isLoading, isError } = useLibrary(!!user);
  const remove = useRemoveFromLibrary();
  const { canInstall, installed, promptInstall } = usePwaInstall();

  if (authLoading || (user && isLoading)) {
    return <div className="flex flex-1 items-center justify-center py-20"><Loader /></div>;
  }

  if (!user) {
    return (
      <div className="container mx-auto flex-1 px-4 py-20 text-center">
        <LibraryIcon className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
        <h1 className="mb-2 text-2xl font-bold text-foreground">Kütüphane</h1>
        <p className="mb-6 text-muted-foreground">Kütüphaneni görmek için giriş yapman gerekiyor.</p>
        <Link href="/login"><Button>Giriş Yap</Button></Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto flex-1 px-4 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight text-foreground">
            <LibraryIcon className="h-7 w-7 text-primary" /> Kütüphane
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kaydettiğin oyunlar. "Oyna" Devdex uygulama penceresinde açar.
          </p>
        </div>
        {canInstall ? (
          <Button variant="outline" onClick={() => { promptInstall(); }}>
            <Download className="mr-2 h-4 w-4" /> Uygulamayı Yükle
          </Button>
        ) : !installed ? (
          <p className="max-w-xs text-xs text-muted-foreground">
            İstersen tarayıcı menüsünden "Uygulamayı yükle / Ana ekrana ekle" ile Devdex'i uygulama olarak kurabilirsin.
          </p>
        ) : null}
      </div>

      {isError ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center text-muted-foreground">
          Kütüphane yüklenemedi. Biraz sonra tekrar dene.
        </div>
      ) : games && games.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {games.map((g) => (
            <LibraryCard
              key={g.id}
              game={g}
              removing={remove.isPending}
              onPlay={() => launchLibraryGame(g.id, setLocation)}
              onRemove={() =>
                remove.mutate(g.id, {
                  onSuccess: () => toast({ title: "Kütüphaneden çıkarıldı", description: g.title }),
                  onError: () => toast({ title: "Çıkarılamadı", variant: "destructive" }),
                })
              }
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <Gamepad2 className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <p className="mb-1 font-semibold text-foreground">Kütüphanen boş</p>
          <p className="mb-6 text-sm text-muted-foreground">
            Bir oyunun sayfasında "Kütüphaneye Ekle"ye basınca burada görünür.
          </p>
          <Link href="/games"><Button>Oyunlara Göz At</Button></Link>
        </div>
      )}
    </div>
  );
}
