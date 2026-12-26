// Keeps the game playable without a connection. tools/build.mjs fills FILES with every file and a hash of
// its contents; run straight from the source folder the list is empty and this worker stays out of the way.
const FILES = {/*files*/};
const NAME = 'pink-slip:' + registration.scope, ON = Object.keys(FILES).length > 0;
const isAsset = f => /^assets\/(cars|tex)\//.test(f), keyOf = f => new URL(`${f}?v=${FILES[f]}`, registration.scope).href;

// One copy of each version of each file. The hash in the address also gets past stale copies held by the host.
async function get(f) {
  const c = await caches.open(NAME), k = keyOf(f), hit = await c.match(k); if (hit) return hit;
  const r = await fetch(k); return { c, k, r };
}
async function serve(e, f) {
  const x = await get(f); if (x instanceof Response) return x;
  if (x.r.ok) e.waitUntil(x.c.put(x.k, x.r.clone()).catch(() => { /* storage full: play on from the network */ }));
  return x.r;
}
self.addEventListener('install', e => e.waitUntil((async () => {
  if (!ON) return self.skipWaiting();
  await Promise.all(Object.keys(FILES).filter(f => !isAsset(f)).map(async f => { const x = await get(f); if (x instanceof Response) return; if (!x.r.ok) throw new Error(`${f}: ${x.r.status}`); await x.c.put(x.k, x.r); }));
})()));
// A new version takes over the next time the game is opened, so files from two versions never mix.
self.addEventListener('activate', e => e.waitUntil((async () => {
  if (ON) { const c = await caches.open(NAME), keep = new Set(Object.keys(FILES).map(keyOf)); for (const k of await c.keys()) if (!keep.has(k.url)) await c.delete(k); }
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (!ON || e.request.method !== 'GET' || !u.href.startsWith(registration.scope)) return;
  const f = decodeURIComponent(u.href.slice(registration.scope.length).split(/[?#]/)[0]) || 'index.html'; if (Object.hasOwn(FILES, f)) e.respondWith(serve(e, f));
});
// The page asks what is still to be downloaded.
self.addEventListener('message', e => { if (e.data !== 'missing') return; e.waitUntil((async () => {
  const all = Object.keys(FILES), have = new Set((await (await caches.open(NAME)).keys()).map(k => k.url)); e.ports[0].postMessage({ total: all.length, missing: all.filter(f => !have.has(keyOf(f))) });
})()); });
