/* Vigo Bus — PWA con datos abiertos del Concello de Vigo (Vitrasa). */
'use strict';

const LIVE_URL = (code) =>
  `https://datos.vigo.org/vci_api_app/api2.jsp?id=${encodeURIComponent(code)}&ttl=5&tipo=TRANSPORTE-ESTIMACION-PARADA`;
const LIVE_REFRESH_MS = 10000;
// Los datos abiertos solo traen un resumen cortado: el aviso completo está en la web de Vitrasa.
const VITRASA_AVISOS = 'https://www.vitrasa.es/avisos';
const AVISOS_URL = 'https://datos.vigo.org/data/avisos/avisos_transporte_es.json';
const AVISOS_CACHE_KEY = 'vigobus.avisosCache';
const AVISOS_SEEN_KEY = 'vigobus.avisosVistos';
const VIGO = [42.2328, -8.7226];
const FAV_KEY = 'vigobus.favs';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const state = {
  stops: [],            // {code,name,lat,lon,routes:[idx]}
  stopByCode: new Map(),
  routes: [],
  schedule: null,       // carga diferida
  userPos: null,
  liveTimer: null,
  view: null,
};

/* ---------- Utilidades ---------- */
function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('has-action', !!action);
  if (action) { // botón dentro del aviso (p. ej. «Deshacer»), con más tiempo para pulsarlo
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { t.classList.remove('show'); action.run(); };
    t.append(' ', b);
  }
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), action ? 5000 : 2600);
}

/* ---------- Iconos ----------
   Dibujos de trazo (24×24, toman el color del texto), en lugar de emojis: se ven igual en todos los
   móviles y respetan paletas y modo oscuro. Inspirados en Lucide (licencia ISC). Los textos que se
   comparten (WhatsApp…) siguen con emojis, porque ahí no se pueden poner dibujos. */
const ICON_PATHS = {
  walk: '<circle cx="12" cy="4.5" r="1.6"/><path d="m9 21 3-7 3 7"/><path d="m6 9 6 2 6-2"/><path d="M12 11v3"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16"/><path d="M8 18v3M16 18v3"/><circle cx="8" cy="14.5" r=".6"/><circle cx="16" cy="14.5" r=".6"/>',
  pencil: '<path d="M21.17 6.81a2.82 2.82 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  locate: '<circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  wheel: '<circle cx="15" cy="4" r="1.5"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  settings: '<path d="M20 7h-9"/><path d="M14 17H4"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>',
  slow: '<path d="M5 22h14M5 2h14"/><path d="M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22"/><path d="M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  home: '<path d="m3 10.5 9-7.5 9 7.5"/><path d="M5 9v12h14V9"/><path d="M10 21v-6h4v6"/>',
  work: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  study: '<path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',
  gym: '<path d="M6 5v14M18 5v14M3 8v8M21 8v8M6 12h12"/>',
  star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 000-6H9a3 3 0 010-6h6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  ext: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  bell: '<path d="M6 10a6 6 0 0112 0c0 5 2 6.5 2 6.5H4S6 15 6 10z"/><path d="M10 20a2 2 0 004 0"/>',
  go: '<path d="M5 12h13"/><path d="m13 6 6 6-6 6"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  depart: '<path d="M3 11 21 3l-8 18-2-8z"/>',
  puzzle: '<path d="M15.39 4.39a1 1 0 0 0 1.68-.47 2.5 2.5 0 1 1 3.01 3.01 1 1 0 0 0-.47 1.68l1.68 1.68a2.41 2.41 0 0 1 0 3.41l-1.68 1.69a1 1 0 0 1-1.68-.47 2.5 2.5 0 1 0-3.01 3.01 1 1 0 0 1 .47 1.68l-1.68 1.68a2.41 2.41 0 0 1-3.41 0l-1.69-1.68a1 1 0 0 0-1.68.47 2.5 2.5 0 1 1-3.01-3.01 1 1 0 0 0 .47-1.68l-1.68-1.68a2.41 2.41 0 0 1 0-3.41L4.39 8.61a1 1 0 0 1 1.68.47 2.5 2.5 0 1 0 3.01-3.01 1 1 0 0 1-.47-1.68l1.68-1.68a2.41 2.41 0 0 1 3.41 0z"/>',
  tap: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10"/><path d="M12 10V8.5a1.5 1.5 0 0 1 3 0V11"/><path d="M15 11v-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.6-2.2L4.2 15.6a1.5 1.5 0 0 1 2.3-1.9L9 16"/>',
};
const icon = (k) => `<svg class="ic ic-${k}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[k]}</svg>`;

// stopCode: desde una parada, el enlace abre el sentido de la línea que pasa por ella.
function chip(ri, big = false, link = true, stopCode = null) {
  const r = state.routes[ri];
  const cls = 'chip' + (big ? ' big' : '');
  const style = `style="background:${esc(r.c)}"`;
  const dir = stopCode != null ? dirAtStop(ri, stopCode) : 0;
  return link
    ? `<a class="${cls}" ${style} href="#/linea/${ri}${dir ? '/' + dir : ''}">${esc(r.s)}</a>`
    : `<span class="${cls}" ${style}>${esc(r.s)}</span>`;
}
/* Pieza «línea + minutos» de las llegadas (Favoritas y, compacta, Cerca). En ≤ 3 min, color de
   tiempo real y punto que late. */
function livePill(e, compact = false) {
  const n = e.minutos;
  const t = n <= 0 ? 'ya' : compact ? `${n}'` : `${n}<small>min</small>`;
  return `<span class="lpill${compact ? ' compact' : ''}${n <= 3 ? ' soon' : ''}">${chipByName(e.linea)}<b>${t}</b></span>`;
}
/* Sentido de la línea que más se ajusta a una parada: el que pasa por ella y tiene más recorrido
   por delante (así no se elige el sentido en el que la parada es la última). */
function dirAtStop(ri, code) {
  let best = 0, bestLeft = -1;
  state.routes[ri].d.forEach((d, i) => {
    const k = d.st.indexOf(code);
    if (k >= 0 && d.st.length - 1 - k > bestLeft) { best = i; bestLeft = d.st.length - 1 - k; }
  });
  return best;
}
/* Línea del tiempo real que no está en el horario publicado. La API manda «-» (o nada) en buses sin número:
   servicios especiales, refuerzos o buses que van o vuelven de cocheras. Se muestra «-» tal cual. */
const offSchedule = (name) => lineByName(String(name ?? '').trim()) < 0;
/* Sentido de la línea en el que viene un bus del tiempo real: el que pasa por la parada y cuyo destino coincide
   con el que manda la API; si no coincide (a veces manda el nombre de una parada), el de dirAtStop. */
function dirForArrival(ri, code, ruta) {
  const want = norm(String(ruta ?? '').trim());
  const dirs = state.routes[ri].d.map((d, i) => ({ h: norm(String(d.h ?? '').trim()), i, ok: d.st.includes(code) })).filter((x) => x.ok);
  if (want) {
    const hit = dirs.find((x) => x.h === want) || dirs.find((x) => x.h && (x.h.includes(want) || want.includes(x.h)));
    if (hit) return hit.i;
  }
  return dirAtStop(ri, code);
}
/* Salida del horario que se puede tocar: abre la línea en el sentido de ese viaje (por su destino) con la
   parada marcada, como una llegada en tiempo real. Sin servicio esta semana, casilla sin enlace. */
function depLink(ri, code, headsign, min, inner, cls = '') {
  const r = state.routes[ri];
  const c = cls ? ` class="${cls}"` : '';
  if (!hasService(r)) return `<div${c} title="${esc(headsign)}">${inner}</div>`;
  return `<a${c} href="#/linea/${ri}/${dirForArrival(ri, code, headsign)}/${code}" title="${esc(headsign)}" aria-label="Línea ${esc(r.s)} a las ${fmtTime(min)}, hacia ${esc(headsign)}. Ver en el mapa">${inner}</a>`;
}
const TAP_HINT = `<p class="hint tap-hint">${icon('tap')}Toca una salida para ver su recorrido en el mapa.</p>`;
function chipByName(name) {
  const n = String(name ?? '').trim() || '-';
  const ri = lineByName(n);
  if (ri >= 0) return chip(ri, false, false);
  return n === '-'
    ? `<span class="chip" title="Sin número de línea" aria-label="Sin número de línea">-</span>`
    : `<span class="chip">${esc(n)}</span>`;
}

/* Líneas con servicio: el GTFS trae algunas sin ningún viaje (especiales, de temporada o variantes antiguas).
   No se muestran en las listas ni en el buscador; si vuelven a tener viajes, aparecen solas. */
const hasService = (r) => r.d.length > 0;
const activeLines = () => state.routes.map((r, i) => ({ r, i })).filter(({ r }) => hasService(r))
  .sort((a, b) => a.r.s.localeCompare(b.r.s, 'es', { numeric: true }));
// Índice de una línea por su número; si hay dos con el mismo (pasa con la N1), la que tiene servicio.
function lineByName(name) {
  const ri = state.routes.findIndex((r) => r.s === name && hasService(r));
  return ri >= 0 ? ri : state.routes.findIndex((r) => r.s === name);
}

function distM(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const fmtTime = (min) => {
  min = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
};

function decodePolyline(str) {
  const pts = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lon += d;
    }
    pts.push([lat / 1e5, lon / 1e5]);
  }
  return pts;
}

/* ---------- Favoritos ---------- */
function getFavs() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { return []; }
}
function setFavs(f) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(f)); } catch { toast('No se pudo guardar el favorito'); }
}
const isFav = (code) => getFavs().includes(code);
// Nombre propio de una favorita ("Parada de casa"…), si se le ha puesto.
const FAV_NAMES_KEY = 'vigobus.favNames';
const favName = (code) => (lsGet(FAV_NAMES_KEY, {})[code] || '').trim();
function setFavName(code, name) {
  const all = lsGet(FAV_NAMES_KEY, {});
  if (name) all[code] = name; else delete all[code];
  lsSet(FAV_NAMES_KEY, all);
}
function toggleFav(code) {
  const f = getFavs();
  const i = f.indexOf(code);
  if (i >= 0) f.splice(i, 1); else f.push(code);
  setFavs(f);
  toast(i >= 0 ? 'Quitada de favoritas' : 'Añadida a favoritas');
  return i < 0;
}

/* ---------- Avisos de transporte (Concello de Vigo) ---------- */
function lsGet(k, def) { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }


