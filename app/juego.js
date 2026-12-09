/* Vigo Bus — Gamificación (en construcción).
   Ideas, decisiones y estado en docs/10-ideas-gamificacion.md.

   Mientras se construye, todo esto solo se ve con el modo de pruebas oculto encendido (7 toques en la versión,
   al final de Ajustes). Apagado, la app se ve como si no existiera: ni el acceso «Logros» ni su pantalla. */

/* ---------- Modo de pruebas oculto ----------
   Clave aparte de las del juego (`vigobus.juego.*`), para que borrar el progreso no lo apague. Es de cada
   móvil: no va en la copia de seguridad. */
const JUEGO_PRUEBAS_KEY = 'vigobus.pruebasJuego';
function juegoPruebas() { return lsGet(JUEGO_PRUEBAS_KEY, false) === true; }
function setJuegoPruebas(on) {
  try { if (on) localStorage.setItem(JUEGO_PRUEBAS_KEY, 'true'); else localStorage.removeItem(JUEGO_PRUEBAS_KEY); } catch { /* nada */ }
}

/* 7 toques seguidos en la versión (Ajustes → Ayuda), con menos de 1,5 s entre uno y otro, lo encienden o apagan,
   como las opciones de desarrollador de Android. Desde el 4.º, un aviso cuenta los que faltan. No se repinta
   Ajustes (la pantalla no se mueve): solo se muestra u oculta la etiqueta «Modo pruebas». */
function bindJuegoPruebas(el) {
  let n = 0, last = 0;
  el.onclick = () => {
    const now = Date.now();
    n = now - last < 1500 ? n + 1 : 1;
    last = now;
    const on = juegoPruebas();
    if (n >= 7) {
      n = 0;
      setJuegoPruebas(!on);
      $('#setPruebas').hidden = on;
      toast(`Gamificación de pruebas: ${on ? 'desactivada' : 'activada'}`);
    } else if (n >= 4) {
      const f = 7 - n;
      toast(`🧪 ${f === 1 ? 'Falta 1 toque' : `Faltan ${f} toques`}`);
    }
  };
}

/* ---------- Acceso y sección «Logros» (D5 en doc 10) ----------
   Acceso propio en Inicio (al final de los accesos; se puede ocultar como los demás) y en Todos los accesos.
   Pieza de puzle en magenta (#b53bbd), distinto de Horarios (#7a3fe0) y de Líneas (#c2255c). */
const JUEGO_ACT = { id: 'logros', href: '#/logros', c: '#b53bbd', ic: 'puzzle', label: 'Logros' };

/* ---------- Descubrir paradas (A4 en doc 10) ----------
   En la pantalla de una parada sin descubrir sale un 4.º botón, «Descubrir». Al pulsarlo se lee la ubicación
   durante 10 s (watchPosition, solo mientras dura) y cuenta la mejor lectura: la parada se descubre si alguna
   lectura con precisión de 25 m o mejor la sitúa a 15 m o menos. Si una lectura precisa da más de 60 m, se para
   antes (estás lejos o te has ido). Cancelar: tocar el botón otra vez, salir de la parada o dejar la app.
   Ya descubierta: sin botón, y una frase fina bajo los botones («Descubierta el 8 de diciembre»), sin enlaces.
   Los resultados y errores van en el aviso flotante; con el modo de pruebas, con distancia y precisión (🧪).
   Se guarda solo el código de la parada y el día (sin hora ni posición): `vigobus.juego.paradas`,
   [[código, 'AAAA-MM-DD'], …] en el orden en que se descubrieron. */
const JUEGO_PARADAS_KEY = 'vigobus.juego.paradas';
const DESC_RADIO = 15;      // m: distancia máxima a la parada
const DESC_PRECISION = 25;  // m: precisión mínima de una lectura para tenerla en cuenta
const DESC_LEJOS = 60;      // m: con una lectura precisa más lejos que esto, se para antes
const DESC_SEG = 10;        // s de espera
const JUEGO_C = '#b53bbd';

