// BoulderPics – Service Worker: macht die App offline nutzbar und meldet neue Versionen.
// Die Versionsnummer steht nur in version.js.
importScripts('version.js');
const VERSION = 'boulderpics-v' + self.BP_VERSION;
// Große Dateien liegen in eigenen Speichern und bleiben bei Updates erhalten:
const LIB = 'boulderpics-lib-ort1.22.0';          // KI-Bibliothek – Name ändern, wenn die Bibliothek ausgetauscht wird
const MODELS = 'boulderpics-models-effsam-ti-1';  // KI-Modell
const KEEP = [VERSION, LIB, MODELS];

const SHELL = ['./', 'index.html', 'version.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'sam-worker.js',
  'js/ai.js', 'js/controls.js', 'js/dom.js', 'js/engine.js', 'js/export.js', 'js/gif.js', 'js/gif-worker.js', 'js/compose.js', 'js/crop.js', 'js/log.js',
  'js/main.js', 'js/photo.js', 'js/queue.js', 'js/settings.js', 'js/state.js', 'js/storage.js', 'js/update.js',
  'js/view.js', 'js/engine/actions.js', 'js/engine/ai.js', 'js/engine/brush.js', 'js/engine/colour.js', 'js/engine/dom.js',
  'js/engine/filters.js', 'js/engine/fullres.js', 'js/engine/history.js', 'js/engine/photo.js', 'js/engine/render.js', 'js/engine/segment.js',
  'js/engine/session.js', 'js/engine/state.js', 'js/engine/storage.js', 'js/engine/styles.js', 'js/engine/tolerance.js', 'js/engine/worker.js'];
const LIBFILES = ['ort.webgpu.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'];
const fileOf = url => new URL(url).pathname.split('/').pop();
const cacheFor = url => { const f = fileOf(url); return LIBFILES.includes(f) ? LIB : f.endsWith('.onnx') ? MODELS : VERSION };

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // always fetch fresh from the server – the browser's own cache may still hold the previous version for a few minutes
    await (await caches.open(VERSION)).addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    const lib = await caches.open(LIB);
    for (const f of LIBFILES) if (!(await lib.match(f))) await lib.add(new Request(f, { cache: 'reload' }));
    // model files downloaded by an older version: move them over instead of downloading 41 MB again
    const models = await caches.open(MODELS);
    for (const k of await caches.keys()) {
      if (!k.startsWith('boulderpics-') || KEEP.includes(k)) continue;
      const c = await caches.open(k);
      for (const req of await c.keys()) if (fileOf(req.url).endsWith('.onnx') && !(await models.match(req))) {
        const res = await c.match(req); if (res) await models.put(req, res);
      }
    }
    // no skipWaiting here: the page shows "Neue Version verfügbar" and the user decides when to reload
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('boulderpics-') && !KEEP.includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(cacheFor(req.url));
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await (await caches.open(VERSION)).match('index.html')) || Response.error();
      throw err;
    }
  })());
});
