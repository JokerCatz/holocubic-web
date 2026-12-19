// Caches only this site's own shell so it opens offline; app code/assets are always fetched from the original repo.
const V = 'hcw-shell-v4';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'runtime.js', 'lvgl.js', 'vfs.js', 'mic.js', 'i18n.js', 'prelude.lua', 'apps.json', 'vendor/wasmoon.js', 'vendor/glue.wasm', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(V).then(ch => ch.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