function juegoParadas() {
  const v = lsGet(JUEGO_PARADAS_KEY, []);
  return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && state.stopByCode.has(+x[0]) && /^\d{4}-\d\d-\d\d$/.test(x[1])) : [];
}
const juegoDescubierta = (code) => juegoParadas().find((x) => +x[0] === code)?.[1] || null;
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function fechaJuego(iso) {
  if (iso === hoyISO()) return 'hoy';
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(y, m - 1, d);
  return f.toLocaleDateString('es-ES', y === new Date().getFullYear() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
}
const fmtNum = (n) => n.toLocaleString('es-ES');

// Lo que se añade a la pantalla de la parada (app.js, viewParada): el botón o la frase, nunca los dos.
function juegoDiscBtn(code) {
  if (!juegoPruebas() || juegoDescubierta(code)) return '';
  return `<button class="disc-btn" id="discBtn">${icon('puzzle')}<span>Descubrir</span></button>`;
}
function juegoDiscLine(code) {
  const f = juegoPruebas() && juegoDescubierta(code);
  if (!f) return '';
  const t = fechaJuego(f);
  return `<p class="disc-line">${icon('puzzle')}<span>Descubierta ${t === 'hoy' ? 'hoy' : `el ${t}`}</span></p>`;
}
function bindJuegoParada(p, s) {
  bindSubo($('#live', p), s);
  const b = $('#discBtn', p);
  if (!b) return;
  let run = null;
  b.onclick = () => { if (run) run.cancel('Cancelado'); else run = descubrirParada(s, b, () => { run = null; }); };
}

function descubrirParada(s, btn, done) {
  if (!navigator.geolocation) { toast('Este navegador no permite usar la ubicación'); done(); return null; }
  const sinUbic = () => toast('Para descubrir paradas hace falta tu ubicación (solo al pulsar; no se guarda)', { label: 'Ajustes', run: () => go('#/ajustes') });
  if (locOff()) { sinUbic(); done(); return null; }
  const view = state.view, orig = btn.innerHTML, lecturas = [];
  const C = 2 * Math.PI * 9;
  btn.classList.add('on');
  btn.setAttribute('aria-label', 'Comprobando dónde estás. Toca para cancelar');
  btn.innerHTML = `<span class="disc-ring"><svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9"/><circle cx="11" cy="11" r="9" style="stroke-dasharray:${C};animation-duration:${DESC_SEG}s"/></svg><b>${DESC_SEG}</b></span><span>Cancelar</span>`;
  toast('Quédate junto a la parada…');
  let left = DESC_SEG, acabado = false;
  const tick = setInterval(() => {
    if (state.view !== view) return cancel(null); // se ha salido de la parada
    left -= 1;
    const n = btn.querySelector('.disc-ring b');
    if (n) n.textContent = Math.max(left, 0);
    if (left <= 0) evaluar();
  }, 1000);
  const watch = navigator.geolocation.watchPosition((pos) => {
    if (acabado) return;
    juegoPos(pos);
    const r = { d: distM([pos.coords.latitude, pos.coords.longitude], [s.lat, s.lon]), acc: pos.coords.accuracy || 999 };
    lecturas.push(r);
    if (r.acc <= DESC_PRECISION && r.d > DESC_LEJOS) lejos(r);
  }, (err) => {
    if (acabado) return;
    if (err.code === 1) { terminar(); sinUbic(); }
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: (DESC_SEG + 5) * 1000 });
  const onHide = () => { if (document.hidden) cancel('Cancelado: la app pasó a segundo plano'); };
  document.addEventListener('visibilitychange', onHide);

  const dbg = (r) => (juegoPruebas() && r ? ` · 🧪 ${Math.round(r.d)} m, ±${Math.round(r.acc)} m` : '');
  function terminar(restaurar = true) {
    acabado = true;
    clearInterval(tick);
    navigator.geolocation.clearWatch(watch);
    document.removeEventListener('visibilitychange', onHide);
    if (restaurar && btn.isConnected) { btn.classList.remove('on'); btn.removeAttribute('aria-label'); btn.innerHTML = orig; }
    done();
  }
  function cancel(msg) { if (acabado) return; terminar(); if (msg) toast(msg); }
  function lejos(r) {
    terminar();
    toast(`Estás a ${fmtDist(r.d)} de esta parada. Acércate a la marquesina${dbg(r)}`, { label: 'Reintentar', run: () => btn.isConnected && btn.click() });
  }
  function evaluar() {
    const buenas = lecturas.filter((r) => r.acc <= DESC_PRECISION);
    const mejor = (list, k) => list.reduce((a, b) => (b[k] < a[k] ? b : a));
    if (buenas.some((r) => r.d <= DESC_RADIO)) {
      const r = mejor(buenas.filter((x) => x.d <= DESC_RADIO), 'd');
      terminar(false);
      const list = juegoParadas();
      if (!list.some((x) => +x[0] === s.code)) list.push([s.code, hoyISO()]);
      lsSet(JUEGO_PARADAS_KEY, list);
      if (btn.isConnected) {
        btn.closest('.plan-btns').insertAdjacentHTML('afterend', juegoDiscLine(s.code));
        btn.remove();
      }
      toast(`¡Parada descubierta! Llevas ${fmtNum(list.length)} de ${fmtNum(state.stops.length)}${dbg(r)}`);
    } else if (buenas.length) lejos(mejor(buenas, 'd'));
    else if (lecturas.length) {
      const r = mejor(lecturas, 'acc');
      terminar();
      toast(`El GPS no es lo bastante preciso ahora (±${Math.round(r.acc)} m). Prueba en unos segundos${dbg(r)}`, { label: 'Reintentar', run: () => btn.isConnected && btn.click() });
    } else {
      terminar();
      toast('No se pudo obtener tu ubicación. Prueba en unos segundos', { label: 'Reintentar', run: () => btn.isConnected && btn.click() });
    }
  }
  return { cancel };
}

/* ---------- Viaje comprobado: «Subo» (A3 en doc 10) ----------
   En la fila de un bus que llega en 2 min o menos sale «Subo» (debajo de los minutos), si en esa parada no se
   ha usado en la última hora. Al tocarlo, lectura rápida de la ubicación (la del mapa si es de hace menos de
   30 s; si no, hasta 5 s): a 15 m o menos, con precisión de 25 m o mejor, el viaje queda **en marcha**. «Subo»
   no descubre la parada. Lejos o GPS impreciso: no gasta el intento de la hora.
   - Un «Subo» por parada cada hora; «Cancelar» (en la misma fila) durante 2 min devuelve el intento.
   - Un viaje en marcha a la vez: un «Subo» en otra parada confirma el anterior si cumple lo de abajo
     (transbordo); si no, lo descarta.
   - Se confirma, en las 2 h siguientes, con cualquier posición que lea la app (mapa a la vista, Descubrir,
     «Subo» o una lectura cada 30 s con la app abierta y el permiso ya dado): a más de 400 m de la parada, a
     menos de 80 m del recorrido de la línea (cualquier sentido, trazado o paradas) y más rápido que andando: a más de
     7 km/h de media en línea recta desde «Subo», o a más de 12 km/h entre dos lecturas separadas entre 20 s y
     3 min (la media desde «Subo» cuenta la espera, las paradas y los atascos, y en viajes cortos por el centro
     no llega a 7 km/h). Pasadas 2 h sin confirmar, se borra.
   Se guarda: el viaje en marcha (línea, destino, parada y hora; se borra al confirmar o caducar), la hora del
   último «Subo» de cada parada (1 h) y, confirmadas, las líneas con el primer día y cuántos viajes. Sin
   posiciones: las lecturas de los últimos 3 min, para la velocidad entre lecturas, solo están en memoria. */
const JUEGO_LINEAS_KEY = 'vigobus.juego.lineas'; // [[línea, 'AAAA-MM-DD' (primer viaje), nº de viajes], …]
const JUEGO_VIAJE_KEY = 'vigobus.juego.viaje';   // {l, h, s, t}: línea, destino, parada, hora (ms)
const JUEGO_SUBOS_KEY = 'vigobus.juego.subos';   // {parada: hora (ms) del último «Subo»}
const SUBO_MIN = 2;                 // min: el bus llega en esto o menos
const SUBO_HORA = 3600000;          // ms entre dos «Subo» en la misma parada
const SUBO_CANCELAR = 120000;       // ms para cancelar
const VIAJE_MAX = 2 * 3600000;      // ms para confirmar
const VIAJE_LEJOS = 400;            // m desde la parada
const VIAJE_RECORRIDO = 80;         // m al recorrido
const VIAJE_KMH = 7;                // km/h de media en línea recta desde «Subo» (más que andando)
const VIAJE_KMH_TRAMO = 12;         // km/h entre dos lecturas (más que andando, con margen para el GPS)
const TRAMO_MIN = 20000, TRAMO_MAX = 180000; // ms entre las dos lecturas

const juegoLineas = () => { const v = lsGet(JUEGO_LINEAS_KEY, []); return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && typeof x[0] === 'string') : []; };
function juegoSubos() {
  const v = lsGet(JUEGO_SUBOS_KEY, {});
  const now = Date.now();
  return Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, t]) => now - t < SUBO_HORA));
}
function juegoViaje() {
  const v = lsGet(JUEGO_VIAJE_KEY, null);
  if (!v || typeof v.l !== 'string' || !state.stopByCode.has(+v.s)) return null;
  if (Date.now() - v.t > VIAJE_MAX) { try { localStorage.removeItem(JUEGO_VIAJE_KEY); } catch { /* nada */ } return null; }
  return v;
}
const setJuegoViaje = (v) => { if (v) lsSet(JUEGO_VIAJE_KEY, v); else try { localStorage.removeItem(JUEGO_VIAJE_KEY); } catch { /* nada */ } };

