/* Service worker: la app y los datos funcionan sin conexión; el tiempo real siempre va a la red. */
// Al publicar, GitHub Actions sustituye este valor por uno único (ver pages.yml).
const VERSION = 'vigobus-dev';
const SHELL = [
  './', 'index.html', 'styles.css', 'darkstyle.js', 'app.js', 'addresses.js', 'horario.js', 'datos.js', 'juego.js', 'planner.js', 'livebus.js', 'manifest.webmanifest',
  'favicon.ico', 'icons/favicon-32.png', 'icons/apple-touch-icon.png',
  'icons/icon-any-192.png', 'icons/icon-any-512.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png',
  'icons/sc-casa.png', 'icons/sc-cerca.png', 'icons/sc-ruta.png', 'icons/sc-mapa.png',
  'fonts/barlow-400.woff2', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2',
  'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-700.woff2',
  'data/stops.json', 'data/routes.json', 'data/schedule.json', 'data/planner.json', 'data/addresses.json',
  // Librerías servidas desde el propio repositorio (sin CDN de terceros; ver vendor/README.md).
  'vendor/leaflet-1.9.4/leaflet.css', 'vendor/leaflet-1.9.4/leaflet.js',
  'vendor/maplibre-gl-4.7.1/maplibre-gl.css', 'vendor/maplibre-gl-4.7.1/maplibre-gl.js',
  'vendor/maplibre-gl-leaflet-0.0.22/leaflet-maplibre-gl.js',
];
const TILE_CACHE = 'vigobus-tiles-ofm';
const MAX_TILES = 600;

/* Instalación (también en cada versión nueva). Para no descargar todo otra vez:
   - Librerías (vendor/, con la versión en la carpeta) y letras (fonts/): no cambian, se copian de la caché
     de la versión anterior si están. Si alguna vez se cambia una letra, darle otro nombre de archivo.
   - Lo demás se pide con 'no-cache': el navegador pregunta al servidor y, si no ha cambiado, recibe
     «sin cambios» (304) sin volver a bajarlo. Además evita guardar una copia vieja de la caché HTTP
     (GitHub Pages la da por buena 10 min). */
const KEEP = (p) => p.startsWith('vendor/') || p.startsWith('fonts/');
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    const old = (await caches.keys()).filter((k) => k !== VERSION && k !== TILE_CACHE && k.startsWith('vigobus-'));
    await Promise.all(SHELL.map(async (p) => {
      if (KEEP(p)) {
        for (const k of old) {
          const hit = await (await caches.open(k)).match(p);
          if (hit) return cache.put(p, hit);
        }
      }
      const r = await fetch(p, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${p}: ${r.status}`); // como addAll: si falta algo, no se instala a medias
      await cache.put(p, r);
    }));
    await self.skipWaiting();
  })());
});

// La página pregunta la versión para saber si tiene que ofrecer recargar.
self.addEventListener('message', (e) => {
  if (e.data === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION);
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== TILE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimTiles() {
  const c = await caches.open(TILE_CACHE);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}
// Recortar la caché de teselas una vez por ráfaga (al mover el mapa llegan decenas de golpe),
// no en cada tesela: repasar 600 entradas cada vez gastaba CPU.
let trimPending = null;
function scheduleTrim() {
  if (!trimPending) {
    trimPending = new Promise((r) => setTimeout(r, 4000)).then(trimTiles).catch(() => {}).finally(() => { trimPending = null; });
  }
  return trimPending;
}

/* Recursos de OpenFreeMap que NUNCA cambian en su dirección: las teselas llevan la fecha de la
   versión del mapa en la ruta (/planet/20261122_124456_pt/…), y lo mismo los sprites (ofm_f384),
   las fuentes y el relieve. Si están guardados se usan sin preguntar a la red (ahorra datos y
   batería). Cuando OpenFreeMap publica un mapa nuevo, cambia la dirección y se descargan solas.
   Lo demás (el estilo y el índice /planet, sin versión; y las teselas de OSM, que piden revalidar)
   se sirve de la caché y se actualiza por detrás. */
function isImmutableTile(url) {
  return url.hostname === 'tiles.openfreemap.org' &&
    /^\/(?:[^/]+\/\d{8}_\d{6}_[^/]+\/|fonts\/|sprites\/|natural_earth\/)/.test(url.pathname);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'datos.vigo.org') return; // tiempo real: solo red

  if (url.hostname === 'tiles.openfreemap.org' || url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(
      caches.open(TILE_CACHE).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit && isImmutableTile(url)) return hit; // guardada y no cambia: ni se pregunta
        const net = fetch(e.request).then((r) => {
          if (r.ok) { c.put(e.request, r.clone()); }
          return r;
        }).catch(() => hit);
        return hit || net;
      })
    );
    e.waitUntil(scheduleTrim()); // una sola vez por ráfaga
    return;
  }

  // App y datos: primero red (para recibir actualizaciones), caché si no hay conexión.
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      try {
        // En lo propio, saltarse la caché HTTP (GitHub Pages cachea 10 min) para que las
        // actualizaciones lleguen enseguida.
        const r = url.origin === location.origin
          ? await fetch(url.href, { cache: 'no-cache' })
          : await fetch(e.request);
        if (r.ok && url.origin === location.origin) c.put(e.request, r.clone());
        return r;
      } catch (err) {
        const hit = await c.match(e.request, { ignoreSearch: true });
        if (hit) return hit;
        throw err;
      }
    })
  );
});
