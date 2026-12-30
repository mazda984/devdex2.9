import { useEffect, useState } from "react";

// ---- Service worker -------------------------------------------------------
export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* installability is a nice-to-have; ignore failures */
    });
  });
}

// ---- Display mode ---------------------------------------------------------
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// ---- Install prompt -------------------------------------------------------
// `beforeinstallprompt` fires once, early (before React pages mount), so it is
// captured here at module load and handed to whichever component asks later.
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });
}

export function usePwaInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  return {
    canInstall: !!deferredPrompt && !installed && !isStandalone(),
    installed: installed || isStandalone(),
    promptInstall: async () => {
      if (!deferredPrompt) return;
      const ev = deferredPrompt;
      deferredPrompt = null;
      notify();
      await ev.prompt();
      await ev.userChoice.catch(() => undefined);
    },
  };
}

// ---- Launching a library game --------------------------------------------
// Opens the Devdex launcher shell (top bar + game iframe). Installed PWA:
// navigate inside the app. Regular browser: an app-style popup window that is
// reused for every game.
export function launchLibraryGame(gameId: number, navigate: (path: string) => void) {
  const path = `/launcher/${gameId}`;
  if (isStandalone()) {
    navigate(path);
    return;
  }
  const url = `${window.location.origin}${import.meta.env.BASE_URL}launcher/${gameId}`;
  const w = window.open(url, "devdex-launcher", "popup=yes,width=1280,height=780");
  if (w) {
    w.focus();
  } else {
    navigate(path); // popup blocked: fall back to the current tab
  }
}