// El resumen llega como HTML: lo convertimos a texto plano (DOMParser no ejecuta nada).
function htmlToText(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n'), 'text/html');
  return doc.body.textContent.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
const splitList = (s) => (s ? String(s).split(/[,;]/).map((x) => x.trim().toUpperCase()).filter(Boolean) : []);

function parseAvisos(raw) {
  const n = new Date(); // fecha local (con toISOString sería la de UTC: de 00:00 a 01:00/02:00, el día anterior)
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  return (Array.isArray(raw) ? raw : [])
    .map((a) => ({
      id: a.id,
      title: htmlToText(a.titulo),
      // El resumen viene cortado a una longitud fija (a veces empieza con restos de una etiqueta, «e>»).
      text: htmlToText(a.resumen).replace(/^[a-z]{0,6}>\s*/i, ''),
      start: a.fecha_inicio || '',
      end: a.fecha_fin || '',
      lines: splitList(a.lineas_afectadas),
      stops: splitList(a.paradas_afectadas).map(Number).filter(Boolean),
    }))
    .filter((a) => !a.end || a.end >= today)
    .sort((a, b) => b.start.localeCompare(a.start));
}

let avisosPromise = null;
function loadAvisos(force = false) {
  if (!avisosPromise || force) {
    avisosPromise = fetch(AVISOS_URL, { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((raw) => { lsSet(AVISOS_CACHE_KEY, raw); return parseAvisos(raw); })
      .catch(() => { avisosPromise = null; return parseAvisos(lsGet(AVISOS_CACHE_KEY, [])); })
      .then((list) => { state.avisos = list; updateAvisosBadge(); return list; });
  }
  return avisosPromise;
}
function updateAvisosBadge() {
  const seen = new Set(lsGet(AVISOS_SEEN_KEY, []));
  const n = (state.avisos || []).filter((a) => !seen.has(a.id)).length;
  const b = $('#avisosBadge');
  b.hidden = n === 0;
  b.textContent = n > 9 ? '9+' : n;
  const h = $('#homeAvisosBadge');
  if (h) { h.hidden = n === 0; h.textContent = b.textContent; }
}
const fmtDate = (s) => (s ? s.split('-').reverse().join('/') : '');
function avisosFor({ lines = [], stop = null }) {
  const set = new Set(lines.map((l) => l.toUpperCase()));
  return (state.avisos || []).filter((a) => a.lines.some((l) => set.has(l)) || (stop && a.stops.includes(stop)));
}
async function renderAlertBox(el, query, link) {
  const list = avisosFor(query);
  if (!el || !list.length) return;
  // Desplegable: cerrado ocupa una línea para no quitar protagonismo a las líneas y los horarios.
  el.innerHTML = `<details class="alert-box"><summary><span class="aico">${icon('alert')}</span><span class="atxt">${list.length === 1 ? '1 aviso' : list.length + ' avisos'} de servicio<small>· Ver cuáles</small></span><span class="chev"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></summary>
    <div class="abody">${list.map((a) => `<a href="${link}">${esc(a.title)}</a>`).join('')}<a class="all" href="${link}">Ver los avisos completos ›</a></div></details>`;
  const d = el.firstElementChild;
  d.addEventListener('toggle', () => { d.querySelector('small').textContent = d.open ? '· Ocultar' : '· Ver cuáles'; });
}

/* ---------- Datos ---------- */
async function loadJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
async function loadBase() {
  const [stops, routes] = await Promise.all([loadJSON('data/stops.json'), loadJSON('data/routes.json')]);
  state.routes = routes;
  state.stops = stops.map(([code, name, lat, lon, rts]) => ({ code, name, lat, lon, routes: rts, n: norm(name) }));
  state.stops.forEach((s) => state.stopByCode.set(s.code, s));
}
let schedPromise = null;
function loadSchedule() {
  if (!schedPromise) {
    schedPromise = loadJSON('data/schedule.json').then((s) => (state.schedule = s)).catch((e) => { schedPromise = null; throw e; });
  }
  return schedPromise;
}

/* Tiempo real: la API responde en ISO-8859-1, así que decodificamos a mano. */
async function fetchLive(code) {
  const r = await fetch(LIVE_URL(code), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = await r.arrayBuffer();
  const data = JSON.parse(new TextDecoder('iso-8859-1').decode(buf));
  return (data.estimaciones || []).sort((a, b) => a.minutos - b.minutos);
}

/* ¿Circula el servicio en esa fecha? Si el GTFS cubre la fecha, se usan las fechas
   exactas (festivos incluidos); si no, el mismo día de la semana. */
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
function scheduleCovers(d) {
  const m = state.schedule.meta, n = ymd(d);
  return n >= m.first_date && n <= m.last_date;
}
function serviceDay(d) {
  const svcs = state.schedule.services;
  if (scheduleCovers(d)) {
    const n = ymd(d);
    return (si) => svcs[si][1].includes(n);
  }
  // Fuera del calendario publicado, los festivos van con horario de domingo.
  const holiday = (state.schedule.meta.holidays || []).includes(ymd(d));
  const bit = holiday ? 1 << 6 : 1 << ((d.getDay() + 6) % 7); // lunes = bit 0, domingo = bit 6
  return (si) => (svcs[si][0] & bit) !== 0;
}

/* Si Vitrasa no ha publicado el horario de ese día, de qué días es el que se usa ('' si está publicado):
   «de los lunes», «de los domingos, por ser festivo»… */
const WEEKDAYS_PL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
function estimatedFrom(d) {
  if (!state.schedule || scheduleCovers(d)) return '';
  return (state.schedule.meta.holidays || []).includes(ymd(d)) ? 'de los domingos, por ser festivo' : `de los ${WEEKDAYS_PL[d.getDay()]}`;
}
/* Aviso «Horario estimado» (parada, horario completo y rutas). where: qué se está mirando. */
function estimateNote(d, where = '') {
  const which = estimatedFrom(d);
  if (!which) return '';
  const future = ymd(d) > state.schedule.meta.last_date;
  return `<p class="sched-note" role="note"><b>ℹ️ Horario estimado</b>${future ? `Vitrasa aún no ha publicado el horario de ${ymd(d) === ymd(new Date()) ? 'hoy' : 'este día'}. ` : ''}Se muestra el habitual ${which}; puede haber cambios.${where}</p>`;
}

/* Horario programado: próximas salidas en la parada. */
function nextScheduled(code, windowMin = 120, max = 24) {
  const sch = state.schedule;
  const list = sch && sch.stops[code];
  if (!list) return [];
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = serviceDay(now);
  const yesterday = serviceDay(new Date(now.getTime() - 86400000));
  const out = [];
  for (let i = 0; i < list.length; i += 2) {
    const m = list[i], t = sch.trips[list[i + 1]];
    // Servicio de hoy
    if (m >= nowMin && m <= nowMin + windowMin && today(t[2])) out.push({ m, t });
    // Servicios de ayer que pasan de medianoche (horas >= 24:00)
    if (m >= 1440 && m - 1440 >= nowMin && m - 1440 <= nowMin + windowMin && yesterday(t[2])) out.push({ m: m - 1440, t });
  }
  out.sort((a, b) => a.m - b.m);
  return out.slice(0, max).map(({ m, t }) => ({ min: m, route: t[0], headsign: sch.headsigns[t[1]], wait: m - nowMin }));
}

/* ---------- Paletas de colores ---------- */
const PALETTES = [
  // brand/stop/fill: solo para la muestra de Ajustes (los colores reales están en styles.css)
  { id: 'vitrasa', name: 'Vitrasa', desc: 'Verde, el de los autobuses', brand: '#0a7d3e', stop: '#075a2c', fill: '#fff' },
  { id: 'azul', name: 'Azul', desc: 'El clásico', brand: '#0b5fa5', stop: '#0b5fa5', fill: '#fff' },
  { id: 'ria', name: 'Ría', desc: 'Turquesa de la ría de Vigo', brand: '#00727f', stop: '#00727f', fill: '#fff' },
  { id: 'uva', name: 'Uva', desc: 'Morado', brand: '#6a3fb5', stop: '#5a2ea6', fill: '#fff' },
  { id: 'atardecer', name: 'Atardecer', desc: 'Naranja de puesta de sol en Samil', brand: '#c2410c', stop: '#b23a0a', fill: '#fff' },
  { id: 'chicle', name: 'Chicle', desc: 'Rosa intenso', brand: '#be185d', stop: '#a8144f', fill: '#fff' },
  { id: 'noche', name: 'Noche', desc: 'Azul marino, sobrio', brand: '#1f2a44', stop: '#1f2a44', fill: '#fff' },
  { id: 'contraste', name: 'Alto contraste', desc: 'Negro y amarillo, para ver mejor', brand: '#000', stop: '#000', fill: '#ffd400' },
];
const PALETTE_KEY = 'vigobus.palette';
const paletteVar = (name, fallback) => (getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
function applyPalette(id) {
  if (!PALETTES.some((p) => p.id === id)) id = 'vitrasa';
  document.documentElement.dataset.palette = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paletteVar('--brand', '#0a7d3e'));
  // Paradas del mapa con los colores de la paleta
  if (stopLayer) {
    const color = paletteVar('--stop', '#075a2c'), fillColor = paletteVar('--stop-fill', '#fff');
    stopLayer.eachLayer((l) => l.setStyle({ color, fillColor }));
    map?.fire('zoomend'); // recalcula grosores
  }
}
function setPalette(id) {
  lsSet(PALETTE_KEY, id);
  applyPalette(id);
}

/* ---------- Mapa ---------- */
let map, stopLayer, lineLayer, arrowLayer, favLayer, userMarker, baseLayer;
let arrowLines = []; // [{ pts, color }] líneas que llevan flechas de sentido
let arrowAvoid = null; // L.latLng de la parada de la que vienes: ninguna flecha encima

// Estilos de OpenFreeMap (gratuitos, sin clave). Requieren WebGL.
const MAP_STYLES = {
  claro: { label: 'Claro', url: 'https://tiles.openfreemap.org/styles/positron' },
  colorido: { label: 'Colorido', url: 'https://tiles.openfreemap.org/styles/liberty' },
  brillante: { label: 'Brillante', url: 'https://tiles.openfreemap.org/styles/bright' },
  // El "dark" original apenas tiene contraste: se recolorea con darkStyleFrom (darkstyle.js).
  oscuro: { label: 'Oscuro', url: 'https://tiles.openfreemap.org/styles/dark', transform: (st) => darkStyleFrom(st) },
};
const MAP_STYLE_KEY = 'vigobus.mapStyle3'; // se cambia la clave al cambiar el estilo por defecto
const ATTR_OFM = '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Datos: Concello de Vigo';
const ATTR_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Datos: Concello de Vigo';

function webglSupport() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch { return false; }
}
function defaultStyle() {
  return 'colorido';
}

function setBaseMap(key) {
  if (baseLayer) map.removeLayer(baseLayer);
  baseLayer = null;
  if (key !== 'basico' && state.vectorOk && MAP_STYLES[key]) {
    try {
      const def = MAP_STYLES[key];
      if (def.transform) {
        // Arranca con solo el fondo y, al llegar el estilo original, se pinta ya recoloreado.
        const layer = L.maplibreGL({
          style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': DARK_PALETTE.land } }] },
          attribution: ATTR_OFM,
        }).addTo(map);
        baseLayer = layer;
        fetch(def.url).then((r) => r.json()).then((st) => {
          if (baseLayer === layer) layer.getMaplibreMap().setStyle(def.transform(st));
        }).catch(() => { if (baseLayer === layer) layer.getMaplibreMap().setStyle(def.url); });
      } else {
        baseLayer = L.maplibreGL({ style: def.url, attribution: ATTR_OFM }).addTo(map);
      }
      // Si MapLibre falla después de crearse (p. ej. el navegador pierde WebGL), mapa básico.
      baseLayer.getMaplibreMap?.().on('error', (e) => {
        if (e?.error?.message && /webgl/i.test(e.error.message)) fallbackToBasic();
      });
    } catch { baseLayer = null; }
  }
  if (!baseLayer) {
    baseLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATTR_OSM }).addTo(map);
    key = 'basico';
  }
  baseLayer.bringToBack?.();
  state.mapStyle = key;
  document.querySelectorAll('#styleMenu [data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === key));
}
function fallbackToBasic() {
  if (state.mapStyle === 'basico') return;
  state.vectorOk = false;
  setBaseMap('basico');
  toast('Este navegador no puede mostrar el mapa detallado; se usa el mapa básico');
}

function initMap() {
  // Un único renderer de canvas para todo lo que se dibuja encima del mapa. Con varios,
  // el último canvas creado tapa a los demás y se queda con todos los toques.
  const coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = L.canvas({ padding: 0.5, tolerance: coarse ? 12 : 5 });
  map = L.map('map', { zoomControl: false, renderer, tapHold: true }).setView(VIGO, 14); // tapHold: mantener pulsado también en iOS

  state.vectorOk = webglSupport() && !!L.maplibreGL;
  let saved = null;
  try { saved = localStorage.getItem(MAP_STYLE_KEY); } catch { /* sin almacenamiento */ }
  setBaseMap(saved && (MAP_STYLES[saved] || saved === 'basico') ? saved : defaultStyle());
  if (!state.vectorOk) setTimeout(() => toast('Este navegador no puede mostrar el mapa detallado; se usa el mapa básico'), 800);
  initStyleMenu();

  stopLayer = L.layerGroup().addTo(map);
  lineLayer = L.layerGroup().addTo(map);
  arrowLayer = L.layerGroup().addTo(map);
  favLayer = L.layerGroup().addTo(map);
  map.on('zoomend moveend', renderArrows);
  map.on('dragstart', () => setFollow(false)); // lo mueves tú: deja de seguirte
  for (const s of state.stops) {
    L.circleMarker([s.lat, s.lon], { radius: 5, weight: 2, color: paletteVar('--stop', '#075a2c'), fillColor: paletteVar('--stop-fill', '#fff'), fillOpacity: 1 })
      .on('click', (e) => {
        L.DomEvent.stopPropagation(e); // que no cuente también como toque en el mapa
        // Eligiendo origen/destino del planificador: la parada es el punto elegido.
        if (state.plan?.pick && state.view === 'ruta/elegir') {
          pickPoint({ type: 'stop', code: s.code, lat: s.lat, lon: s.lon, label: stopLabel(s) });
          return;
        }
        go(`#/parada/${s.code}`, { sibling: true });
      })
      .addTo(stopLayer);
  }
  map.on('click', (e) => { if (typeof onMapClickForPick === 'function') onMapClickForPick(e); });
  // Mantener pulsado (o clic derecho): ese punto, con la dirección más cercana y sus opciones.
  map.on('contextmenu', (e) => {
    if (state.plan?.pick) return;
    if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* sin vibración */ }
    openPointAt(e.latlng.lat, e.latlng.lng);
  });
  const updateRadius = () => {
    const z = map.getZoom();
    const r = z >= 17 ? 7 : z >= 15 ? 5.5 : z >= 13 ? 3.5 : 2;
    const base = +paletteVar('--stop-w', '2.5') || 2.5;
    const w = z >= 15 ? base : Math.max(1.5, base - 1);
    stopLayer.eachLayer((l) => l.setStyle({ radius: r, weight: w }));
  };
  map.on('zoomend', updateRadius);
  updateRadius();
}

/* ---------- Capas de recorrido ---------- */
function clearOverlay() {
  lineLayer.clearLayers();
  arrowLayer.clearLayers();
  arrowLines = [];
  arrowAvoid = null;
}
// Al dibujar una línea o una ruta se ocultan el resto de paradas (route() las restaura).
function hideAllStops() {
  if (map.hasLayer(stopLayer)) map.removeLayer(stopLayer);
  if (map.hasLayer(favLayer)) map.removeLayer(favLayer);
}
function showAllStops() {
  if (!map) return;
  if (!map.hasLayer(stopLayer)) {
    stopLayer.addTo(map);
    lineLayer.remove().addTo(map); // que lo dibujado quede por encima de las paradas
  }
  if (!map.hasLayer(favLayer)) favLayer.addTo(map);
  refreshFavLayer();
}

/* Paradas favoritas (★) y lugares guardados (chincheta con su icono) en el mapa. */
function refreshFavLayer() {
  if (!favLayer) return;
  favLayer.clearLayers();
  for (const code of getFavs()) {
    const s = state.stopByCode.get(code);
    if (!s) continue;
    L.marker([s.lat, s.lon], {
      icon: L.divIcon({ className: 'fav-stop-icon', html: '★', iconSize: [24, 24] }),
      title: `${favName(s.code) || s.name} (favorita)`, zIndexOffset: 500,
    }).on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      if (state.plan?.pick && state.view === 'ruta/elegir') return pickPoint({ type: 'stop', code: s.code, lat: s.lat, lon: s.lon, label: stopLabel(s) });
      go(`#/parada/${s.code}`, { sibling: true });
    }).addTo(favLayer);
  }
  if (typeof getPlaces !== 'function') return;
  for (const pl of getPlaces()) {
    L.marker([pl.lat, pl.lon], {
      icon: L.divIcon({ className: 'place-pin-icon', html: `<div class="pin" style="--c:${placeColor(pl.name)}"><span>${icon(placeKind(pl.name))}</span></div>`, iconSize: [34, 40], iconAnchor: [17, 38] }),
      title: pl.name, zIndexOffset: 600,
    }).on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      if (state.plan?.pick && state.view === 'ruta/elegir') return pickPoint(placePoint(pl));
      go(placeHash({ lat: pl.lat, lon: pl.lon, label: pl.label }), { sibling: true });
    }).addTo(favLayer);
  }
}