// Botón de cada fila de llegadas (app.js, viewParada → refreshLive): «Subo», «Cancelar» o nada.
function juegoSuboFilas(code, est) {
  if (!juegoPruebas()) return [];
  const v = juegoViaje(), usada = juegoSubos()[code], now = Date.now(), visto = new Set();
  const btn = (k, txt, e) => `<span class="subo${k === 'cx' ? ' cx' : ''}" role="button" tabindex="0" data-subo="${k}" data-l="${esc(String(e.linea).trim())}" data-h="${esc(e.ruta || '')}" aria-label="${k === 'cx' ? `Cancelar el viaje en la ${esc(String(e.linea).trim())}` : `Subo a la ${esc(String(e.linea).trim())}`}">${txt}</span>`;
  return est.map((e) => {
    const l = String(e.linea ?? '').trim();
    if (!l || offSchedule(l) || visto.has(l)) return '';
    if (v && +v.s === code && v.l === l && now - v.t < SUBO_CANCELAR) { visto.add(l); return btn('cx', 'Cancelar', e); }
    if (usada || e.minutos > SUBO_MIN) return '';
    visto.add(l);
    return btn('subo', 'Subo', e);
  });
}
function bindSubo(box, s) {
  if (!box) return;
  let ocupado = false;
  const act = (el) => {
    if (ocupado) return;
    if (el.dataset.subo === 'cx') return cancelarViaje(s, el);
    ocupado = true;
    el.textContent = '…';
    suboViaje(s, el.dataset.l, el.dataset.h, el).finally(() => { ocupado = false; });
  };
  box.addEventListener('click', (ev) => {
    const el = ev.target.closest('.subo');
    if (!el) return;
    ev.preventDefault(); ev.stopPropagation(); // la fila es un enlace a la línea: el botón no lo abre
    act(el);
  });
  box.addEventListener('keydown', (ev) => {
    const el = ev.target.closest?.('.subo');
    if (el && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ev.stopPropagation(); act(el); }
  });
}

