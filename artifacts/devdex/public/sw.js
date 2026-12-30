// Devdex service worker.
// Intentionally minimal: it makes the app installable and shows a small
// offline page, but it never caches app files or API calls, so a new deploy
// is always picked up immediately.
const OFFLINE_HTML = `<!doctype html><html lang="tr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Devdex</title>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e1622;color:#e6edf6;font-family:system-ui,sans-serif;text-align:center">
<div><h1 style="margin:0 0 8px">Devdex</h1><p style="opacity:.7;margin:0">Çevrimdışısın. İnternet gelince tekrar dene.</p></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  );
});