/* Flechas de sentido sobre un recorrido: triángulos cada ~90 px de pantalla, recalculados
   al hacer zoom o moverse (solo en la parte visible). */
function addDirectionArrows(pts, color) {
  if (pts.length < 2) return;
  arrowLines.push({ pts: pts.map((p) => L.latLng(p)), color });
  renderArrows();
}
function renderArrows() {
  if (!arrowLayer) return;
  arrowLayer.clearLayers();
  if (!arrowLines.length) return;
  const z = map.getZoom();
  const view = map.getPixelBounds().pad(0.15);
  const SPACING = 110, MAX = 250;
  let count = 0;
  for (const { pts, color } of arrowLines) {
    const px = pts.map((ll) => map.project(ll, z));
    let next = SPACING / 2; // distancia a la que va la siguiente flecha
    let acc = 0;
    for (let i = 1; i < px.length && count < MAX; i++) {
      const a = px[i - 1], b = px[i];
      const seg = a.distanceTo(b);
      if (!seg) continue;
      while (acc + seg >= next && count < MAX) {
        const t = (next - acc) / seg;
        const p = L.point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        if (view.contains(p) && !(arrowAvoid && map.project(arrowAvoid, z).distanceTo(p) < 22)) {
          const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          L.marker(map.unproject(p, z), {
            icon: L.divIcon({
              className: 'dir-arrow',
              // Círculo del color de la línea con una flecha blanca: se distingue de las paradas
              // (círculos blancos con borde de color).
              html: `<svg viewBox="-10 -10 20 20" style="transform:rotate(${ang.toFixed(1)}deg)"><circle r="8.5" fill="${esc(color)}" stroke="#fff" stroke-width="1.5"/><path d="M-3 -4.5 L3.5 0 L-3 4.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
              iconSize: [20, 20],
            }),
            interactive: false, keyboard: false,
          }).addTo(arrowLayer);
          count++;
        }
        next += SPACING;
      }
      acc += seg;
    }
  }
}

function initStyleMenu() {
  const menu = $('#styleMenu');
  const items = Object.entries(MAP_STYLES)
    .map(([k, v]) => `<button data-style="${k}" ${state.vectorOk ? '' : 'disabled'}>${v.label}</button>`)
    .join('') + `<button data-style="basico">Básico</button>`;
  menu.innerHTML = `<div class="menu-title">Estilo del mapa</div>${items}`;
  menu.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === state.mapStyle));
  $('#styleBtn').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
  menu.onclick = (e) => {
    const b = e.target.closest('[data-style]');
    if (!b || b.disabled) return;
    setBaseMap(b.dataset.style);
    try { localStorage.setItem(MAP_STYLE_KEY, state.mapStyle); } catch { /* sin almacenamiento */ }
    menu.hidden = true;
  };
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });
}

/* ---------- Tu ubicación ----------
   locate() pide una posición (y el permiso, si hace falta). Con el permiso dado, watchLoc() sigue tu posición
   mientras hay un mapa a la vista (app en pantalla, vista con mapa y panel no a pantalla completa), para que el
   punto azul no se quede donde estabas; sin mapa a la vista se para (batería). El halo es la precisión
   que da el navegador (radio en metros). Sin posición nueva en LOC_STALE_MS, el punto se pone gris.
   «Seguirme»: el botón de ubicación centra el mapa y lo mantiene en ti hasta que lo arrastras
   o la app lo lleva a otro sitio (focusMap/fitMap). */
const LOC_STALE_MS = 60000;
/* «Usar mi ubicación» (Ajustes): apagado, la app no la pide aunque el navegador tenga el permiso. Solo en este
   móvil (el permiso también es de cada móvil): no va en la copia de seguridad. */
const LOC_OFF_KEY = 'vigobus.locOff';
const locOff = () => lsGet(LOC_OFF_KEY, false) === true;
function setLocOff(off) {
  lsSet(LOC_OFF_KEY, off);
  if (off) {
    stopLoc();
    setFollow(false);
    userMarker?.remove(); accCircle?.remove();
    userMarker = accCircle = null;
    state.userPos = null;
    locFix = 0;
  } else locate({ center: false, quiet: true });
}
const ACC_STYLE = { color: '#1a73e8', weight: 1.5, opacity: 0.45, fillColor: '#1a73e8', fillOpacity: 0.15 };
const ACC_STALE = { color: '#8a949e', fillColor: '#8a949e' };
let accCircle, locWatch = null, locTimer = null, locFix = 0, locFollow = false;
function showUserPos(p) {
  state.userPos = [p.coords.latitude, p.coords.longitude];
  locFix = Date.now();
  const acc = Math.max(0, p.coords.accuracy || 0);
  if (!userMarker) {
    accCircle = L.circle(state.userPos, { ...ACC_STYLE, radius: acc, interactive: false }).addTo(map);
    userMarker = L.marker(state.userPos, { icon: L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [18, 18] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
  } else {
    userMarker.setLatLng(state.userPos);
    accCircle.setLatLng(state.userPos).setRadius(acc);
  }
  setLocStale(false);
  juegoPos(p); // gamificación: confirmar un viaje en marcha (juego.js)
}
function setLocStale(on) {
  userMarker?.getElement()?.firstElementChild?.classList.toggle('stale', on);
  accCircle?.setStyle(on ? ACC_STALE : ACC_STYLE); // el mapa dibuja en canvas: colores, no clases
}
function setFollow(on) {
  locFollow = on;
  $('#locateBtn')?.classList.toggle('follow', on);
  $('#locateBtn')?.setAttribute('aria-pressed', on ? 'true' : 'false');
}
// ¿Se ve el mapa? (no en segundo plano, ni en vistas sin mapa, ni con el panel a pantalla completa)
const mapOnScreen = () => {
  const c = document.body.classList;
  return !document.hidden && !c.contains('no-map') && !(c.contains('map-split') && c.contains('sheet-full'));
};
function watchLoc() {
  if (locWatch !== null || !mapOnScreen() || locOff() || !navigator.geolocation) return;
  locWatch = navigator.geolocation.watchPosition(
    (p) => {
      showUserPos(p);
      if (locFollow) focusMap(state.userPos, undefined, true);
    },
    (err) => { if (err.code === 1) stopLoc(); }, // permiso retirado: no insistir
    { enableHighAccuracy: true, maximumAge: 5000 }
  );
  const check = () => { if (locFix && Date.now() - locFix > LOC_STALE_MS) setLocStale(true); };
  check(); // al volver a la app tras un rato: gris hasta que llegue una posición nueva
  locTimer = setInterval(check, 10000);
}
function stopLoc() {
  if (locWatch !== null) navigator.geolocation.clearWatch(locWatch);
  clearInterval(locTimer);
  locWatch = locTimer = null;
}
// Seguir o parar según se vea el mapa: al salir/volver a la app y al cambiar de vista o de tamaño del panel
// (clases de <body>). Solo si ya había ubicación (permiso dado): nunca pregunta por sorpresa.
function syncLoc() {
  if (!mapOnScreen()) stopLoc();
  else if (state.userPos) watchLoc();
}
document.addEventListener('visibilitychange', syncLoc);
new MutationObserver(syncLoc).observe(document.body, { attributes: true, attributeFilter: ['class'] });
function locate({ center = true, quiet = false } = {}) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { if (!quiet) toast('Tu navegador no permite geolocalización'); return resolve(null); }
    if (locOff()) { if (!quiet) toast('Ubicación desactivada en Ajustes'); return resolve(null); }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        showUserPos(p);
        // por encima del panel, si lo hay; centrar en ti no quita «Seguirme»
        if (center) focusMap(state.userPos, Math.max(map.getZoom(), 16), true);
        watchLoc();
        resolve(state.userPos);
      },
      (err) => {
        if (!quiet) toast(err.code === 1 ? 'Permiso de ubicación denegado' : 'No se pudo obtener la ubicación');
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  });
}
/* Botón de ubicación: centra en ti y activa «Seguirme»; si ya te sigue, lo desactiva. */
async function locateBtn() {
  if (locFollow) return setFollow(false);
  if (state.userPos && Date.now() - locFix < LOC_STALE_MS) { // posición reciente: al momento
    focusMap(state.userPos, Math.max(map.getZoom(), 16), true);
    setFollow(true);
    return watchLoc();
  }
  if (await locate()) setFollow(true);
}

/* ---------- Vistas ---------- */
function setLayout(mode) {
  document.body.classList.remove('sheet-full', 'sheet-peek'); // cada vista empieza a media pantalla
  document.body.classList.toggle('map-split', mode === 'split');
  document.body.classList.toggle('no-map', mode === 'panel');
  $('#panel').hidden = mode === 'map';
  setTimeout(() => map.invalidateSize(), 0);
}
const REFRESH_BTN_HTML = '<button class="refresh-btn" id="refreshBtn" aria-label="Actualizar"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/></svg><span>Actualizar</span></button>';
const SHEET_HANDLE = '<div class="sheet-handle" role="button" aria-label="Ampliar o reducir el panel"><span></span></div>';
/* Alto (px) que tapa el panel a media pantalla: el mapa se centra en la parte que queda visible. */
function panelInset() {
  if (!document.body.classList.contains('map-split')) return 0;
  const st = sheetState();
  if (st === 'peek') return 112; // franja del panel encogido (--peek-h)
  if (st === 'full') return 0;   // el mapa no se ve: centro normal
  return Math.round($('#main').clientHeight * 0.52);
}
/* Centra el mapa en un punto, dejándolo en la parte visible por encima del panel. */
function focusMap(latlng, zoom, onMe = false) {
  if (!onMe) setFollow(false); // la app lleva el mapa a otro sitio (no a ti): deja de seguirte
  const z = zoom ?? map.getZoom();
  const p = map.project(L.latLng(latlng), z).add([0, panelInset() / 2]);
  map.setView(map.unproject(p, z), z, { animate: false }); // sin animación: no depende de que termine
}
/* Encaja un recorrido en la parte visible por encima del panel. */
function fitMap(bounds, pad = 24) {
  setFollow(false);
  map.fitBounds(bounds, { paddingTopLeft: [pad, pad], paddingBottomRight: [pad, pad + panelInset()], animate: false });
}

/* Entrada suave del contenido solo al llegar a una pantalla nueva (no al repintar la misma:
   p. ej. Cerca pinta primero la silueta y luego la lista). */
let panelEnterHash = null, panelEnterAt = 0;
function setPanel(html) {
  const p = $('#panel');
  const fresh = location.hash !== panelEnterHash;
  // Si el contenido llega enseguida (< 0,4 s) sustituye a la silueta con la misma entrada suave.
  const animate = fresh || Date.now() - panelEnterAt < 400;
  if (fresh) { panelEnterHash = location.hash; panelEnterAt = Date.now(); }
  p.classList.remove('enter');
  if (animate) void p.offsetWidth; // reinicia la animación
  p.innerHTML = SHEET_HANDLE + html;
  if (animate) p.classList.add('enter');
  p.scrollTop = 0;
  return p;
}
/* Silueta de carga: filas grises con la forma de una llegada o de una parada. */
const skel = (n = 3) => `<span class="sr-only">Cargando…</span>${'<div class="skel" aria-hidden="true"><i class="b1"></i><span class="g"><i class="t1"></i><i class="t2"></i></span><i class="b2"></i></div>'.repeat(n)}`;
const SKEL_CARD = (n) => `<div class="card list">${skel(n)}</div>`;
function stopRow(s, extra = '') {
  return `<a class="row" href="#/parada/${s.code}">
    <div class="grow"><div class="title">${esc(s.name)}</div>
    <div class="sub"><span class="code">Nº ${s.code}</span>${extra}</div></div>
    <div class="chips" style="max-width:45%;justify-content:flex-end">${s.routes.slice(0, 4).map((r) => chip(r, false, false)).join('')}${s.routes.length > 4 ? '<span class="code">+' + (s.routes.length - 4) + '</span>' : ''}</div>
  </a>`;
}

function viewMapa() {
  setLayout('map');
  clearOverlay();
  // Consejo, una sola vez: la primera vez que se abre el mapa (antes salía al arrancar, sin el mapa a la vista).
  if (!lsGet('vigobus.hintLongPress', false)) {
    setTimeout(() => {
      if (state.view !== 'mapa') return; // se ha ido: la próxima vez
      toast('Consejo: mantén pulsado el mapa para usar cualquier punto');
      lsSet('vigobus.hintLongPress', true);
    }, 1200);
  }
  // La app abre en Inicio: la primera vez que se ve el mapa, centrarlo en ti.
  if (!state.mapSeen) {
    state.mapSeen = true;
    if (state.userPos) setTimeout(() => focusMap(state.userPos, Math.max(map.getZoom(), 16), true), 0);
    else locate({ center: true, quiet: true });
  }
}

async function viewCerca(relocate = false) {
  setLayout('panel');
  setPanel(`<h2>Paradas cercanas</h2>${SKEL_CARD(5)}`);
  if (relocate) state.userPos = null;
  const pos = state.userPos || (await locate({ center: false }));
  if (state.view !== 'cerca') return;
  if (!pos) {
    const off = locOff(); // la apagó en Ajustes: se le lleva allí en vez de preguntar
    setPanel(`<h2>Paradas cercanas</h2><div class="card"><div class="empty">${off ? 'Has desactivado tu ubicación en Ajustes.' : 'Activa la ubicación para ver las paradas más cercanas.'}<br><br>
      <button class="seg-btn" id="retryLoc" style="padding:8px 14px;border-radius:999px;border:0;background:var(--brand);color:#fff;font:inherit">${off ? 'Ir a Ajustes' : 'Usar mi ubicación'}</button></div></div>`);
    $('#retryLoc').onclick = () => { if (off) return go('#/ajustes'); state.userPos = null; viewCerca(); };
    return;
  }
  const near = state.stops
    .map((s) => ({ s, d: distM(pos, [s.lat, s.lon]) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 25);
  const LIVE_N = 12; // tiempo real para las más cercanas (para no saturar la API)
  setPanel(`<div class="section-head"><h2>Paradas cercanas</h2>${REFRESH_BTN_HTML}</div>
    <div class="card list">${near.map(({ s, d }, i) => `<a class="row near-row" href="#/parada/${s.code}">
      <div class="grow"><div class="title">${esc(s.name)}</div>
        <div class="sub"><span class="code">Nº ${s.code}</span> · ${fmtDist(d)}</div>
        <div class="near-live" data-near="${s.code}">${i < LIVE_N ? '<span class="code">Cargando llegadas…</span>' : `<span class="code">${s.routes.slice(0, 6).map((r) => esc(state.routes[r].s)).join(' · ')}</span>`}</div>
      </div></a>`).join('')}</div>
    <p class="hint">Llegadas en tiempo real de las ${LIVE_N} paradas más cercanas. Se actualizan cada 30 s.</p>`);
  const view = state.view;
  const loadLive = () => Promise.all(near.slice(0, LIVE_N).map(async ({ s }) => {
    const el = document.querySelector(`[data-near="${s.code}"]`);
    try {
      const est = await fetchLive(s.code);
      if (state.view !== view || !el) return;
      el.innerHTML = est.length
        ? est.slice(0, 4).map((e) => livePill(e, true)).join('')
        : '<span class="code">Sin buses previstos ahora</span>';
    } catch {
      if (el) el.innerHTML = '<span class="code">Tiempo real no disponible</span>';
    }
  }));
  state.refreshView = async () => {
    const btn = $('#refreshBtn');
    if (!btn || btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    await Promise.all([loadLive(), new Promise((r) => setTimeout(r, 600))]);
    if ($('#refreshBtn')) btn.classList.remove('busy');
  };
  // Al pulsar Actualizar también se vuelve a pedir la ubicación (por si te has movido).
  $('#refreshBtn').onclick = () => viewCerca(true);
  clearInterval(state.liveTimer);
  state.liveTimer = setInterval(() => { if (!document.hidden) loadLive(); }, 30000);
  await loadLive();
}

function viewLineas() {
  setLayout('panel');
  setPanel(`<h2>Líneas</h2><div class="card list">${activeLines()
    .map(({ r, i }) => `<a class="row" href="#/linea/${i}">${chip(i, true, false)}<div class="grow"><div class="title" style="white-space:normal">${esc(r.l)}</div></div></a>`)
    .join('')}</div>`);
}

/* from: parada de la que se viene (al tocar una llegada); se marca en el mapa y en la lista. */
function viewLinea(ri, dirIdx = 0, from = null) {
  const r = state.routes[ri];
  if (!r || !hasService(r)) {
    if (r) toast(`La línea ${r.s} no tiene servicio esta semana`);
    return go('#/lineas', { replace: true });
  }
  dirIdx = Math.max(0, Math.min(dirIdx, r.d.length - 1));
  setLayout('split');
  const d = r.d[dirIdx];
  clearOverlay();
  hideAllStops(); // solo las paradas de esta línea
  const pts = d.p ? decodePolyline(d.p) : d.st.map((c) => state.stopByCode.get(c)).filter(Boolean).map((s) => [s.lat, s.lon]);
  if (pts.length) {
    L.polyline(pts, { color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(lineLayer);
    const pl = L.polyline(pts, { color: r.c, weight: 5, interactive: false }).addTo(lineLayer);
    addDirectionArrows(pts, r.c);
    const lineStops = d.st.map((c) => state.stopByCode.get(c)).filter(Boolean);
    lineStops.forEach((s, i) => {
      const end = i === 0 || i === lineStops.length - 1;
      L.circleMarker([s.lat, s.lon], { radius: end ? 8 : 5.5, weight: end ? 4 : 3, color: r.c, fillColor: '#fff', fillOpacity: 1 })
        .on('click', (e) => { L.DomEvent.stopPropagation(e); go(`#/parada/${s.code}`); })
        .addTo(lineLayer);
    });
    const here = lineStops.find((s) => s.code === from);
    if (here) {
      arrowAvoid = L.latLng(here.lat, here.lon);
      renderArrows();
      L.circleMarker([here.lat, here.lon], { radius: 11, weight: 5, color: paletteVar('--brand', '#0a7d3e'), fillColor: '#fff', fillOpacity: 1 })
        .on('click', (e) => { L.DomEvent.stopPropagation(e); go(`#/parada/${here.code}`); })
        .addTo(lineLayer);
    }
    fitMap(pl.getBounds());
  }
  const p = setPanel(`
    <div class="stop-head">${chip(ri, true, false)}<div class="grow"><h2 style="font-size:16px">${esc(r.l)}</h2></div></div>
    <div id="alerts"></div>
    ${r.d.length > 1 ? `<div class="seg">${r.d.map((x, i) => `<button data-dir="${i}" class="${i === dirIdx ? 'on' : ''}">→ ${esc(x.h)}</button>`).join('')}</div>` : `<p class="hint">→ ${esc(d.h)}</p>`}
    <p class="hint bus-note" id="busNote">${icon('bus')} Buscando autobuses de la línea…</p>
    <a class="link-btn" href="#/horario/linea/${ri}/${dirIdx}">${icon('clock')} Ver horario de salidas</a>
    <div class="card list timeline" style="--lc:${esc(r.c)}">${d.st
      .map((c) => state.stopByCode.get(c))
      .filter(Boolean)
      .map((s) => `<a class="row${s.code === from ? ' here' : ''}" href="#/parada/${s.code}"><div class="grow"><div class="title">${esc(s.name)}</div><div class="sub"><span class="code">Nº ${s.code}</span></div></div>${s.code === from ? '<span class="here-tag">Vienes de aquí</span>' : ''}</a>`)
      .join('')}</div>`);
  if (d.p) startLineBuses(ri, d, pts);
  p.querySelector('.timeline .here')?.scrollIntoView({ block: 'center' }); // la lista baja sola hasta tu parada
  // Cambiar de sentido sin que el selector vuelva al principio ni el panel se reduzca.
  p.querySelectorAll('[data-dir]').forEach((b) => (b.onclick = () => {
    const scroll = p.querySelector('.seg')?.scrollLeft || 0;
    const keep = sheetState(); // mismo tamaño de panel (ampliado o encogido) al cambiar de sentido
    viewLinea(ri, +b.dataset.dir, from);
    if (keep !== 'half') document.body.classList.add(keep === 'full' ? 'sheet-full' : 'sheet-peek');
    const seg = $('#panel .seg');
    if (seg) {
      seg.scrollLeft = scroll;
      seg.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }));
  loadAvisos().then(() => renderAlertBox($('#alerts', p), { lines: [r.s] }, `#/avisos/${encodeURIComponent(r.s)}`));
}

async function viewParada(code) {
  const s = state.stopByCode.get(code);
  if (!s) { toast('Parada no encontrada'); return go('#/mapa', { replace: true }); }
  setLayout('split');
  clearOverlay();
  L.circleMarker([s.lat, s.lon], { radius: 11, weight: 4, color: '#e53935', fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  focusMap([s.lat, s.lon], Math.max(map.getZoom(), 16));

  const fav = isFav(code);
  const p = setPanel(`
    <div class="stop-head">
      <div class="grow"><h2>${esc(s.name)}</h2><span class="code">Parada Nº ${s.code}</span>${favName(s.code) ? `<div class="fav-alias">★ ${esc(favName(s.code))}</div>` : ''}</div>
      <button class="star-btn ${fav ? 'on' : ''}" id="favBtn" aria-label="Favorita" aria-pressed="${fav}">
        <svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z"/></svg>
      </button>
    </div>
    <div class="chips" style="margin:0 4px">${s.routes.map((r) => chip(r, false, true, s.code)).join('')}</div>
    <div class="plan-btns ico">
      <a href="#/horario/parada/${s.code}">${icon('clock')}<span>Horario</span></a>
      <button data-plan="to">${icon('flag')}<span>Cómo llegar aquí</span></button>
      <button data-plan="from">${icon('depart')}<span>Salir desde aquí</span></button>
      ${juegoDiscBtn(s.code)}
    </div>
    ${juegoDiscLine(s.code)}
    <div id="alerts"></div>
    <div class="section-head"><h3><span class="live-badge"><span class="wave"></span>Llegadas en tiempo real</span></h3><button class="refresh-btn" id="refreshBtn" aria-label="Actualizar"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/></svg><span>Actualizar</span></button></div>
    <div class="card list" id="live">${skel(3)}</div>
    <p class="hint" id="liveInfo"></p>
    <h3>Horario programado (próximas 2 h)</h3>
    <div id="schedNote"></div>
    <div class="card" id="sched">${skel(2)}</div>
    <div id="schedTap"></div>
    <p class="hint" id="schedHint"></p>`);
  $('#favBtn', p).onclick = (e) => {
    const on = toggleFav(code);
    e.currentTarget.classList.toggle('on', on);
    e.currentTarget.setAttribute('aria-pressed', on);
  };
  p.querySelectorAll('[data-plan]').forEach((b) => (b.onclick = () => planFromStop(code, b.dataset.plan)));
  bindJuegoParada(p, s); // «Descubrir» y «Subo» (gamificación, juego.js)

  const refreshLive = async () => {
    const box = $('#live');
    if (!box) return;
    try {
      const est = await fetchLive(code);
      if (state.view !== `parada/${code}`) return;
      updateStopBuses(s, est);
      const subo = juegoSuboFilas(code, est); // gamificación: «Subo» o «Cancelar» en algunas filas (juego.js)
      box.innerHTML = est.length
        ? est.map((e, i) => {
            const at = fmtTime(new Date().getHours() * 60 + new Date().getMinutes() + e.minutos);
            const cls = e.minutos <= 0 ? 'now' : e.minutos <= 3 ? 'soon' : '';
            // Con línea conocida, la fila lleva a la línea en el sentido del bus, marcando esta parada.
            const ri = offSchedule(e.linea) ? -1 : lineByName(String(e.linea).trim());
            const open = ri >= 0 && hasService(state.routes[ri]) ? `a class="row live-row" href="#/linea/${ri}/${dirForArrival(ri, code, e.ruta)}/${code}"` : 'div class="row live-row"';
            const eta = `<div class="eta ${cls}">${cls ? '<span class="wave"></span>' : ''}<span class="min">${e.minutos <= 0 ? 'Llegando' : e.minutos + ' min'}</span></div>`;
            return `<${open}>${chipByName(e.linea)}<div class="grow"><div class="title">${esc(e.ruta)}</div><div class="sub">${offSchedule(e.linea) ? 'Fuera del horario publicado · ' : ''}${e.metros ? `a ${fmtDist(e.metros)} · ` : ''}pasa a las ${at}</div></div>
            ${subo[i] ? `<div class="etab">${eta}${subo[i]}</div>` : eta}</${open.split(' ')[0]}>`;
          }).join('')
        : `<div class="empty">No hay autobuses previstos en este momento.</div>`;
      $('#liveInfo').textContent = `Actualizado a las ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · se actualiza cada 10 s · en el mapa, el autobús más próximo de cada línea (posición aproximada)`;
    } catch (err) {
      box.innerHTML = `<div class="empty">No se pudo consultar el tiempo real${navigator.onLine ? '' : ' (sin conexión)'}.</div>`;
    }
  };
  const renderSched = async () => {
    try {
      await loadSchedule();
      if (state.view !== `parada/${code}`) return;
      const next = nextScheduled(code); // calculado con la hora de ahora
      const est = estimateNote(new Date(), ' Fíjate en las llegadas en tiempo real.');
      $('#schedNote').innerHTML = est;
      $('#schedHint').textContent = est ? '' : 'Horario publicado por Vitrasa. Los festivos van con el horario de domingo.';
      $('#sched').innerHTML = next.length
        ? `<div class="sched">${next.map((n) => depLink(n.route, code, n.headsign, n.min, `${chip(n.route, false, false)}${fmtTime(n.min)}`)).join('')}</div>`
        : `<div class="empty">Sin salidas programadas en las próximas 2 horas.</div>`;
      $('#schedTap').innerHTML = next.length ? TAP_HINT : '';
    } catch {
      if ($('#sched')) $('#sched').innerHTML = `<div class="empty">No se pudo cargar el horario.</div>`;
    }
  };
  const renderAlerts = (force) => loadAvisos(force).then(() => {
    const el = $('#alerts');
    if (!el || state.view !== `parada/${code}`) return;
    el.innerHTML = '';
    renderAlertBox(el, { lines: s.routes.map((ri) => state.routes[ri].s), stop: s.code }, `#/avisos/parada-${s.code}`);
  });
  const startTimer = () => {
    clearInterval(state.liveTimer);
    state.liveTimer = setInterval(() => { if (!document.hidden) refreshLive(); }, LIVE_REFRESH_MS);
  };
  // Botón Actualizar (y al volver a la app): tiempo real, horario y avisos.
  state.refreshView = async () => {
    const btn = $('#refreshBtn');
    if (!btn || btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    startTimer(); // los 10 s vuelven a contar desde ahora
    // Mínimo medio segundo de giro, para que se note que ha actualizado.
    await Promise.allSettled([refreshLive(), renderSched(), renderAlerts(true), new Promise((r) => setTimeout(r, 600))]);
    if ($('#refreshBtn')) btn.classList.remove('busy');
  };
  $('#refreshBtn', p).onclick = () => state.refreshView();

  renderAlerts(false);
  refreshLive();
  startTimer();
  renderSched();
}

function renderFavEdit(favs) {
  const p = setPanel(`<div class="section-head"><h2>Editar favoritas</h2><button class="refresh-btn" id="favDoneBtn">✓ <span>Hecho</span></button></div>
    <div class="card list">${favs.map((s, i) => `<div class="row fav-edit-row">
      <div class="grow"><div class="title">${esc(favName(s.code) || s.name)}</div><div class="sub">${favName(s.code) ? esc(s.name) + ' · ' : ''}Nº ${s.code}</div></div>
      <button class="fe-btn" data-ren="${s.code}" aria-label="Poner nombre">${icon('pencil')}</button>
      <button class="fe-btn" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">▲</button>
      <button class="fe-btn" data-down="${i}" ${i === favs.length - 1 ? 'disabled' : ''} aria-label="Bajar">▼</button>
      <button class="fe-btn" data-rm="${s.code}" aria-label="Quitar">✕</button>
    </div>`).join('')}</div>
    <p class="hint">${icon('pencil')} pon un nombre propio (por ejemplo «Parada de casa»); déjalo vacío para usar el oficial. ▲▼ cambia el orden.</p>`);
  const move = (i, d) => { const f = getFavs(); [f[i], f[i + d]] = [f[i + d], f[i]]; setFavs(f); viewInicio(); };
  p.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => move(+b.dataset.up, -1)));
  p.querySelectorAll('[data-down]').forEach((b) => (b.onclick = () => move(+b.dataset.down, 1)));
  p.querySelectorAll('[data-ren]').forEach((b) => (b.onclick = () => {
    const code = +b.dataset.ren, s = state.stopByCode.get(code);
    const name = window.prompt(`Nombre para «${s.name}» (vacío = el oficial):`, favName(code));
    if (name === null) return;
    setFavName(code, name.trim());
    viewInicio();
  }));
  p.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => {
    const s = state.stopByCode.get(+b.dataset.rm);
    if (confirm(`¿Quitar «${favName(s.code) || s.name}» de favoritas?`)) { setFavs(getFavs().filter((c) => c !== s.code)); viewInicio(); }
  }));
  $('#favDoneBtn').onclick = () => endEdit(true); // Hecho: se guarda
}
/* Modo edición (favoritas en Inicio, lugares en Mis datos): es un paso de la navegación ('e'). Al entrar
   se guarda una copia; «Hecho» guarda los cambios y Atrás sale deshaciéndolos («Cambios descartados»). */
const EDIT_KINDS = {
  fav: { view: 'inicio', flag: 'favEdit',
    take: () => ({ favs: getFavs(), names: lsGet(FAV_NAMES_KEY, {}) }),
    put: (c) => { setFavs(c.favs); lsSet(FAV_NAMES_KEY, c.names); } },
  places: { view: 'datos', flag: 'placeEdit', // al renombrar cambia también el lugar recordado en las recientes
    take: () => ({ places: getPlaces(), recent: lsGet(RECENT_KEY, []) }),
    put: (c) => { setPlaces(c.places); lsSet(RECENT_KEY, c.recent); } },
};
const rerenderEdit = (k) => { if (hashName(location.hash) === EDIT_KINDS[k].view) (k === 'fav' ? viewInicio : viewDatos)(); };
function startEdit(kind) {
  const k = EDIT_KINDS[kind];
  state.editSnap = { kind, data: k.take() };
  state[k.flag] = true;
  if (nav.i === 0) navPush(nav.stack[0].h); // el paso de aviso de salida, para que Atrás desde Inicio siga avisando
  navPush(nav.stack[nav.i].h, 'e');
  rerenderEdit(kind);
}
function endEdit(save) {
  if (save && state.editSnap) state.editSnap.data = null; // «Hecho»: no se restaura nada
  if (nav.stack[nav.i]?.s === 'e') return history.back(); // lo termina onHistory → editLeft()
  editLeft();
}
function editLeft() {
  const snap = state.editSnap;
  state.editSnap = null;
  state.favEdit = state.placeEdit = false;
  if (!snap) return;
  const k = EDIT_KINDS[snap.kind];
  if (snap.data) {
    const changed = JSON.stringify(snap.data) !== JSON.stringify(k.take());
    k.put(snap.data);
    if (changed) toast('Cambios descartados');
  }
  rerenderEdit(snap.kind);
}
const startFavEdit = () => startEdit('fav');

/* ---------- Horarios (#/horarios) ----------
   Desde Inicio: atajos al horario sin escribir (tus paradas, las 3 más cercanas, todas las líneas con
   su recorrido, porque hay variantes de nombre casi igual);
   el buscador de arriba busca paradas y líneas y abre su horario. */
function viewHorarios() {
  setLayout('panel');
  const row = (s, sub) => `<a class="row" href="#/horario/parada/${s.code}"><span class="pic" style="--c:#7a3fe0">${icon('clock')}</span><div class="grow"><div class="title">${esc(favName(s.code) || s.name)}</div><div class="sub">${sub}</div></div><span class="chev" aria-hidden="true">›</span></a>`;
  const favs = getFavs().map((c) => state.stopByCode.get(c)).filter(Boolean);
  const lines = activeLines();
  const p = setPanel(`<h2>Horarios</h2><p class="hint">Elige una parada o una línea para ver a qué hora pasa, o búscala arriba.</p>
    ${favs.length ? `<h3>Tus paradas</h3><div class="card list">${favs.map((s) => row(s, `Nº ${s.code}`)).join('')}</div>` : ''}
    <div id="hNear"></div>
    <h3>Por línea</h3><div class="card list">${lines.map(({ r, i }) => `<a class="row" href="#/horario/linea/${i}/0">${chip(i, true, false)}<div class="grow"><div class="title" style="white-space:normal">${esc(r.l)}</div></div><span class="chev" aria-hidden="true">›</span></a>`).join('')}</div>`);
  const view = state.view;
  const near = (pos) => {
    if (!pos || state.view !== view) return;
    const list = state.stops.map((s) => ({ s, d: distM(pos, [s.lat, s.lon]) })).sort((a, b) => a.d - b.d).slice(0, 3);
    $('#hNear', p).innerHTML = `<h3>Cerca de ti</h3><div class="card list">${list.map(({ s, d }) => row(s, `a ${fmtDist(d)} · Nº ${s.code}`)).join('')}</div>`;
  };
  if (state.userPos) near(state.userPos);
  else locate({ center: false, quiet: true }).then(near);
}

/* ---------- Inicio ----------
   Pantalla principal (sin barra inferior): saludo, última ruta (12 h), «Ir a…» con los lugares,
   los accesos con icono y las paradas favoritas con sus llegadas (se actualizan cada 30 s). */
const LAST_ROUTE_MS = 12 * 3600e3;
function lastRoute() {
  const r = lsGet(RECENT_KEY, [])[0];
  // r.hid: el usuario quitó la última de Inicio; la siguiente no «asciende» hasta una búsqueda nueva.
  return r && r.t && !r.hid && validRecent(r) && r.to.label && Date.now() - r.t < LAST_ROUTE_MS ? r : null;
}
// Origen de una ruta reciente para la vuelta. «Tu ubicación» no se guarda: solo el lugar guardado
// junto al que estabas (r.atPlace); si no lo hay, la vuelta deja el destino por elegir.
function recentOrigin(r) {
  if (r.from.type !== 'loc') return r.from;
  const pl = r.atPlace && getPlaces().find((q) => q.name === r.atPlace);
  return pl ? placePoint(pl) : null;
}
function lastRouteHtml(r) {
  const hm = new Date(r.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const ico = savedPlaceAt(r.to.lat, r.to.lon) ? placeIcon(savedPlaceAt(r.to.lat, r.to.lon).name) : `<span class="pic" style="--c:var(--muted)">${icon('history')}</span>`;
  return `<div class="last-mini">
    <div class="lm-main">${ico}<span class="lm-txt"><b>${esc(r.to.label)}</b><small>Última ruta, ${hm}<br>desde ${esc(r.from.type === 'loc' && r.atPlace ? r.atPlace : r.from.label)}</small></span></div>
    <button class="lm-btn" id="lastGo">${icon('go')}<span>Ir</span></button>
    <button class="lm-btn" id="lastBack">${icon('swap')}<span>Vuelta</span></button>
    <button class="lm-x" id="lastDel" aria-label="Quitar y borrar esta ruta">✕</button>
  </div>`;
}
function bindLastRoute(p, r) {
  const plan = (from, to) => {
    Object.assign(state.plan, { from, to, mode: 'now', result: null });
    go('#/ruta');
  };
  $('#lastGo', p)?.addEventListener('click', () => plan(r.from, r.to));
  $('#lastBack', p)?.addEventListener('click', () => plan(r.to, recentOrigin(r)));
  $('#lastDel', p)?.addEventListener('click', () => {
    const before = lsGet(RECENT_KEY, []);
    const rest = before.slice(1);
    if (rest[0]) rest[0] = { ...rest[0], hid: 1 };
    lsSet(RECENT_KEY, rest);
    $('.last-mini', p)?.remove();
    toast('Ruta borrada', { label: 'Deshacer', run: () => { lsSet(RECENT_KEY, before); if (state.view === 'inicio') viewInicio(); } });
  });
}
/* Qué aparece en Inicio (Ajustes → Pantalla de Inicio). vigobus.home = {order, hidden, hiddenActs}:
   orden de los 4 bloques, bloques ocultos y accesos ocultos. El saludo va siempre arriba. */
const HOME_KEY = 'vigobus.home';
const HOME_BLOCKS = { last: ['Última ruta', 'La de las últimas 12 horas'], go: ['Ir a…', 'Tus lugares guardados'], acts: ['Accesos', 'Elige cuáles, abajo'], favs: ['Tus paradas', 'Favoritas con sus llegadas'] };
const HOME_ACTS = [
  { id: 'mapa', href: '#/mapa', c: '#0a7d3e', ic: 'map', label: 'Mapa' },
  { id: 'ruta', href: '#/ruta', c: '#1c7ed6', ic: 'route', label: 'Cómo llegar' },
  { id: 'cerca', href: '#/cerca', c: '#e8590c', ic: 'pin', label: 'Paradas cerca' },
  { id: 'lineas', href: '#/lineas', c: '#c2255c', ic: 'bus', label: 'Líneas' },
  { id: 'horarios', href: '#/horarios', c: '#7a3fe0', ic: 'clock', label: 'Horarios' },
  { id: 'avisos', href: '#/avisos', c: '#b88a00', cd: '#f2b300', ic: 'bell', label: 'Avisos' }, // cd: tono para el modo oscuro
];
function homeConf() {
  const c = lsGet(HOME_KEY, {});
  const order = (Array.isArray(c.order) ? c.order : []).filter((k) => k in HOME_BLOCKS);
  for (const k of Object.keys(HOME_BLOCKS)) if (!order.includes(k)) order.push(k);
  return { order, hidden: Array.isArray(c.hidden) ? c.hidden : [], hiddenActs: Array.isArray(c.hiddenActs) ? c.hiddenActs : [] };
}
const setHomeConf = (c) => lsSet(HOME_KEY, c);
// Accesos que se ven ahora: los de siempre y, con el modo de pruebas de la gamificación, Logros (juego.js).
const homeActs = () => (juegoPruebas() ? [...HOME_ACTS, JUEGO_ACT] : HOME_ACTS);
const actTile = (a) => {
  const t = homeTile(a.href, a.cd ? `${a.c};--cd:${a.cd}` : a.c, a.ic, a.label);
  return a.id === 'avisos' ? t.replace('</a>', '<b class="home-badge" id="homeAvisosBadge" hidden></b></a>') : t; // contador de avisos
};
const actsGrid = (list) => `<nav class="acts" aria-label="Secciones" style="--cols:${actsCols(list.length)}">${list.map(actTile).join('')}</nav>`;
// Todos los accesos (desde el menú del saludo si hay alguno oculto, o el enlace si están todos ocultos).
function viewAccesos() {
  setLayout('panel');
  setPanel(`<h2>Todos los accesos</h2>${actsGrid(homeActs())}<p class="hint">Elige qué accesos se ven en Inicio en Ajustes → Pantalla de Inicio.</p>`);
  updateAvisosBadge();
}

/* ---------- Tema: claro, oscuro o como el sistema (Ajustes) ----------
   vigobus.theme = 'system' | 'light' | 'dark'. Se aplica con data-theme en <html> (también en index.html,
   antes de pintar). Con «Como el sistema» sigue los cambios del móvil al momento. El mapa va aparte. */
const THEME_KEY = 'vigobus.theme';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const getTheme = () => { const t = lsGet(THEME_KEY, 'system'); return ['light', 'dark'].includes(t) ? t : 'system'; };
function applyTheme() {
  const t = getTheme();
  document.documentElement.dataset.theme = t === 'system' ? (darkQuery.matches ? 'dark' : 'light') : t;
}
function setTheme(t) { lsSet(THEME_KEY, t); applyTheme(); }
darkQuery.addEventListener?.('change', applyTheme);
applyTheme();

/* ---------- Bienvenida (solo la primera vez) ----------
   Pantalla corta con lo que hace la app: «Empezar» deja en Inicio la tarjeta «Primeros pasos» (ubicación
   explicada antes de pedirla, guardar casa o trabajo, añadir una favorita; cada tarea con «Saltar»);
   «Saltar todo» va a Inicio sin la tarjeta. vigobus.welcome = {seen, card, skip: [tareas saltadas]}.
   Quien ya usaba la app (tiene favoritas o lugares) no la ve. */
const WELCOME_KEY = 'vigobus.welcome';
function welcomeFirstRun() {
  const w = lsGet(WELCOME_KEY, null);
  if (w) return !w.seen;
  if (getFavs().length || getPlaces().length) { lsSet(WELCOME_KEY, { seen: true, card: false, skip: [] }); return false; }
  return true;
}
function showWelcome() {
  const el = document.createElement('div');
  el.className = 'welcome';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'wlTitle');
  el.innerHTML = `<div class="wl-in">
    <img class="wl-logo" src="icons/icon-any-192.png" alt="">
    <h1 id="wlTitle" tabindex="-1">Te damos la bienvenida a Vigo Bus</h1>
    <p class="wl-lead">Los autobuses urbanos de Vigo, en tu móvil</p>
    <ul class="wl-list">
      <li><span class="pic" style="--c:#2f9e44">${icon('clock')}</span><div><b>Llegadas en tiempo real</b><span>Cuánto falta para tu bus en cada parada</span></div></li>
      <li><span class="pic" style="--c:#1c7ed6">${icon('route')}</span><div><b>Cómo llegar</b><span>Rutas en bus a cualquier dirección de Vigo</span></div></li>
      <li><span class="pic" style="--c:#d9a400">${icon('star')}</span><div><b>Lo tuyo a mano</b><span>Guarda tus paradas y lugares para verlos en Inicio</span></div></li>
    </ul>
    <p class="wl-priv">${icon('lock')}<span>Todo se guarda solo en tu móvil. Sin cuentas ni registros.</span></p>
    <div class="wl-btns">
      <button class="btn-primary" id="wlGo">Empezar</button>
      <button class="wl-skip" id="wlSkip">Saltar todo</button>
      <p class="wl-note">«Empezar» te deja en Inicio unos primeros pasos opcionales; «Saltar todo», no.</p>
    </div></div>`;
  document.body.append(el);
  document.body.classList.add('welcome-open');
  setTimeout(() => $('#wlTitle', el)?.focus(), 50);
  // Solo cambia vigobus.welcome: favoritas, lugares y demás datos no se tocan (también al repetirla desde Ajustes).
  const close = (card) => {
    lsSet(WELCOME_KEY, { seen: true, card, skip: [] });
    el.remove();
    document.body.classList.remove('welcome-open');
    if (state.view === 'inicio') viewInicio();
    else go(HOME); // repetida desde Ajustes: se vuelve a Inicio para ver los primeros pasos
  };
  $('#wlGo', el).onclick = () => close(true);
  $('#wlSkip', el).onclick = () => close(false);
}
// Tarjeta «Primeros pasos» de Inicio: tareas hechas (se marcan solas), saltadas o pendientes.
const FIRST_STEPS = [
  { id: 'loc', label: 'Permite tu ubicación', done: () => !!state.userPos || state.locGranted },
  { id: 'place', label: 'Guarda tu casa o tu trabajo', done: () => getPlaces().length > 0 },
  { id: 'fav', label: 'Añade una parada favorita', done: () => getFavs().length > 0 },
];
function firstStepsHtml() {
  const w = lsGet(WELCOME_KEY, null);
  if (!w || (!w.card && !state.fsDoneShow)) return '';
  const left = FIRST_STEPS.filter((t) => !w.skip.includes(t.id) && !t.done());
  // Sin nada pendiente (todo hecho o saltado, p. ej. al repetir la bienvenida con datos): se enseña UNA vez
  // con todo marcado y «¡Todo listo!», para que se vea que ha hecho algo; la siguiente visita ya no sale.
  const allDone = !left.length;
  if (allDone && w.card) { lsSet(WELCOME_KEY, { ...w, card: false }); state.fsDoneShow = true; } // hasta salir de Inicio
  return `<section class="first-steps${allDone ? ' all-done' : ''}" aria-labelledby="fsTitle">
    <div class="fs-head"><h3 id="fsTitle">${allDone ? '¡Todo listo!' : 'Primeros pasos'}</h3><button class="fs-hide" id="fsHide">Ocultar</button></div>
    <p>${allDone ? 'Ya tienes la app preparada.' : 'Opcional. Puedes saltar cada paso o ocultarlo todo.'}</p>
    ${FIRST_STEPS.map((t) => {
      const done = t.done(), skipped = w.skip.includes(t.id);
      if (skipped) return '';
      return `<div class="fs-row${done ? ' done' : ''}">
        <button class="fs-do" data-fs="${t.id}" ${done ? 'disabled' : ''}><span class="box" aria-hidden="true">${done ? '✓' : ''}</span><span class="t">${t.label}</span>${done ? '<span class="sr-only">(hecho)</span>' : ''}</button>
        ${done ? '' : `<button class="fs-skip" data-fskip="${t.id}" aria-label="Saltar: ${t.label}">Saltar</button>`}
      </div>${t.id === 'loc' && !done ? `<div class="fs-loc" id="fsLoc" hidden>
        <p>Sirve para ver las paradas cercanas y calcular rutas desde donde estás. <b>No se guarda.</b> Solo sale del móvil si abres «Ir andando», para calcular el camino a pie. Después el móvil te preguntará si das permiso.</p>
        <div class="fs-loc-btns"><button class="btn-secondary" data-fskip="loc">Ahora no</button><button class="btn-primary" id="fsLocGo">Permitir</button></div></div>` : ''}`;
    }).join('')}
  </section>`;
}
// ¿El móvil ya dio permiso de ubicación? (sin pedirlo). null si el navegador no lo dice.
const locPermission = () => (navigator.permissions?.query({ name: 'geolocation' }).then((r) => r.state).catch(() => null) || Promise.resolve(null));
function bindFirstSteps(p) {
  const box = $('.first-steps', p);
  if (!box) return;
  if (!state.locGranted) locPermission().then((st) => { if (st === 'granted') { state.locGranted = true; if (state.view === 'inicio' && $('.first-steps')) viewInicio(); } });
  const w = () => lsGet(WELCOME_KEY, { seen: true, card: true, skip: [] });
  $('#fsHide', box).onclick = () => { state.fsDoneShow = false; lsSet(WELCOME_KEY, { ...w(), card: false }); viewInicio(); toast('Primeros pasos ocultos'); };
  box.querySelectorAll('[data-fskip]').forEach((b) => (b.onclick = () => {
    const cur = w(); lsSet(WELCOME_KEY, { ...cur, skip: [...new Set([...cur.skip, b.dataset.fskip])] }); viewInicio();
  }));
  box.querySelectorAll('[data-fs]').forEach((b) => (b.onclick = () => {
    const id = b.dataset.fs;
    if (id === 'loc') { const l = $('#fsLoc', box); l.hidden = !l.hidden; return; }
    if (id === 'place') return startSearch('place');
    if (id === 'fav') { go('#/cerca'); toast('Abre una parada y pulsa la estrella ☆'); }
  }));
  $('#fsLocGo', box)?.addEventListener('click', async () => {
    const pos = await locate({ center: false });
    if (state.view === 'inicio') viewInicio();
    if (pos) toast('Ubicación activada');
  });
}

/* Rejilla de accesos que se adapta al número: 3 → 3 columnas, 4 → 4, 5-6 → 3 (3 + 3), 7-8 → 4. */
const actsCols = (n) => (n <= 4 ? n : n <= 6 ? 3 : 4);
/* Menú del botón junto al saludo (Mis datos, Ajustes). Es un paso de la navegación ('m'): Atrás lo cierra;
   tocar fuera también; al elegir una opción, go() sustituye ese paso por la pantalla. */
function openHomeMenu() {
  const m = $('#hiMenu');
  if (!m || !m.hidden) return;
  m.hidden = false;
  $('#hiBtn').setAttribute('aria-expanded', 'true');
  if (nav.i === 0) navPush(HOME); // el paso de aviso de salida, para que Atrás desde Inicio siga avisando
  navPush(HOME, 'm');
  setTimeout(() => document.addEventListener('click', closeOnOutside, true), 0);
}
// Un toque fuera del menú solo lo cierra (no pulsa lo que haya debajo, para no mezclar dos navegaciones).
function closeOnOutside(e) {
  const m = $('#hiMenu');
  if (!m || m.hidden) return document.removeEventListener('click', closeOnOutside, true); // ya se cambió de pantalla
  if (e.target.closest('#hiMenu')) return;
  e.preventDefault();
  e.stopPropagation();
  closeHomeMenu(true);
}
function closeHomeMenu(pop) {
  document.removeEventListener('click', closeOnOutside, true);
  const m = $('#hiMenu');
  if (m) { m.hidden = true; $('#hiBtn')?.setAttribute('aria-expanded', 'false'); }
  if (pop && nav.stack[nav.i]?.s === 'm') history.back(); // quita el paso del menú
}
const homeTile = (href, color, ic, label, extra = '') => `<a href="${href}"${extra}><span class="pic" style="--c:${color}">${icon(ic)}</span><span>${label}</span></a>`;
function greeting() {
  const h = new Date().getHours();
  return h >= 6 && h < 14 ? 'Buenos días' : h >= 14 && h < 21 ? 'Buenas tardes' : 'Buenas noches';
}
async function viewInicio() {
  setLayout('panel');
  const favs = getFavs().map((c) => state.stopByCode.get(c)).filter(Boolean);
  if (state.favEdit && favs.length) return renderFavEdit(favs);
  const places = getPlaces();
  const last = lastRoute();
  const conf = homeConf();
  const allActs = homeActs();
  const acts = allActs.filter((a) => !conf.hiddenActs.includes(a.id));
  const blocks = {
    last: last ? lastRouteHtml(last) : '',
    go: `<h3>Ir a…</h3>
    <div class="go-row">${places.map((pl, i) => `<a href="#/ruta" data-go="${i}">${placeIcon(pl.name)}<span>${esc(pl.name)}</span></a>`).join('')}<button class="add" id="addPlace">${`<span class="pic" style="--c:var(--muted)">${icon('plus')}</span>`}<span>Añadir</span></button></div>`,
    // Con todos los accesos ocultos queda un enlace pequeño, para no quedarse sin salida (Inicio no tiene barra).
    acts: acts.length ? actsGrid(acts) : `<div class="all-acts"><a href="#/accesos">Todos los accesos ›</a></div>`,
    favs: favs.length ? `<div class="section-head"><h3>Tus paradas</h3><button class="refresh-btn" id="favEditBtn">${icon('pencil')} <span>Editar</span></button>${REFRESH_BTN_HTML}</div>
    <div class="card list">${favs.map((s) => `<a class="row fav-row" href="#/parada/${s.code}"><div class="grow"><div class="title">${esc(favName(s.code) || s.name)}</div>
      ${favName(s.code) ? `<div class="sub">${esc(s.name)}</div>` : ''}
      <div class="sub fav-live" data-fav="${s.code}"><span class="code">Nº ${s.code}</span> · cargando…</div></div></a>`).join('')}</div>
    <p class="hint">Próximas llegadas en tiempo real.</p>`
    : `<h3>Tus paradas</h3><div class="card"><div class="empty">Aún no tienes paradas favoritas.<br>Abre una parada y pulsa la estrella ☆ para verla aquí con sus llegadas.</div></div>`,
  };
  const p = setPanel(`<div class="home">
    <div class="home-hi"><h2>${greeting()}</h2>
      <button class="hi-btn" id="hiBtn" aria-label="Mis datos y ajustes" aria-haspopup="true" aria-expanded="false">${icon('settings')}</button>
      <div class="hi-menu" id="hiMenu" hidden>
        ${acts.length < allActs.length ? `<a href="#/accesos"><span class="pic" style="--c:#0a7d3e">${icon('grid')}</span>Todos los accesos</a>` : ''}
        <a href="#/datos"><span class="pic" style="--c:#495057">${icon('lock')}</span>Mis datos</a>
        <a href="#/ajustes"><span class="pic" style="--c:#868e96">${icon('settings')}</span>Ajustes</a>
      </div></div>
    ${firstStepsHtml()}
    ${conf.order.filter((k) => k === 'acts' || !conf.hidden.includes(k)).map((k) => blocks[k]).join('\n')}
  </div>`);
  updateAvisosBadge();
  bindFirstSteps(p);
  if (last && $('.last-mini', p)) bindLastRoute(p, last);
  p.querySelectorAll('[data-go]').forEach((a) => (a.onclick = () => {
    Object.assign(state.plan, { to: placePoint(places[+a.dataset.go]), from: { type: 'loc', label: 'Tu ubicación' }, mode: 'now', result: null });
  }));
  $('#addPlace', p)?.addEventListener('click', () => startSearch('place'));
  $('#hiBtn', p).onclick = (e) => { e.stopPropagation(); $('#hiMenu', p).hidden ? openHomeMenu() : closeHomeMenu(true); };
  if (!favs.length || conf.hidden.includes('favs')) return; // sin paradas a la vista, no se piden llegadas
  $('#favEditBtn', p).onclick = startFavEdit;
  const view = state.view;
  const loadAll = () => Promise.all(favs.map(async (s) => {
    const el = document.querySelector(`[data-fav="${s.code}"]`);
    try {
      const est = await fetchLive(s.code);
      if (state.view !== view || !el) return;
      el.innerHTML = `<span class="code">Nº ${s.code}</span>` + (est.length
        ? `<div class="lpills">${est.slice(0, 4).map((e) => livePill(e)).join('')}</div>`
        : ' · sin buses previstos');
    } catch {
      if (el) el.innerHTML = `<span class="code">Nº ${s.code}</span> · sin conexión`;
    }
  }));
  state.refreshView = async () => {
    const btn = $('#refreshBtn');
    if (!btn || btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    await Promise.all([loadAll(), new Promise((r) => setTimeout(r, 600))]);
    if ($('#refreshBtn')) btn.classList.remove('busy');
  };
  $('#refreshBtn').onclick = () => state.refreshView();
  clearInterval(state.liveTimer); // route() lo para al cambiar de pantalla
  state.liveTimer = setInterval(() => { if (!document.hidden && state.view === view) loadAll(); }, 30000);
  await loadAll();
}

/* filtro: undefined (todos), 'C1' (una línea) o 'parada-3250' (una parada). */
async function viewAvisos(filter) {
  setLayout('panel');
  setPanel(`<h2>Avisos de servicio</h2>${SKEL_CARD(3)}`);
  const view = state.view;
  const all = await loadAvisos(true);
  if (state.view !== view) return;
  const seen = new Set(lsGet(AVISOS_SEEN_KEY, []));
  let list = all, title = 'Avisos de servicio';
  if (filter && filter.startsWith('parada-')) {
    const s = state.stopByCode.get(+filter.slice(7));
    if (s) {
      list = avisosFor({ lines: s.routes.map((ri) => state.routes[ri].s), stop: s.code });
      title = `Avisos · ${s.name}`;
    }
  } else if (filter) {
    list = avisosFor({ lines: [filter] });
    title = `Avisos · línea ${filter}`;
  }
  setPanel(`<h2>${esc(title)}</h2>
    ${filter ? `<p class="hint"><a href="#/avisos">Ver todos los avisos</a></p>` : ''}
    ${list.length ? `<div class="card">${list.map((a) => `
      <article class="aviso ${seen.has(a.id) ? '' : 'new'}">
        <div class="title">${esc(a.title)}</div>
        <div class="when">${a.start ? 'Desde el ' + fmtDate(a.start) : ''}${a.end ? ' · hasta el ' + fmtDate(a.end) : ''}</div>
        ${a.lines.length ? `<div class="chips">${a.lines.map(chipByName).join('')}</div>` : ''}
        <p>${esc(a.text)}${/[.!?)»"]$/.test(a.text) ? '' : '…'}</p>
        <a class="link-btn aviso-ext" href="${VITRASA_AVISOS}" target="_blank" rel="noopener">Ver el aviso completo en vitrasa.es ${icon('ext')}</a>
      </article>`).join('')}</div>`
      : `<div class="card"><div class="empty">No hay avisos activos${filter ? ' que afecten aquí' : ''}.</div></div>`}
    <p class="hint">Fuente: avisos de transporte del Concello de Vigo.</p>`);
  // Al verlos, se marcan como leídos (en la próxima visita ya no salen como nuevos).
  lsSet(AVISOS_SEEN_KEY, [...new Set([...seen, ...list.map((a) => a.id)])]);
  updateAvisosBadge();
}

/* ---------- Búsqueda ---------- */
/* Modos del buscador abiertos desde Inicio: 'horario' (paradas → su horario, líneas) y
   'place' (direcciones, para guardar un lugar). Se vuelve al normal al cambiar de pantalla. */
const SEARCH_PH = 'Buscar dirección, parada o línea';
function startSearch(mode) {
  state.searchMode = mode;
  const i = $('#searchInput');
  i.placeholder = mode === 'horario' ? '¿De qué parada o línea?' : 'Busca la dirección que quieres guardar';
  i.focus();
  if (mode === 'place') toast('Elige la dirección y pulsa la estrella ☆ para guardarla');
}
function endSearchMode() {
  const inHorarios = hashName(location.hash) === 'horarios'; // allí el buscador siempre busca horarios
  state.searchMode = inHorarios ? 'horario' : null;
  $('#searchInput').placeholder = inHorarios ? 'Busca una parada o línea' : SEARCH_PH;
}
/* La búsqueda es un paso de la navegación: al escribir se añade uno ('q') y Atrás (del móvil o ←)
   vacía el campo y los resultados sin cambiar de pantalla. Al tocar un resultado, go() sustituye
   ese paso por la pantalla elegida; al borrar el texto a mano, el paso se quita. */
const inSearchStep = () => nav.stack[nav.i]?.s === 'q';
function searchStepOn() { if (!inSearchStep()) navPush(nav.stack[nav.i].h, 'q'); }
function searchStepOff() { if (inSearchStep()) history.back(); }
function clearSearch() {
  const i = $('#searchInput');
  i.value = '';
  $('#searchResults').hidden = true;
  i.blur();
  endSearchMode();
}
function runSearch(q) {
  const box = $('#searchResults');
  q = q.trim();
  if (!q) { box.hidden = true; return; }
  const mode = state.searchMode;
  const nq = norm(q);
  const routes = activeLines()
    .filter(({ r }) => norm(r.s) === nq || norm(r.s).startsWith(nq) || norm(r.l).includes(nq))
    .slice(0, 8);
  const isNum = /^\d+$/.test(q);
  const words = nq.split(/\s+/);
  const stops = state.stops
    .filter((s) => (isNum ? String(s.code).startsWith(q) : words.every((w) => s.n.includes(w))))
    .sort((a, b) => (isNum ? String(a.code).length - String(b.code).length || a.code - b.code : a.name.localeCompare(b.name)))
    .slice(0, 40);
  // Direcciones del callejero (se descarga la primera vez que hace falta).
  const wantsAddr = /[a-z]{3,}/i.test(nq);
  // Lugares guardados cuyo nombre coincide ("casa", "trab"…)
  const myPlaces = getPlaces().filter((pl) => norm(pl.name).includes(nq)).map((pl) => ({ ...pl, label: pl.label }));
  const addrs = wantsAddr && mode !== 'horario' ? searchAddresses(q, mode === 'place' ? 8 : 5) : [];
  if (wantsAddr && !addrData) loadAddresses().then(() => { if ($('#searchInput').value.trim() === q) runSearch(q); }).catch(() => {});
  box.hidden = false;
  box.innerHTML = `
    ${myPlaces.length && !mode ? `<h3>Tus lugares</h3><div class="card list">${myPlaces.map((pl) => `<a class="row" href="${placeHash(pl)}">${placeIcon(pl.name)}<div class="grow"><div class="title">${esc(pl.name)}</div><div class="sub">${esc(pl.label)}</div></div></a>`).join('')}</div>` : ''}
    ${addrs.length ? `<h3>Direcciones</h3><div class="card list">${addrs.map((a) => { const sv = savedPlaceAt(a.lat, a.lon); return sv
      ? `<a class="row" href="${placeHash(a)}"><span class="addr-pin saved-star">★</span><div class="grow"><div class="title">${esc(a.label)}</div><div class="sub">Guardado como «${esc(sv.name)}»</div></div></a>`
      : `<a class="row" href="${placeHash(a)}"><span class="addr-pin">${icon('pin')}</span><div class="grow"><div class="title">${esc(a.label)}</div>${a.note ? `<div class="sub">${esc(a.note)}</div>` : ''}</div></a>`; }).join('')}</div>` : ''}
    ${mode === 'horario' ? '<p class="hint">Elige una parada para ver su horario, o una línea.</p>' : ''}
    ${routes.length && mode !== 'place' ? `<h3>Líneas</h3><div class="card list">${routes.map(({ r, i }) => `<a class="row" href="#/linea/${i}">${chip(i, true, false)}<div class="grow"><div class="title" style="white-space:normal">${esc(r.l)}</div></div></a>`).join('')}</div>` : ''}
    ${mode === 'place' ? (addrs.length ? '' : `<div class="card"><div class="empty">${addrData ? `Ninguna dirección coincide con «${esc(q)}»` : 'Buscando…'}</div></div>`) : `<h3>Paradas</h3>
    ${stops.length ? `<div class="card list">${stops.map((s) => mode === 'horario' ? stopRow(s).replace(`href="#/parada/${s.code}"`, `href="#/horario/parada/${s.code}"`) : stopRow(s)).join('')}</div>` : `<div class="card"><div class="empty">Ninguna parada coincide con «${esc(q)}»</div></div>`}`}`;
}

/* ---------- Navegación tipo app (botón Atrás) ----------
   El historial del navegador se usa como la pila de una app, no como un historial de páginas:
   - Pestañas de abajo: no acumulan pasos. Su pantalla va siempre justo encima de Inicio y
     sustituye a la de otra pestaña (volver a una pestaña la abre desde su principio).
   - Dentro de una sección, cada pantalla nueva se apila y Atrás sube un nivel.
   - Lo que se abre tocando el mapa (parada, punto) sustituye a la parada o punto abierto.
   - No se repiten pantallas: si la de destino ya está más abajo, se vuelve a ella.
   - En Inicio (la base), el primer Atrás avisa «Pulsa Atrás otra vez para salir».
   Cada entrada lleva {i} (su posición). nav.stack[i] = {h: hash, s: paso del panel}.
   Chrome se salta al ir atrás las entradas creadas sin que la persona toque la pantalla, así que
   solo se añaden entradas tras un toque (enlaces, mapa) o en la primera pulsación (armado). */
const HOME = '#/inicio';
const TAB_ROOTS = new Set(['inicio', 'mapa', 'ruta', 'cerca', 'lineas', 'avisos', 'favoritos']);
const NAV_KEY = 'vigobus.nav'; // sessionStorage: la pila, para sobrevivir a una recarga
const nav = { i: 0, stack: [{ h: HOME }], pending: null, routed: null };
const normHash = (h) => '#/' + String(h || '').replace(/^#?\/?/, '');
const hashName = (h) => h.slice(2).split(/[/?]/)[0] || 'inicio';
const isTabRoot = (h) => TAB_ROOTS.has(h.slice(2)) || h === '#/';
function navSave() { try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ i: nav.i, stack: nav.stack })); } catch { /* nada */ } }
// Posición más alta, por debajo de la actual, con esa pantalla (sin contar pasos del panel).
function navFind(h) {
  for (let j = nav.i - 1; j >= 0; j--) if (nav.stack[j].h === h && !nav.stack[j].s) return j;
  return -1;
}
// sheet: true = paso del panel ampliado o encogido; 'q' = paso de búsqueda (Atrás la vacía).
function navPush(h, sheet = false) {
  nav.i++;
  nav.stack.length = nav.i;
  nav.stack[nav.i] = sheet ? { h, s: sheet } : { h };
  history.pushState({ i: nav.i, sheet: sheet || undefined }, '', h);
  navSave();
}
function navReplace(h) {
  nav.stack[nav.i] = { h };
  history.replaceState({ i: nav.i }, '', h);
  navSave();
}
// Volver a la posición j (asíncrono: lo termina el popstate) y, si se pide, sustituirla.
function navBackTo(j, thenReplace) {
  if (j === nav.i) { if (thenReplace) { navReplace(thenReplace); route(); } return; }
  nav.pending = { replace: thenReplace || null };
  history.go(j - nav.i);
}
/* Ir a una pantalla. opts.replace: sustituye a la actual (redirecciones); opts.sibling: abierta
   desde el mapa, sustituye a la parada o punto abierto. */
function go(hash, opts = {}) {
  const h = normHash(hash);
  const cur = nav.stack[nav.i];
  if (h === cur.h && !cur.s) { if (nav.routed !== location.hash) route(); return; }
  const j = navFind(h);
  if (j >= 0) return navBackTo(j); // ya está más abajo: volver a ella
  if (h === HOME) return navBackTo(0, h); // sin Inicio debajo (entrada directa): sustituir la base
  if (cur.s) { // panel ampliado o encogido: su paso se sustituye
    if (opts.sibling && ['parada', 'lugar'].includes(hashName(cur.h))) return navBackTo(nav.i - 1, h); // y la parada de debajo también
    navReplace(h);
    return route();
  }
  if (opts.replace) { navReplace(h); return route(); }
  if (isTabRoot(h)) {
    // Pestaña: justo encima de Inicio (o de su paso de aviso).
    let base = 0;
    while (base + 1 <= nav.i && nav.stack[base + 1].h === HOME) base++;
    if (nav.stack[base].h !== HOME) base = -1;
    if (nav.i > base + 1) return navBackTo(base + 1, h);
    if (nav.i === base + 1) { navReplace(h); return route(); }
  } else if (opts.sibling && ['parada', 'lugar'].includes(hashName(cur.h))) {
    navReplace(h);
    return route();
  }
  navPush(h);
  route();
}
function navBack() {
  if (nav.i > 0) history.back();
  else go(HOME);
}
function onHistory() {
  const st = history.state;
  // ¿Se sale de un paso de búsqueda? Entonces Atrás solo vacía el buscador.
  const leftSearch = nav.stack[nav.i]?.s === 'q' && !(st && st.sheet === 'q');
  const leftEdit = nav.stack[nav.i]?.s === 'e' && !(st && st.sheet === 'e'); // Atrás desde un modo edición
  const leftMenu = nav.stack[nav.i]?.s === 'm' && !(st && st.sheet === 'm'); // Atrás con el menú de Inicio abierto
  if (st && Number.isInteger(st.i)) nav.i = st.i;
  else { // entrada sin estado: dirección escrita a mano o enlace externo
    nav.i++;
    nav.stack.length = nav.i;
    nav.stack[nav.i] = { h: normHash(location.hash) };
    history.replaceState({ i: nav.i }, '', location.hash || HOME);
  }
  const pending = nav.pending;
  nav.pending = null;
  if (pending) {
    if (pending.replace) navReplace(pending.replace);
  } else {
    if (sheetState() !== 'half' && !(st && st.sheet === true)) {
      document.body.classList.remove('sheet-full', 'sheet-peek'); // Atrás con el panel ampliado o encogido
    } else if (st && st.sheet === true && sheetState() === 'half') {
      history.back(); // paso de un panel de una pantalla anterior: se salta
      return;
    }
  }
  navSave();
  if (leftSearch) clearSearch();
  if (leftEdit) editLeft();
  if (leftMenu) closeHomeMenu(false);
  if (nav.routed !== location.hash) route();
  if (!pending && !leftSearch && !leftEdit && !leftMenu && nav.i === 0) {
    toast('Pulsa Atrás otra vez para salir');
  }
}
/* Armado: con la app en la base (Inicio o entrada directa), al primer toque se añade un paso para
   que el siguiente Atrás avise en vez de cerrar. Tras un toque, Chrome no se lo salta. */
function navArm() {
  if (nav.i !== 0) return;
  const h = nav.stack[0].h;
  if (h === HOME) {
    // En Inicio: solo si el toque no ha llevado a otra pantalla (se mira después del clic).
    setTimeout(() => { if (nav.i === 0 && nav.stack[0].h === HOME && hashName(location.hash) === 'inicio') navPush(HOME); }, 0);
  } else {
    // Entrada directa (acceso directo, enlace compartido): Inicio queda debajo.
    nav.stack[0] = { h: HOME };
    history.replaceState({ i: 0 }, '', HOME);
    navPush(h);
  }
}
function initNav() {
  // Enlaces internos: pasan por go() para decidir si apilar, sustituir o volver.
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href^="#/"]');
    if (!a || a.target) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  document.addEventListener('pointerup', navArm, true);
  document.addEventListener('keydown', navArm, true);
  window.addEventListener('popstate', onHistory);
  window.addEventListener('hashchange', () => { if (nav.routed !== location.hash) onHistory(); });
  // Recarga: recuperar la pila. Primera apertura: la entrada actual es la base.
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(NAV_KEY)); } catch { /* nada */ }
  const st = history.state;
  if (st && Number.isInteger(st.i) && saved && saved.stack?.[st.i]) {
    nav.stack = saved.stack;
    nav.i = st.i;
    nav.stack[nav.i] = { h: normHash(location.hash), s: nav.stack[nav.i].s };
  } else {
    if (!location.hash || location.hash === '#/' || location.hash === '#') history.replaceState({ i: 0 }, '', HOME);
    else history.replaceState({ i: 0 }, '', location.hash);
    nav.i = 0;
    nav.stack = [{ h: normHash(location.hash) }];
  }
  navSave();
}

