const CACHE = "haqdaar-shell-v1";
const pages = ["/", "/case"];
const assets = [
  "/family.webp",
  "/mark.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
  "/favicon.ico",
];

async function installShell() {
  const cache = await caches.open(CACHE);
  await cache.addAll(assets);
  const chunks = new Set();
  for (const page of pages) {
    const res = await fetch(page, { cache: "reload" });
    if (!res.ok) throw new Error("Missing application shell");
    const html = await res.clone().text();
    await cache.put(page, res);
    for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) chunks.add(match[1]);
  }
  await Promise.all(
    [...chunks].map(async (path) => {
      const res = await fetch(path);
      if (!res.ok) return;
      if (path.includes(".css")) {
        const css = await res.clone().text();
        const fonts = new Set();
        for (const match of css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
          const url = new URL(match[1], res.url);
          if (url.origin === self.location.origin && /latin-|devanagari-devanagari/.test(url.pathname))
            fonts.add(url.href);
        }
        await Promise.allSettled([...fonts].map((font) => cache.add(font)));
      }
      await cache.put(path, res);
    }),
  );
  await self.skipWaiting();
}

self.addEventListener("install", (event) => event.waitUntil(installShell()));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("haqdaar-shell-") && name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  ),
);

// No API requests, recordings, document uploads or case content enter Cache Storage.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const navigation = request.mode === "navigate" && pages.includes(url.pathname);
  const resource =
    assets.includes(url.pathname) ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/samples/");
  if (!navigation && !resource) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const key = navigation ? url.pathname : request;
      const saved = await cache.match(key, { ignoreVary: navigation });
      if (saved && url.pathname.startsWith("/_next/static/")) return saved;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(key, response.clone()).catch(() => {});
        return response;
      } catch {
        return saved || Response.error();
      }
    })(),
  );
});
