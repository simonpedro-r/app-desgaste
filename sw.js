// Hace que la app abra sin internet.
// La app se sirve siempre desde la copia guardada. Cuando hay conexión, se comparan los archivos con los publicados
// y, si algo cambió, se guarda una copia nueva completa. No hay que subir un número de versión en cada cambio:
// los archivos se leen de index.html. Lo que se carga más tarde (no figura en index.html) va en EXTRA.
const EXTRA = ['lib/jspdf.umd.min.js', 'fuentes/barlow-latin-400-normal.woff2', 'fuentes/barlow-latin-500-normal.woff2', 'fuentes/barlow-latin-600-normal.woff2',
  'fuentes/barlow-semi-condensed-latin-600-normal.woff2', 'fuentes/barlow-semi-condensed-latin-700-normal.woff2', 'iconos/icono-192.png', 'iconos/icono-512.png',
  'modelo/vision_bundle.mjs', 'modelo/vision_wasm_internal.js', 'modelo/vision_wasm_internal.wasm', 'modelo/magic_touch.tflite'];
const PRE = 'desgaste-app-', HOME = new URL('./', self.registration.scope).href;
const current = async () => { const k = (await caches.keys()).filter(n => n.startsWith(PRE)).sort().at(-1); return k ? caches.open(k) : null; };

async function get(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
}
const same = async (a, b) => {
  if (!a) return false;
  const [x, y] = (await Promise.all([a.arrayBuffer(), b.clone().arrayBuffer()])).map(v => new Uint8Array(v));
  return x.length === y.length && x.every((v, i) => v === y[i]);
};
// Devuelve true si guardó una versión distinta de la que había.
async function sync() {
  const home = await get(HOME), html = await home.clone().text();
  const linked = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(m => new URL(m[1], HOME).href).filter(u => u.startsWith(HOME));
  const urls = [...new Set([...linked, ...EXTRA.map(u => new URL(u, HOME).href)])];
  const files = [[HOME, home], ...await Promise.all(urls.map(async u => [u, await get(u)]))];
  const old = await current();
  if (old) {
    const eq = await Promise.all(files.map(async ([u, r]) => same(await old.match(u), r)));
    if (eq.every(Boolean)) return false;
  }
  // Si falla a medias, se borra: nunca queda una copia incompleta como la más nueva.
  const name = PRE + Date.now(), c = await caches.open(name);
  try { await Promise.all(files.map(([u, r]) => c.put(u, r))); } catch (e) { await caches.delete(name); throw e; }
  for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== name) await caches.delete(k);
  return !!old;
}
let running = null;
const syncOnce = () => running ||= sync().finally(() => { running = null; });

self.addEventListener('install', e => e.waitUntil(syncOnce().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => {
  if (e.data === 'revisar') e.waitUntil(syncOnce().then(nueva => e.source.postMessage({ nueva }), () => {}));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); u.hash = u.search = '';
  if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  const key = u.href === HOME + 'index.html' ? HOME : u.href;
  if (e.request.mode === 'navigate' && key !== HOME) return;
  e.respondWith((async () => {
    const c = await current(), hit = await c?.match(key);
    return hit || fetch(e.request);
  })());
});