/* ---------- Router ----------
   Si una pantalla falla (dato inesperado, error de programación), se avisa y se vuelve a Inicio, en vez
   de dejar la pantalla a medias; al arrancar, así tampoco se interrumpe el resto (bienvenida, sin conexión…). */
function route() {
  let view = null;
  const fail = (e) => {
    console.error(e);
    if (view !== null && state.view !== view) return; // ya se ha ido a otra pantalla: no molestar
    toast('No se pudo abrir esta pantalla');
    if (hashName(location.hash) !== 'inicio') go(HOME, { replace: true });
    else setPanel('<div class="card"><div class="empty">No se pudo mostrar Inicio. Prueba a recargar la app.</div></div>');
  };
  try {
    const res = routeView();
    view = state.view;
    if (res && typeof res.catch === 'function') res.catch(fail);
  } catch (e) { fail(e); }
}
function routeView() {
  nav.routed = location.hash;
  clearInterval(state.liveTimer);
  state.refreshView = null;
  stopLiveBuses(); // los buses del mapa solo viven en su vista
  $('#searchResults').hidden = true;
  $('#searchInput').value = '';
  endSearchMode();
  document.getElementById('pickBanner')?.remove();
  showAllStops();
  const h = location.hash.replace(/^#\/?/, '') || 'inicio';
  if (h.startsWith('compartida')) { // enlace de ruta compartida: lleva parámetros con "/"
    state.view = 'compartida';
    document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === 'ruta'));
    $('#backBtn').hidden = true;
    return viewCompartida(h.slice(h.indexOf('?') + 1));
  }
  const [name, arg] = h.split('/');
  state.view = h;
  const tab = { parada: null, linea: 'lineas', datos: 'inicio', ajustes: 'inicio', horarios: 'inicio', accesos: 'inicio', logros: 'inicio', favoritos: 'inicio' }[name] ?? name;
  document.body.classList.toggle('home', name === 'inicio' || name === 'favoritos'); // Inicio va sin barra inferior
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  $('#backBtn').hidden = !(name === 'parada' || name === 'linea' || name === 'lugar' || name === 'horario' || name === 'horarios' || name === 'accesos' || name === 'logros' || name === 'datos' || name === 'ajustes' || ((name === 'avisos' || name === 'ruta') && arg));
  if (name !== 'ruta' && state.plan) state.plan.pick = null;
  if (name !== 'inicio') state.fsDoneShow = false; // «¡Todo listo!» solo hasta salir de Inicio
  // Al salir por otro sitio de un modo edición, se queda lo editado.
  if (state.editSnap && name !== EDIT_KINDS[state.editSnap.kind].view) { state.editSnap = null; state.favEdit = state.placeEdit = false; }
  switch (name) {
    case 'horario': { const [, kind, a, b] = h.split('/'); return viewHorario(kind, a, b); }
    case 'casa': { // acceso directo del icono: ruta hasta el lugar «Casa»
      const casa = getPlaces().find((pl) => norm(pl.name) === 'casa');
      if (!casa) {
        toast('Aún no tienes «Casa»: busca tu dirección y pulsa la estrella para guardarla');
        return go('#/ruta', { replace: true });
      }
      Object.assign(state.plan, { from: { type: 'loc', label: 'Tu ubicación' }, to: placePoint(casa), mode: 'now', result: null });
      return go('#/ruta', { replace: true });
    }
    case 'datos': return viewDatos();
    case 'ajustes': return viewAjustes();
    case 'lugar': return viewLugar(arg, decodeURIComponent(h.split('/').slice(2).join('/')));
    case 'ruta':
      if (arg === 'elegir') return viewRutaElegir();
      if (arg === 'a-pie') return viewRutaAPie();
      if (arg !== undefined) return viewRutaDetalle(+arg);
      return viewRuta();
    case 'cerca': return viewCerca();
    case 'lineas': return viewLineas();
    case 'linea': return viewLinea(+arg, +h.split('/')[2] || 0, +h.split('/')[3] || null);
    case 'horarios': return viewHorarios();
    case 'accesos': return viewAccesos();
    case 'logros': return juegoPruebas() ? viewLogros() : go(HOME, { replace: true }); // solo en modo pruebas
    case 'parada': return viewParada(+arg);
    case 'favoritos': return go(HOME, { replace: true }); // dirección antigua
    case 'avisos': return viewAvisos(arg && decodeURIComponent(arg));
    case 'mapa': return viewMapa();
    default: state.view = 'inicio'; return viewInicio();
  }
}