// Hora en que se midió la posición (no la de ahora): el navegador puede dar una guardada de hace unos segundos,
// y con la hora de ahora la velocidad entre lecturas salía más baja de la real.
const horaLectura = (p) => { const n = Date.now(), t = +p.timestamp; return t > 0 && t <= n ? t : n; };
let juegoUltPos = null; // última posición leída por la app (solo en memoria): {lat, lon, acc, t}
let juegoHist = [];     // lecturas precisas de los últimos 3 min (solo en memoria), para la velocidad entre lecturas
// Lectura rápida: la última si es reciente y precisa; si no, hasta 5 s, parando en la primera precisa.
function lecturaRapida() {
  return new Promise((resolve) => {
    if (juegoUltPos && Date.now() - juegoUltPos.t < 30000 && juegoUltPos.acc <= DESC_PRECISION) return resolve({ pos: juegoUltPos });
    if (!navigator.geolocation) return resolve({ err: 'nogeo' });
    let best = null, fin = false;
    const end = (r) => { if (fin) return; fin = true; navigator.geolocation.clearWatch(w); clearTimeout(to); resolve(r); };
    const w = navigator.geolocation.watchPosition((p) => {
      juegoPos(p);
      const r = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy || 999, t: horaLectura(p) };
      if (!best || r.acc < best.acc) best = r;
      if (r.acc <= DESC_PRECISION) end({ pos: r });
    }, (err) => end({ err: err.code === 1 ? 'denied' : 'error', pos: best }), { enableHighAccuracy: true, maximumAge: 0, timeout: 6000 });
    const to = setTimeout(() => end({ pos: best, err: best ? null : 'error' }), 5000);
  });
}

