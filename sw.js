/* Service worker de Actitudes EF.
   Sirve solo su propia carpeta: así no interfiere con las otras apps del mismo dominio. */
const CACHE = "actef-planillas-v30";
const BASE = new URL("./", self.location).pathname;
const BASICOS = [BASE, BASE + "index.html", BASE + "manifest.json", BASE + "icon-192.png", BASE + "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});
/* Solo borra sus propias versiones viejas */
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("actef-planillas-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // la cuenta siempre a la red
  if (/\/lib\/[^/]+\.js$/.test(url.pathname)) {
    e.respondWith(caches.open("jp2-lib").then((c) => c.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (!url.pathname.startsWith(BASE)) return;        // otras apps del dominio: no intervenir
  if (url.searchParams.has("_ac")) return;           // la consulta de versión nueva no se guarda
  /* Primero la red. Con mala señal, a los 3 segundos se abre la copia guardada. */
  const viva = fetch(req, { cache: "no-cache" }).then((r) => { if (r.ok && !url.search) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); } return r; });
  e.waitUntil(viva.catch(() => {}));
  e.respondWith((async () => {
    const c = await caches.open(CACHE), guardada = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" ? await c.match(BASE + "index.html") : undefined);
    if (!guardada) return viva;
    return Promise.race([viva.then((r) => (r.ok ? r : guardada), () => guardada), new Promise((ok) => setTimeout(() => ok(guardada), 3000))]);
  })());
});
