import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

/** Precache only public app files. API requests and mutations never enter a cache. */
export function financePwa(): Plugin {
  let publicDirectory = "";
  return {
    name: "financeiro-plus-pwa",
    apply: "build",
    configResolved(config) {
      publicDirectory = config.publicDir;
    },
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((name) =>
        /\.(js|css|html|svg|png|woff2?)$/.test(name),
      );
      const hash = createHash("sha256").update(
        files
          .map((name) => {
            const item = bundle[name];
            return (
              name + (item.type === "chunk" ? item.code : String(item.source))
            );
          })
          .join("\n"),
      );
      const publicFiles = [
        "manifest.webmanifest",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/apple-touch-icon.png",
      ];
      for (const file of publicFiles)
        hash.update(readFileSync(resolve(publicDirectory, file)));
      const version = hash.digest("hex").slice(0, 16);
      const urls = [
        ...new Set([
          "/index.html",
          ...files.map((name) => `/${name}`),
          ...publicFiles.map((file) => `/${file}`),
        ]),
      ];
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: `
const CACHE = ${JSON.stringify(`financeiro-plus-${version}`)};
const FILES = ${JSON.stringify(urls)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('financeiro-plus-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || request.headers.has('Authorization')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html'))));
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.pathname)) || fetch(request)));
  }
});
`,
      });
    },
  };
}