async function suboViaje(s, l, h, el) {
  const restaurar = () => { if (el.isConnected) el.textContent = 'Subo'; };
  if (locOff()) { restaurar(); return toast('Para «Subo» hace falta tu ubicación (no se guarda)', { label: 'Ajustes', run: () => go('#/ajustes') }); }
  const previo = juegoViaje(); // la lectura puede confirmarlo (transbordo): para decirlo en el aviso
  const { pos, err } = await lecturaRapida();
  if (err === 'denied') { restaurar(); return toast('Para «Subo» hace falta tu ubicación (no se guarda)', { label: 'Ajustes', run: () => go('#/ajustes') }); }
  if (!pos) { restaurar(); return toast('No se pudo obtener tu ubicación. Prueba otra vez'); }
  const d = distM([pos.lat, pos.lon], [s.lat, s.lon]);
  const dbg = juegoPruebas() ? ` · 🧪 ${Math.round(d)} m, ±${Math.round(pos.acc)} m` : '';
  if (pos.acc > DESC_PRECISION) { restaurar(); return toast(`El GPS no es lo bastante preciso ahora (±${Math.round(pos.acc)} m). Prueba otra vez${dbg}`); }
  if (d > DESC_RADIO) { restaurar(); return toast(`Estás a ${fmtDist(d)} de esta parada. Acércate a la marquesina${dbg}`); }
  // Un viaje en marcha a la vez: el anterior se confirma (transbordo) o se descarta.
  const v = juegoViaje();
  if (v && !(+v.s === s.code && v.l === l)) comprobarViaje(v, pos);
  const antes = previo && !juegoViaje() && juegoLineas().some((x) => x[0] === previo.l) ? `Viaje en la ${previo.l} confirmado. ` : '';
  setJuegoViaje({ l, h, s: s.code, t: Date.now() });
  const subos = juegoSubos(); subos[s.code] = Date.now(); lsSet(JUEGO_SUBOS_KEY, subos);
  if (el.isConnected) { el.textContent = 'Cancelar'; el.classList.add('cx'); el.dataset.subo = 'cx'; el.setAttribute('aria-label', `Cancelar el viaje en la ${l}`); }
  toast(`${antes}Viaje en la ${l} en marcha. Se confirmará cuando te alejes con el bus${dbg}`);
}
function cancelarViaje(s, el) {
  const v = juegoViaje();
  if (v && +v.s === s.code && Date.now() - v.t < SUBO_CANCELAR) {
    setJuegoViaje(null);
    const subos = juegoSubos(); delete subos[s.code]; lsSet(JUEGO_SUBOS_KEY, subos);
    toast(`Viaje en la ${v.l} cancelado`);
  }
  if (el.isConnected) el.remove();
}

