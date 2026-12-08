import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, Handshake, X } from "lucide-react";
import { useBarContent } from "@/lib/extra-api";

type BarItem = {
  key: string;
  kind: "announcement" | "sponsor";
  text: string;
  sub?: string | null;
  imageUrl?: string | null;
  linkUrl?: string | null;
};

// Top bar: shows active announcements; if there are none, shows sponsors.
// The X in the corner hides it. The dismissal is remembered for this tab
// session and is tied to the current content, so a NEW announcement/sponsor
// set brings the bar back.
export default function AnnouncementBar() {
  const { data } = useBarContent();
  const [index, setIndex] = useState(0);
  const [dismissedSig, setDismissedSig] = useState<string | null>(() => {
    try { return sessionStorage.getItem("devdex-bar-dismissed"); } catch { return null; }
  });

  const items: BarItem[] = useMemo(() => {
    if (!data) return [];
    if (data.mode === "announcements") {
      return data.announcements.map((a) => ({
        key: `a${a.id}`, kind: "announcement" as const, text: a.message, linkUrl: a.linkUrl,
      }));
    }
    if (data.mode === "sponsors") {
      return data.sponsors.map((s) => ({
        key: `s${s.id}`, kind: "sponsor" as const, text: s.name, sub: s.tagline, imageUrl: s.imageUrl, linkUrl: s.linkUrl,
      }));
    }
    return [];
  }, [data]);

  const signature = items.map((i) => i.key).join(",");

  useEffect(() => {
    setIndex(0);
    if (items.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % items.length), 6000);
    return () => clearInterval(t);
  }, [signature]);

  if (items.length === 0 || dismissedSig === signature) return null;

  const item = items[index % items.length];
  const isAnn = item.kind === "announcement";

  function dismiss() {
    setDismissedSig(signature);
    try { sessionStorage.setItem("devdex-bar-dismissed", signature); } catch { /* ignore */ }
  }

  const content = (
    <span className="flex items-center justify-center gap-2 min-w-0">
      {isAnn ? (
        <Megaphone className="w-4 h-4 shrink-0" />
      ) : item.imageUrl ? (
        <img src={item.imageUrl} alt="" className="w-5 h-5 rounded object-cover shrink-0" />
      ) : (
        <Handshake className="w-4 h-4 shrink-0" />
      )}
      {!isAnn && <span className="text-xs uppercase tracking-wide opacity-80 shrink-0">Sponsor</span>}
      <span className="font-semibold truncate">{item.text}</span>
      {item.sub && <span className="opacity-80 truncate hidden sm:inline">— {item.sub}</span>}
    </span>
  );

  return (
    <div
      role="region"
      aria-label={isAnn ? "Duyuru" : "Sponsor"}
      className="relative z-50 bg-primary text-primary-foreground text-sm"
    >
      <div className="container mx-auto px-10 py-2 text-center">
        {item.linkUrl ? (
          <a href={item.linkUrl} target="_blank" rel="noopener noreferrer sponsored" className="hover:underline block">
            {content}
          </a>
        ) : (
          content
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Kapat"
        title="Kapat"
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-black/15 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
