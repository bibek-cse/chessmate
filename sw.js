// Offline cache. The app is stored as one complete version, so files from two versions never mix.
// Lichess, Chess.com and AI model downloads always go to the network.
importScripts('js/version.js?player=2');
const CACHE = 'chessmate-' + self.APP.v, MINE = /^(tactiking|chessmate)-/; // never touch the AI model's own caches
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(self.APP.files.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => MINE.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; // e.g. the AI library, once it is switched on
  }));
});