// Distancia (m) de un punto a una polilínea [[lat, lon], …], en plano local (suficiente a escala de ciudad).
function distPolilinea(p, pts) {
  const kx = 111320 * Math.cos(p[0] * Math.PI / 180), ky = 110540;
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = (pts[i][1] - p[1]) * kx, ay = (pts[i][0] - p[0]) * ky;
    const bx = (pts[i + 1][1] - p[1]) * kx, by = (pts[i + 1][0] - p[0]) * ky;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return pts.length === 1 ? distM(p, pts[0]) : best;
}
// Recorrido completo de la línea (lista de polilíneas), sin recortar ni elegir sentido: los trazados de todos sus
// sentidos y, en cada sentido, la línea que une sus paradas en orden. Recortar «por delante» de la parada fallaba
// en las líneas que empiezan y acaban en el mismo sitio (el punto más cercano podía ser el final del trazado), y
// algunos trazados publicados no pasan por las paradas de su línea; la cadena de paradas lo cubre. Ir a pie ya lo
// descartan la distancia y la velocidad. Se calcula una vez por línea.
const juegoRecorridos = new Map();
function recorridoLinea(l) {
  if (juegoRecorridos.has(l)) return juegoRecorridos.get(l);
  const ri = lineByName(l);
  const out = [];
  if (ri >= 0) for (const d of state.routes[ri].d) {
    if (d.p) out.push(decodePolyline(d.p));
    out.push(d.st.map((c) => state.stopByCode.get(c)).filter(Boolean).map((x) => [x.lat, x.lon]));
  }
  const res = out.filter((P) => P.length);
  juegoRecorridos.set(l, res);
  return res;
}
// ¿Esta posición confirma el viaje? Si sí, lo guarda en las líneas y lo quita de «en marcha».
function comprobarViaje(v, pos) {
  const st = state.stopByCode.get(+v.s);
  const dt = (Date.now() - v.t) / 3600000;
  if (!st || dt <= 0) return false;
  const d = distM([pos.lat, pos.lon], [st.lat, st.lon]);
  const kmh = d / 1000 / dt;
  const tramo = velTramo(pos, v.t);
  if (d <= VIAJE_LEJOS || (kmh <= VIAJE_KMH && tramo <= VIAJE_KMH_TRAMO)) return false;
  const dr = Math.min(Infinity, ...recorridoLinea(v.l).map((P) => distPolilinea([pos.lat, pos.lon], P)));
  if (dr > VIAJE_RECORRIDO) return false;
  const list = juegoLineas();
  const x = list.find((y) => y[0] === v.l);
  if (x) x[2] = (+x[2] || 1) + 1; else list.push([v.l, hoyISO(), 1]);
  lsSet(JUEGO_LINEAS_KEY, list);
  setJuegoViaje(null);
  const dbg = juegoPruebas() ? ` · 🧪 ${fmtDist(d)} · ${Math.round(kmh)} km/h de media · ${Math.round(tramo)} km/h entre lecturas · a ${Math.round(dr)} m del recorrido` : '';
  toast(x ? `¡Viaje confirmado en la ${v.l}!${dbg}` : `¡Viaje confirmado en la ${v.l}! Llevas ${list.length} de ${activeLines().length} líneas${dbg}`);
  if (state.view === 'logros') viewLogros();
  return true;
}
// Velocidad más alta (km/h) entre esta posición y una lectura anterior del viaje de hace entre 20 s y 3 min.
function velTramo(pos, desde) {
  let best = 0;
  for (const e of juegoHist) {
    const dt = pos.t - e.t;
    if (e.t < desde || dt < TRAMO_MIN || dt > TRAMO_MAX) continue;
    best = Math.max(best, distM([e.lat, e.lon], [pos.lat, pos.lon]) / 1000 / (dt / 3600000));
  }
  return best;
}
// Cada posición que lee la app (mapa, Descubrir, «Subo» o la lectura periódica) puede confirmar el viaje.
function juegoPos(p) {
  juegoUltPos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy || 999, t: horaLectura(p) };
  if (!juegoPruebas() || juegoUltPos.acc > 50) return;
  juegoHist = juegoHist.filter((e) => juegoUltPos.t - e.t <= TRAMO_MAX);
  juegoHist.push(juegoUltPos);
  const v = juegoViaje();
  if (v) comprobarViaje(v, juegoUltPos);
}
// Con un viaje en marcha y la app abierta: una lectura cada 30 s si nadie más ha leído en los últimos 15 s. Solo
// con el permiso ya dado (nunca pregunta por sorpresa) y con «Usar mi ubicación» encendido. Al volver a la app,
// una lectura enseguida y otra a los 22 s: con dos lecturas ya hay velocidad entre lecturas, así que basta con
// abrir la app un momento en el bus (en segundo plano la web no puede leer la ubicación).
let juegoLeyendo = false;
async function juegoRevisar() {
  if (document.hidden || !juegoPruebas() || locOff() || !navigator.geolocation || !juegoViaje()) return;
  if (juegoUltPos && Date.now() - juegoUltPos.t < 15000) return;
  if (juegoLeyendo) return;
  juegoLeyendo = true; // sin dos lecturas a la vez (p. ej. al abrir la app y al volver a ella)
  const fin = () => { juegoLeyendo = false; };
  if ((await locPermission()) !== 'granted') return fin();
  navigator.geolocation.getCurrentPosition((p) => { fin(); juegoPos(p); }, fin, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
}
setInterval(juegoRevisar, 30000);
let juegoVuelta = null;
document.addEventListener('visibilitychange', () => {
  clearTimeout(juegoVuelta);
  if (document.hidden) return;
  juegoRevisar();
  juegoVuelta = setTimeout(juegoRevisar, 22000);
});
window.addEventListener('load', () => setTimeout(juegoRevisar, 3000));

/* ---------- Pantalla Logros (#/logros) ----------
   De momento: paradas descubiertas (cuántas de cuántas, con barra) y las 10 últimas, cada una lleva a su parada. */
function viewLogros() {
  setLayout('panel');
  const list = juegoParadas();
  const total = state.stops.length;
  const ult = list.map((x, i) => [x, i]).sort((a, b) => (b[0][1] > a[0][1] ? 1 : b[0][1] < a[0][1] ? -1 : b[1] - a[1])).slice(0, 10).map(([x]) => x);
  const pct = total ? (list.length / total) * 100 : 0;
  const lineas = juegoLineas(), hechas = new Set(lineas.map((x) => x[0])), act = activeLines(), v = juegoViaje();
  const nl = act.filter(({ r }) => hechas.has(r.s)).length;
  setPanel(`<h2>Logros</h2>
    <p class="hint">🧪 Modo pruebas: esta sección solo se ve con el modo de pruebas encendido.</p>
    ${v ? `<p class="disc-line">${icon('puzzle')}<span>Viaje en la ${esc(v.l)} en marcha · se confirma al alejarte con el bus</span></p>` : ''}
    <h3>Líneas en las que has viajado</h3>
    <div class="card lg-card"><div class="lg-big"><b>${nl}</b><span>de ${act.length} líneas</span></div>
      <div class="lg-bar" role="progressbar" aria-label="Líneas en las que has viajado" aria-valuemin="0" aria-valuemax="${act.length}" aria-valuenow="${nl}"><i style="width:${act.length ? (nl / act.length) * 100 : 0}%"></i></div>
      <div class="album">${act.map(({ r, i }) => `<a class="chip${hechas.has(r.s) ? '' : ' no'}" style="background:${esc(r.c)}" href="#/linea/${i}" aria-label="Línea ${esc(r.s)}${hechas.has(r.s) ? '' : ', aún no'}">${esc(r.s)}</a>`).join('')}</div></div>
    <p class="hint">Para sumar una línea, toca «Subo» en la parada cuando llegue su bus. El viaje cuenta cuando te alejas con él.</p>
    <h3>Paradas descubiertas</h3>
    <div class="card lg-card"><div class="lg-big"><b>${fmtNum(list.length)}</b><span>de ${fmtNum(total)} paradas</span></div>
      <div class="lg-bar" role="progressbar" aria-label="Paradas descubiertas" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${list.length}"><i style="width:${pct}%"></i></div></div>
    ${ult.length ? `<h3>Las últimas</h3><div class="card list">${ult.map(([c, f]) => {
      const st = state.stopByCode.get(+c);
      const t = fechaJuego(f);
      return `<a class="row" href="#/parada/${st.code}"><span class="pic sm" style="--c:${JUEGO_C}">${icon('puzzle')}</span><div class="grow"><div class="title">${esc(favName(st.code) || st.name)}</div><div class="sub">${t === 'hoy' ? 'Hoy' : t}</div></div><span class="chev" aria-hidden="true">›</span></a>`;
    }).join('')}</div>`
    : `<div class="card"><div class="empty logros-empty"><span class="pic" style="--c:${JUEGO_C}">${icon('puzzle')}</span><b>Aún no has descubierto ninguna parada</b></div></div>`}
    <p class="hint">Para descubrir una parada, ábrela estando en ella y pulsa «Descubrir». Solo se guarda qué paradas y qué día, en este móvil.</p>`);
}
