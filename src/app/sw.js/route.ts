/**
 * The service worker, served with the build id inside it. Each deploy
 * changes its bytes, so browsers install the new worker, which drops the
 * old build's cached files.
 *
 * Online-first for now: pages and data always come from the network.
 * Only build assets (hashed, never change) and icons are cached. Offline
 * drafts and the photo queue come later on top of this.
 */
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

const source = `
const CACHE = "installo-${BUILD}";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || /^\\/(icon-\\d+|apple-touch-icon|apple-icon)\\.png$/.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) c.put(e.request, res.clone());
        return res;
      }),
    );
  }
});
`;

export function GET() {
  return new Response(source, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