/* ---------- Panel deslizable ----------
   En las vistas con mapa y panel, el asa del panel se arrastra hacia arriba para verlo a
   pantalla completa y hacia abajo para volver a media pantalla (un toque también cambia). */
/* Tres tamaños del panel en las vistas con mapa: 'half' (media pantalla, al abrir), 'full'
   (pantalla completa) y 'peek' (encogido: casi todo mapa y una franja con el título).
   Al salir de 'half' se apunta un paso en el historial (misma URL): Atrás vuelve a media pantalla. */
const sheetState = () => (document.body.classList.contains('sheet-full') ? 'full' : document.body.classList.contains('sheet-peek') ? 'peek' : 'half');
function setSheet(to) {
  const from = sheetState();
  if (from === to) return;
  document.body.classList.toggle('sheet-full', to === 'full');
  document.body.classList.toggle('sheet-peek', to === 'peek');
  if (to === 'peek') $('#panel').scrollTop = 0;
  if (from === 'half') navPush(location.hash, true);
  else if (to === 'half' && history.state && history.state.sheet === true) history.back(); // quita ese paso
}
const setSheetFull = (on) => setSheet(on ? 'full' : 'half'); // compatibilidad

function initSheet() {
  const panel = $('#panel');
  let startY = null, startTop = 0, dy = 0, swallowClick = false;
  panel.addEventListener('pointerdown', (e) => {
    if (!document.body.classList.contains('map-split')) return;
    // Se arrastra desde el asa; encogido, desde cualquier punto de la franja.
    if (!e.target.closest('.sheet-handle') && sheetState() !== 'peek') return;
    startY = e.clientY; dy = 0;
    startTop = panel.offsetTop;
    panel.style.transition = 'none';
    panel.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    dy = e.clientY - startY;
    const h = $('#main').clientHeight;
    panel.style.top = `${Math.max(0, Math.min(h - 70, startTop + dy))}px`;
  });
  const end = (e) => {
    if (startY == null) return;
    startY = null;
    panel.style.top = '';
    panel.style.transition = '';
    const st = sheetState();
    if (Math.abs(dy) < 6) { // toque
      if (st === 'peek') { swallowClick = true; setSheet('half'); }
      else if (e?.target?.closest?.('.sheet-handle')) setSheet(st === 'full' ? 'half' : 'full');
      return;
    }
    if (dy < -40) setSheet(st === 'peek' ? 'half' : 'full');
    else if (dy > 40) setSheet(st === 'full' ? 'half' : 'peek');
  };
  panel.addEventListener('pointerup', end);
  panel.addEventListener('pointercancel', end);
  // Encogido, un toque en un enlace de la franja no debe navegar: solo despliega.
  panel.addEventListener('click', (e) => {
    if (swallowClick || sheetState() === 'peek') { e.preventDefault(); e.stopPropagation(); swallowClick = false; }
  }, true);
}

/* ---------- Arranque ---------- */
async function main() {
  try {
    // Esperar también a que estén todos los archivos de la app: si los datos llegan antes (desde la
    // memoria del móvil), route() llamaría a funciones de planner.js o livebus.js aún sin cargar.
    const domReady = new Promise((r) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
    await Promise.all([loadBase(), domReady]);
  } catch (e) {
    document.body.innerHTML = `<p style="padding:24px">No se pudieron cargar los datos. Comprueba tu conexión y recarga.</p>`;
    return;
  }
  initMap();
  applyPalette(lsGet(PALETTE_KEY, 'vitrasa'));
  initSheet();
  $('#locateBtn').onclick = locateBtn;
  $('#backBtn').onclick = navBack;
  const input = $('#searchInput');
  let deb;
  input.addEventListener('input', () => {
    if (input.value.trim()) searchStepOn(); else searchStepOff();
    clearTimeout(deb); deb = setTimeout(() => runSearch(input.value), 120);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; runSearch(''); input.blur(); searchStepOff(); } });
  input.addEventListener('blur', () => { if (!input.value.trim()) endSearchMode(); });
  $('#searchResults').addEventListener('click', (e) => { if (e.target.closest('a')) { input.value = ''; input.blur(); } });
  initNav(); // pila de navegación (Atrás como en una app); sin '#', la base es Inicio
  const firstRun = welcomeFirstRun();
  route();
  // La primera vez no se pide la ubicación al abrir: se explica antes en «Primeros pasos».
  if (firstRun) showWelcome();
  else {
    // Si en «Primeros pasos» dijo «Ahora no» y aún no hay permiso, no se le vuelve a preguntar al abrir.
    const askedNo = (lsGet(WELCOME_KEY, {}).skip || []).includes('loc');
    (askedNo ? locPermission() : Promise.resolve('granted')).then((st) => {
      if (!askedNo || st === 'granted') locate({ center: location.hash === '#/mapa', quiet: true });
    });
  }
  setTimeout(() => loadSchedule().catch(() => {}), 1500);
  loadAvisos();
  // Al volver a la app (p. ej. tras horas en segundo plano), refrescar los avisos.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (state.refreshView) state.refreshView(); // parada o favoritas: todo al día
    else loadAvisos(true);
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') setupUpdates();
}

/* ---------- Versiones nuevas ----------
   El service worker nuevo se activa solo (skipWaiting + clients.claim). Cuando pasa a
   controlar esta página, la página sigue siendo la versión anterior: avisamos para recargar.
   Se busca versión nueva al volver a la app y cada 30 min con la app a la vista. */
// Versión de esta página. Al publicar, GitHub Actions pone la misma que en sw.js.
const APP_VERSION = 'vigobus-dev';
// Fecha y hora (de Vigo) de la publicación, 'AAAA-MM-DDTHH:MM'; la pone GitHub Actions. Se ve en Ajustes → Ayuda.
const APP_BUILD = '';
function appVersionText() {
  const m = APP_BUILD.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return 'Versión de desarrollo';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return `Versión del ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}, ${m[4]}:${m[5]}`;
}

/* Pregunta al service worker que controla la página qué versión trae. */
function swVersion() {
  const ctrl = navigator.serviceWorker.controller;
  if (!ctrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 2000);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
    ctrl.postMessage('version', [ch.port2]);
  });
}

function setupUpdates() {
  const hadController = !!navigator.serviceWorker.controller; // en la primera instalación no hay aviso
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(() => { if (!document.hidden) check(); }, 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!hadController) return;
    // Al abrir la app ya se carga la versión nueva desde la red; solo avisamos si el
    // service worker nuevo trae una versión distinta de la que se está viendo.
    const v = await swVersion();
    if (v && v !== APP_VERSION) showUpdateBar();
  });
}
function showUpdateBar() {
  if (document.getElementById('updateBar')) return;
  const bar = document.createElement('div');
  bar.id = 'updateBar';
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>Hay una versión nueva de Vigo Bus</span>
    <button class="ub-reload">Recargar</button>
    <button class="ub-close" aria-label="Ahora no">✕</button>`;
  bar.querySelector('.ub-reload').onclick = () => location.reload();
  bar.querySelector('.ub-close').onclick = () => bar.remove();
  document.body.appendChild(bar);
}
main();
