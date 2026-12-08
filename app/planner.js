/* Vigo Bus — calculador de rutas.
 *
 * Motor: RAPTOR (Delling et al.), que por rondas da las mejores llegadas con 0, 1, 2…
 * transbordos. Se ejecuta para cada hora de salida posible dentro de la ventana pedida
 * (como rRAPTOR) y se juntan los resultados, quitando los que otra opción mejora en todo.
 *
 * Usa globales de app.js: state, loadSchedule, distM, fmtTime, esc, chip, toast…
 */
'use strict';

const PLAN = {
  WALK_M_PER_MIN: 75,     // ~4,5 km/h
  WALK_FACTOR: 1.3,       // las calles no son líneas rectas
  MAX_ACCESS_M: 900,      // hasta la primera parada / desde la última
  MAX_TRANSFER_M: 350,    // a pie entre paradas en un transbordo
  MIN_TRANSFER_MIN: 1,    // margen al cambiar de autobús
  MAX_BUSES: 3,           // hasta 2 transbordos
  MAX_TRIP_MIN: 150,
  MAX_DIRECT_WALK_M: 2500,
  WINDOW_MIN: 15,         // ± minutos sobre la hora pedida
  NOW_WINDOW_MIN: 45,     // "salir ahora": desde ahora hasta +45 min
  MAX_RUNS: 260,
  MAX_ARRIVE_LOOKBACK: 100, // "llegar a las": salidas hasta 100 min antes
  MAX_RESULTS: 10,
  TRANSFER_PENALTY_MIN: 5,
  MIN_BUS_SAVING_MIN: 3,      // por debajo de este ahorro frente a ir andando, la opción se marca "más lenta"
  LESS_WALK_ACCESS_M: 300,    // "caminar lo mínimo": paradas a menos de esto
  LESS_WALK_TRANSFER_M: 120,  // y transbordos casi en la misma parada
  ALREADY_THERE_M: 150,     // más cerca que esto, ni se busca autobús
  FAR_ACCESS_M: 1200,       // «Sin transbordos» sin directos cerca: paradas hasta aquí
  FAR_MAX_WALK_MIN: 30,     // y como mucho estos minutos a pie en total
};

const walkMinutes = (m) => Math.max(1, Math.ceil((m * PLAN.WALK_FACTOR) / PLAN.WALK_M_PER_MIN));

/* ---------- Preparación de datos ---------- */
let plannerData = null;      // red (independiente del día)
let plannerDataPromise = null;
const dayCache = new Map();  // ymd -> horarios del día

function loadPlanner() {
  if (!plannerDataPromise) {
    plannerDataPromise = Promise.all([loadJSON('data/planner.json'), loadSchedule()])
      .then(([raw]) => (plannerData = buildNetwork(raw)))
      .catch((e) => { plannerDataPromise = null; throw e; });
  }
  return plannerDataPromise;
}

function buildNetwork(raw) {
  const stops = state.stops;
  const idx = new Map(stops.map((s, i) => [s.code, i]));
  const N = stops.length;
  const patterns = raw.patterns.map(([route, hs, shape, codes, trips]) => {
    const st = Int32Array.from(codes.map((c) => idx.get(c)));
    // Horas absolutas de cada viaje en cada parada (minutos desde medianoche del día de servicio).
    const tt = trips.map((t) => {
      const times = new Int32Array(st.length);
      let m = t[1];
      times[0] = m;
      for (let i = 1; i < st.length; i++) { m += t[i + 1]; times[i] = m; }
      return { svc: t[0], times };
    });
    return { route, hs, shape, stops: st, trips: tt };
  });
  const stopPatterns = Array.from({ length: N }, () => []);
  patterns.forEach((p, pi) => p.stops.forEach((s, pos) => {
    if (pos < p.stops.length - 1) stopPatterns[s].push([pi, pos]); // en la última no se sube
  }));

  // Transbordos a pie entre paradas cercanas (rejilla para no comparar todas con todas).
  const cell = 0.004, grid = new Map();
  const key = (la, lo) => `${Math.floor(la / cell)},${Math.floor(lo / cell)}`;
  stops.forEach((s, i) => { const k = key(s.lat, s.lon); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const transfers = stops.map((s, i) => {
    const out = [];
    const ci = Math.floor(s.lat / cell), cj = Math.floor(s.lon / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const j of grid.get(`${ci + a},${cj + b}`) || []) {
        if (j === i) continue;
        const d = distM([s.lat, s.lon], [stops[j].lat, stops[j].lon]);
        if (d <= PLAN.MAX_TRANSFER_M) out.push([j, walkMinutes(d), d]);
      }
    }
    return out;
  });
  return { N, idx, patterns, stopPatterns, transfers, shapes: raw.shapes, decoded: new Map() };
}

/* Viajes que circulan un día concreto, por patrón y ordenados por hora de salida.
   Incluye los del día anterior que pasan de medianoche (horas >= 24:00). */
function dayTrips(date) {
  const k = ymd(date);
  if (dayCache.has(k)) return dayCache.get(k);
  const today = serviceDay(date);
  const yesterday = serviceDay(new Date(date.getTime() - 86400000));
  const byPattern = plannerData.patterns.map((p) => {
    const list = [];
    for (const t of p.trips) {
      if (today(t.svc)) list.push({ times: t.times, off: 0 });
      if (t.times[t.times.length - 1] >= 1440 && yesterday(t.svc)) list.push({ times: t.times, off: -1440 });
    }
    list.sort((a, b) => a.times[0] + a.off - (b.times[0] + b.off));
    return list;
  });
  dayCache.set(k, byPattern);
  if (dayCache.size > 3) dayCache.delete(dayCache.keys().next().value);
  return byPattern;
}

/* Paradas a las que se puede llegar andando desde un punto. Todas las del radio: con un tope fijo
   (antes, las 25 más cercanas) en el centro el radio real se quedaba en 500–700 m. */
function accessStops(pt, maxM = PLAN.MAX_ACCESS_M) {
  const out = [];
  state.stops.forEach((s, i) => {
    const d = distM([pt.lat, pt.lon], [s.lat, s.lon]);
    if (d <= maxM) out.push({ s: i, walk: pt.code === s.code ? 0 : walkMinutes(d), dist: d });
  });
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

/* ---------- RAPTOR ---------- */
function makeBuffers(N, K) {
  return {
    tau: Array.from({ length: K + 1 }, () => new Float64Array(N)),
    lab: Array.from({ length: K + 1 }, () => new Array(N)),
    best: new Float64Array(N),
  };
}

function raptor(net, trips, access, start, buf, maxTransferM = PLAN.MAX_TRANSFER_M, maxBuses = PLAN.MAX_BUSES) {
  const K = maxBuses;
  const { tau, lab, best } = buf;
  for (let k = 0; k <= K; k++) { tau[k].fill(Infinity); lab[k].fill(undefined); }
  best.fill(Infinity);
  const limit = start + PLAN.MAX_TRIP_MIN;

  let marked = new Set();
  for (const a of access) {
    const t = start + a.walk;
    if (t < tau[0][a.s]) { tau[0][a.s] = t; best[a.s] = t; lab[0][a.s] = { type: 'access', walk: a.walk }; marked.add(a.s); }
  }

  for (let k = 1; k <= K && marked.size; k++) {
    const queue = new Map();
    for (const s of marked) for (const [pi, pos] of net.stopPatterns[s]) {
      const q = queue.get(pi);
      if (q === undefined || pos < q) queue.set(pi, pos);
    }
    marked = new Set();
    const T = tau[k], Tprev = tau[k - 1], L = lab[k];
    for (const [pi, pos0] of queue) {
      const pat = net.patterns[pi], list = trips[pi], n = pat.stops.length;
      if (!list.length) continue;
      let trip = null, boardPos = -1;
      for (let pos = pos0; pos < n; pos++) {
        const s = pat.stops[pos];
        if (trip) {
          const arr = trip.times[pos] + trip.off;
          if (arr < best[s] && arr <= limit) {
            T[s] = arr; best[s] = arr;
            L[s] = { type: 'bus', pi, trip, from: boardPos, to: pos };
            marked.add(s);
          }
        }
        // ¿Se puede coger aquí un autobús anterior?
        const ready = Tprev[s];
        if (ready < Infinity && pos < n - 1) {
          const need = ready + (k > 1 && lab[k - 1][s].type === 'bus' ? PLAN.MIN_TRANSFER_MIN : 0);
          if (!trip || need <= trip.times[pos] + trip.off) {
            // Primer viaje que pasa por aquí a partir de "need" (búsqueda binaria).
            let lo = 0, hi = list.length;
            while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].times[pos] + list[mid].off < need) lo = mid + 1; else hi = mid; }
            const cand = list[lo];
            if (cand && (!trip || cand.times[pos] + cand.off < trip.times[pos] + trip.off)) { trip = cand; boardPos = pos; }
          }
        }
      }
    }
    // Transbordos a pie desde las paradas alcanzadas en esta ronda.
    // Solo desde paradas a las que se llegó en autobús (nada de encadenar caminatas).
    for (const s of [...marked]) {
      if (L[s].type !== 'bus') continue;
      for (const [j, w, dm] of net.transfers[s]) {
        if (dm > maxTransferM) continue;
        const t = T[s] + w;
        if (t < best[j] && t <= limit) { T[j] = t; best[j] = t; L[j] = { type: 'walk', from: s, walk: w }; marked.add(j); }
      }
    }
  }
}

/* Reconstruye el viaje que termina en la parada "s" usando exactamente "k" autobuses. */
function rebuild(net, buf, k, s) {
  const legs = [];
  let access = 0;
  while (true) {
    const l = buf.lab[k][s];
    if (!l) return null;
    if (l.type === 'access') { access = l.walk; break; }
    if (l.type === 'walk') { legs.unshift({ type: 'walk', fromStop: l.from, toStop: s, min: l.walk }); s = l.from; continue; }
    const pat = net.patterns[l.pi];
    legs.unshift({
      type: 'bus', pi: l.pi, route: pat.route, hs: pat.hs,
      fromPos: l.from, toPos: l.to, fromStop: pat.stops[l.from], toStop: s,
      dep: l.trip.times[l.from] + l.trip.off, arr: l.trip.times[l.to] + l.trip.off,
      tripKey: `${l.pi}:${l.trip.times[0] + l.trip.off}`,
    });
    s = pat.stops[l.from];
    k--;
  }
  return { legs, access };
}

/* ---------- Búsqueda completa ---------- */
/*  q = { from: {lat,lon,label,code?}, to: {...}, mode: 'now'|'dep'|'arr', time: Date } */
async function planTrips(q) {
  await loadPlanner();
  const net = plannerData;
  const date = q.time;
  const T = date.getHours() * 60 + date.getMinutes();
  const trips = dayTrips(date);
  // "Caminar lo mínimo": paradas cerca del origen/destino y transbordos casi sin andar.
  const less = !!q.lessWalk;
  // «far»: segunda búsqueda de «Sin transbordos», solo directos y con paradas más lejos.
  const far = !!q.far;
  const accessM = far ? PLAN.FAR_ACCESS_M : less ? PLAN.LESS_WALK_ACCESS_M : PLAN.MAX_ACCESS_M;
  const access = accessStops(q.from, accessM);
  const egress = accessStops(q.to, accessM);
  const egressMap = new Map(egress.map((e) => [e.s, e.walk]));

  // Ventana de búsqueda
  let w0, w1;
  if (q.mode === 'now') { w0 = T; w1 = T + PLAN.NOW_WINDOW_MIN; }
  else if (q.mode === 'dep') { w0 = T - PLAN.WINDOW_MIN; w1 = T + PLAN.WINDOW_MIN; }
  else { w0 = T - PLAN.WINDOW_MIN - PLAN.MAX_ARRIVE_LOOKBACK; w1 = T + PLAN.WINDOW_MIN; }

  // Horas de salida candidatas: cada autobús que pasa por una parada cercana al origen.
  const starts = new Set();
  for (const a of access) {
    for (const [pi, pos] of net.stopPatterns[a.s]) {
      for (const t of trips[pi]) {
        const leave = t.times[pos] + t.off - a.walk;
        if (leave >= w0 && leave <= w1) starts.add(leave);
      }
    }
  }
  let startList = [...starts].sort((a, b) => b - a); // de la más tardía a la más temprana
  if (startList.length > PLAN.MAX_RUNS) {
    const step = startList.length / PLAN.MAX_RUNS;
    startList = Array.from({ length: PLAN.MAX_RUNS }, (_, i) => startList[Math.floor(i * step)]);
  }

  const maxBuses = far ? 1 : PLAN.MAX_BUSES;
  const buf = makeBuffers(net.N, maxBuses);
  const found = new Map();
  for (const start of startList) {
    raptor(net, trips, access, start, buf, less ? PLAN.LESS_WALK_TRANSFER_M : PLAN.MAX_TRANSFER_M, maxBuses);
    for (let k = 1; k <= maxBuses; k++) {
      // Mejor final de este número de autobuses (incluida la caminata hasta el destino).
      let bestArr = Infinity, bestStop = -1;
      for (const [s, w] of egressMap) {
        if (buf.lab[k][s]?.type !== 'bus') continue; // se termina bajando del autobús y andando
        const t = buf.tau[k][s] + w;
        if (t < bestArr) { bestArr = t; bestStop = s; }
      }
      if (bestStop < 0) continue;
      const j = rebuild(net, buf, k, bestStop);
      if (!j || !j.legs.length || j.legs[0].type !== 'bus') continue;
      const first = j.legs[0], lastBus = [...j.legs].reverse().find((l) => l.type === 'bus');
      const eg = egressMap.get(bestStop);
      const journey = {
        legs: j.legs, accessWalk: j.access, egressWalk: eg,
        leave: first.dep - j.access, arrive: lastBus.arr + eg,
        buses: j.legs.filter((l) => l.type === 'bus').length,
        walk: j.access + eg + j.legs.filter((l) => l.type === 'walk').reduce((a, l) => a + l.min, 0),
        endStop: bestStop,
      };
      const key = j.legs.filter((l) => l.type === 'bus').map((l) => `${l.tripKey}/${l.fromStop}/${l.toStop}`).join('|');
      const prev = found.get(key);
      if (!prev || journey.walk < prev.walk) found.set(key, journey);
    }
  }

  let list = [...found.values()];
  // Ventana pedida
  if (q.mode === 'arr') list = list.filter((j) => j.arrive >= T - PLAN.WINDOW_MIN && j.arrive <= T + PLAN.WINDOW_MIN);
  else list = list.filter((j) => j.leave >= w0 && j.leave <= w1);

  // Quitar opciones que otra mejora en todo (sale igual o más tarde, llega igual o antes,
  // con igual o menos autobuses y sin andar bastante más).
  list = list.filter((a) => !list.some((b) => b !== a &&
    b.leave >= a.leave && b.arrive <= a.arrive && b.buses <= a.buses && b.walk <= a.walk + 2 &&
    (b.leave > a.leave || b.arrive < a.arrive || b.buses < a.buses || b.walk < a.walk)));

  // Un transbordo de más tiene que compensar: si otra opción con menos autobuses sale
  // casi igual de tarde y llega como mucho 5 min más tarde por cada transbordo ahorrado,
  // nos quedamos con esa.
  const P = PLAN.TRANSFER_PENALTY_MIN;
  const all = list;
  list = list.filter((a) => !all.some((b) => b !== a && b.buses < a.buses &&
    b.leave >= a.leave - P && b.arrive <= a.arrive + P * (a.buses - b.buses)));

  // Ir andando, si está cerca. El autobús solo se propone si ahorra tiempo de verdad.
  const direct = distM([q.from.lat, q.from.lon], [q.to.lat, q.to.lon]);
  const walkOnly = direct <= PLAN.MAX_DIRECT_WALK_M ? walkMinutes(direct) : null;
  if (direct < PLAN.ALREADY_THERE_M) list = [];
  else if (walkOnly != null) {
    // No se quitan (puede haber problemas de movilidad): se marcan las que no ahorran
    // tiempo frente a ir andando. "Salir ahora" compara hora de llegada; si no, duración.
    for (const j of list) {
      j.slowerThanWalk = q.mode === 'now'
        ? j.arrive > T + walkOnly - PLAN.MIN_BUS_SAVING_MIN
        : j.arrive - j.leave > walkOnly - PLAN.MIN_BUS_SAVING_MIN;
    }
  }

  // Orden: "salir a las…" por duración; "salir ahora" y "llegar a las…" por hora de llegada.
  const dur = (j) => j.arrive - j.leave;
  list.sort(less ? (a, b) => a.walk - b.walk || a.arrive - b.arrive || a.buses - b.buses : q.mode === 'dep'
    ? (a, b) => dur(a) - dur(b) || a.arrive - b.arrive || a.buses - b.buses
    : (a, b) => a.arrive - b.arrive || dur(a) - dur(b) || a.buses - b.buses);
  // «Sin transbordos»: solo opciones de un autobús. Se cuentan las rutas con transbordo que se
  // habrían mostrado (y lo mínimo que caminan), para decirlo si no hay ninguna directa.
  let transfersHidden = 0, transferWalk = null, farFound = false;
  if (q.direct) {
    const hidden = diversify(list, PLAN.MAX_RESULTS).filter((j) => j.buses > 1);
    transfersHidden = hidden.length;
    if (hidden.length) transferWalk = Math.min(...hidden.map((j) => j.walk));
    list = list.filter((j) => j.buses === 1);
    if (far) list = list.filter((j) => j.walk <= PLAN.FAR_MAX_WALK_MIN);
    // Ningún directo cerca: se buscan directos andando más (no con «Caminar lo mínimo»).
    else if (!list.length && !less && direct >= PLAN.ALREADY_THERE_M) {
      list = (await planTrips({ ...q, far: true })).journeys;
      farFound = list.length > 0;
    }
  }
  list = diversify(list, PLAN.MAX_RESULTS);
  return { journeys: list, walkOnly, walkDist: direct, searched: startList.length, transfersHidden, transferWalk, far: farFound };
}

/* Limita el número de opciones sin perder las que tienen menos transbordos. */
function diversify(list, max) {
  if (list.length <= max) return list;
  const keep = new Set();
  const minBuses = Math.min(...list.map((j) => j.buses));
  // Siempre las 2 primeras con el mínimo de autobuses y la más rápida.
  list.filter((j) => j.buses === minBuses).slice(0, 2).forEach((j) => keep.add(j));
  keep.add([...list].sort((a, b) => a.arrive - a.leave - (b.arrive - b.leave))[0]);
  for (const j of list) { if (keep.size >= max) break; keep.add(j); }
  return list.filter((j) => keep.has(j));
}

/* ---------- Trazado de un tramo en autobús ---------- */
function legPath(leg) {
  const net = plannerData;
  const pat = net.patterns[leg.pi];
  const stopsLL = [];
  for (let p = leg.fromPos; p <= leg.toPos; p++) { const s = state.stops[pat.stops[p]]; stopsLL.push([s.lat, s.lon]); }
  const enc = net.shapes[pat.shape];
  if (!enc) return stopsLL;
  let pts = net.decoded.get(pat.shape);
  if (!pts) { pts = decodePolyline(enc); net.decoded.set(pat.shape, pts); }
  const nearest = (ll, from) => {
    let bi = from, bd = Infinity;
    for (let i = from; i < pts.length; i++) {
      const d = (pts[i][0] - ll[0]) ** 2 + ((pts[i][1] - ll[1]) * 0.74) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    return { i: bi, d: Math.sqrt(bd) * 111000 };
  };
  const a = nearest(stopsLL[0], 0);
  const b = nearest(stopsLL[stopsLL.length - 1], a.i);
  // Si el trazado no encaja con las paradas, línea recta entre paradas.
  if (a.d > 150 || b.d > 150 || b.i <= a.i) return stopsLL;
  return [stopsLL[0], ...pts.slice(a.i, b.i + 1), stopsLL[stopsLL.length - 1]];
}

/* ======================================================================
 * Interfaz del planificador
 * ====================================================================== */
/* Opciones de ruta («Caminar lo mínimo», «Sin transbordos»): Ajustes guarda cómo empiezan; en Cómo llegar
   se cambian solo para la búsqueda en curso. Vuelven a lo de Ajustes al abrir la app o si ha estado más de
   30 min en segundo plano. */
const PLAN_OPT_KEYS = { lessWalk: 'vigobus.lessWalk', direct: 'vigobus.direct' };
const PLAN_OPT_RESET_MS = 30 * 60 * 1000;
const savedPlanOpt = (k) => !!lsGet(PLAN_OPT_KEYS[k], false);

state.plan = { from: { type: 'loc', label: 'Tu ubicación' }, to: null, mode: 'now', time: null, result: null, pick: null, query: null, lessWalk: savedPlanOpt('lessWalk'), direct: savedPlanOpt('direct') };

const pad2 = (n) => String(n).padStart(2, '0');
function toLocalInput(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function roundedNow() {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5);
  return d;
}
const fmtDur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad2(m % 60)} min`);
const stopLabel = (s) => `${s.name} (${s.code})`;

function nearestStopName(lat, lon) {
  let best = null, bd = Infinity;
  for (const s of state.stops) { const d = distM([lat, lon], [s.lat, s.lon]); if (d < bd) { bd = d; best = s; } }
  return best ? `Junto a ${best.name}` : 'Punto en el mapa';
}

/* Resuelve "Tu ubicación" a coordenadas. */
async function resolvePoint(p) {
  if (!p) return null;
  if (p.type !== 'loc') return p;
  const pos = state.userPos || (await locate({ center: false }));
  if (!pos) return null;
  return { ...p, lat: pos[0], lon: pos[1] };
}

function pointSuggestions(q, field) {
  const items = [];
  items.push({ html: `${icon('pin')} <b>Tu ubicación</b>`, pick: () => ({ type: 'loc', label: 'Tu ubicación' }) });
  items.push({ html: `${icon('map')} <b>Elegir en el mapa</b>`, action: () => startPick(field) });
  q = (q || '').trim();
  const nq0 = norm(q);
  getPlaces().filter((pl) => !q || norm(pl.name).includes(nq0) || norm(pl.label).includes(nq0)).forEach((pl) => items.push({
    html: `${placeIcon(pl.name)}<span class="grow"><span class="title">${esc(pl.name)}</span><span class="sub">${esc(pl.label)}</span></span>`,
    pick: () => placePoint(pl),
  }));
  if (q) {
    const nq = norm(q), isNum = /^\d+$/.test(q), words = nq.split(/\s+/);
    // Direcciones del callejero
    searchAddresses(q, 5).forEach((a) => { const sv = savedPlaceAt(a.lat, a.lon); items.push({
      html: sv
        ? `<span class="addr-pin saved-star">★</span><span class="grow"><span class="title">${esc(sv.name)}</span><span class="sub">${esc(a.label)}</span></span>`
        : `<span class="addr-pin">${icon('pin')}</span><span class="grow"><span class="title">${esc(a.label)}</span>${a.note ? `<span class="sub">${esc(a.note)}</span>` : ''}</span>`,
      pick: () => ({ type: 'point', lat: a.lat, lon: a.lon, label: sv ? sv.name : a.label }),
    }); });
    state.stops
      .filter((s) => (isNum ? String(s.code).startsWith(q) : words.every((w) => s.n.includes(w))))
      .slice(0, 12)
      .forEach((s) => items.push({
        html: `<span class="grow"><span class="title">${esc(s.name)}</span><span class="sub"><span class="code">Nº ${s.code}</span></span></span>`,
        pick: () => ({ type: 'stop', code: s.code, lat: s.lat, lon: s.lon, label: stopLabel(s) }),
      }));
  } else {
    getFavs().map((c) => state.stopByCode.get(c)).filter(Boolean).forEach((s) => items.push({
      html: `<span class="grow"><span class="title">★ ${esc(favName(s.code) || s.name)}</span><span class="sub"><span class="code">Nº ${s.code}</span></span></span>`,
      pick: () => ({ type: 'stop', code: s.code, lat: s.lat, lon: s.lon, label: stopLabel(s) }),
    }));
  }
  return items;
}

function viewRuta() {
  state.plan.pick = null;
  setLayout('panel');
  clearOverlay();
  const P = state.plan;
  const timeVal = P.time ? toLocalInput(P.time) : toLocalInput(roundedNow());
  const p = setPanel(`
    <h2>Cómo llegar</h2>
    <div class="card plan-form">
      <label class="pf-row"><span class="pf-dot from"></span><input id="pfFrom" autocomplete="off" placeholder="Origen" value="${esc(P.from?.label || '')}"></label>
      <label class="pf-row"><span class="pf-dot to"></span><input id="pfTo" autocomplete="off" placeholder="Destino: parada, número o elige en el mapa" value="${esc(P.to?.label || '')}"></label>
      <button class="pf-swap" id="pfSwap" aria-label="Intercambiar origen y destino"><svg viewBox="0 0 24 24"><path d="M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"/></svg></button>
    </div>
    <div class="card list pf-sug" id="pfSug" hidden></div>
    <div class="seg" id="pfMode">
      <button data-m="now" class="${P.mode === 'now' ? 'on' : ''}">Salir ahora</button>
      <button data-m="dep" class="${P.mode === 'dep' ? 'on' : ''}">Salir a las…</button>
      <button data-m="arr" class="${P.mode === 'arr' ? 'on' : ''}">Llegar a las…</button>
    </div>
    <label class="pf-toggle"><input type="checkbox" id="pfLess" ${P.lessWalk ? 'checked' : ''}><span>${icon('wheel')} Caminar lo mínimo</span><small>Paradas cerca y transbordos sin andar</small></label>
    <label class="pf-toggle"><input type="checkbox" id="pfDirect" ${P.direct ? 'checked' : ''}><span>${icon('bus')} Sin transbordos</span><small>Solo autobuses directos, sin cambiar de bus</small></label>
    <p class="hint pf-opt-note" id="pfOptNote" hidden>Solo para esta búsqueda. Para que se recuerde, cámbialo en <a href="#/ajustes">Ajustes</a>.</p>
    <input type="datetime-local" id="pfTime" class="pf-time" value="${timeVal}" ${P.mode === 'now' ? 'hidden' : ''}>
    <button class="btn-primary" id="pfGo">Buscar rutas</button>
    <div id="pfExtras"></div>
    <div id="pfResults"></div>`);

  const inFrom = $('#pfFrom', p), inTo = $('#pfTo', p), sug = $('#pfSug', p);
  let active = null;
  const showSug = (field) => {
    active = field;
    const input = field === 'from' ? inFrom : inTo;
    const q = input.value === (P[field]?.label || '') ? '' : input.value;
    const items = pointSuggestions(q, field);
    // La primera vez se descarga el callejero; al llegar, se repiten las sugerencias.
    if (/[a-z]{3,}/i.test(norm(q)) && !addrData) {
      loadAddresses().then(() => { if (active === field && input.value === q && document.activeElement === input) showSug(field); }).catch(() => {});
    }
    sug.innerHTML = items.map((it, i) => `<button class="row" data-i="${i}">${it.html}</button>`).join('');
    sug.hidden = false;
    // Colocar las sugerencias justo debajo del campo activo
    sug.style.marginTop = '6px';
    sug.onclick = (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const it = items[+b.dataset.i];
      if (it.action) return it.action();
      P[field] = it.pick();
      input.value = P[field].label;
      sug.hidden = true;
      input.blur();
      P.result = null;
      renderPlanExtras();
      if (P.from && P.to) runPlan();
    };
  };
  for (const [input, field] of [[inFrom, 'from'], [inTo, 'to']]) {
    input.addEventListener('focus', () => { input.select(); showSug(field); });
    input.addEventListener('input', () => showSug(field));
  }
  p.addEventListener('click', (e) => { if (!e.target.closest('.plan-form') && !e.target.closest('#pfSug')) sug.hidden = true; });

  $('#pfSwap', p).onclick = () => {
    [P.from, P.to] = [P.to, P.from];
    inFrom.value = P.from?.label || ''; inTo.value = P.to?.label || '';
    P.result = null;
    if (P.from && P.to) runPlan();
  };
  p.querySelectorAll('#pfMode button').forEach((b) => (b.onclick = () => {
    P.mode = b.dataset.m;
    p.querySelectorAll('#pfMode button').forEach((x) => x.classList.toggle('on', x === b));
    $('#pfTime', p).hidden = P.mode === 'now';
    if (P.mode !== 'now' && !P.time) P.time = new Date($('#pfTime', p).value);
  }));
  $('#pfTime', p).addEventListener('change', (e) => { P.time = new Date(e.target.value); });
  $('#pfGo', p).onclick = () => runPlan();
  $('#pfLess', p).onchange = (e) => setPlanOpts({ lessWalk: e.target.checked });
  $('#pfDirect', p).onchange = (e) => setPlanOpts({ direct: e.target.checked });
  renderPlanOptNote();

  renderPlanExtras();
  if (P.result) renderResults(P.result);
  else if (P.from && P.to && P.mode === 'now') runPlan();
  else if (!P.to) setTimeout(() => inTo.focus(), 50);
}

async function runPlan() {
  const P = state.plan;
  const box = $('#pfResults');
  if (!box) return;
  if (!P.from || !P.to) { toast('Indica el origen y el destino'); return; }
  box.innerHTML = `<div class="spinner"></div><p class="hint" style="text-align:center">Calculando rutas…</p>`;
  const view = state.view;
  try {
    const [from, to] = await Promise.all([resolvePoint(P.from), resolvePoint(P.to)]);
    if (state.view !== view) return;
    if (!from || !to) { box.innerHTML = `<div class="card"><div class="empty">No se pudo obtener tu ubicación. Activa el permiso o elige otro origen.</div></div>`; return; }
    const time = P.mode === 'now' ? new Date() : (P.time && !isNaN(P.time) ? P.time : new Date());
    const query = { from, to, mode: P.mode, time, lessWalk: !!P.lessWalk, direct: !!P.direct };
    await new Promise((r) => setTimeout(r, 20)); // dejar pintar el spinner
    const t0 = performance.now();
    const res = await planTrips(query);
    res.ms = Math.round(performance.now() - t0);
    res.query = query;
    P.result = res;
    addRecent(P.from, P.to, from);
    if (state.view === view) { renderResults(res); renderPlanExtras(); } // Recientes se pliega con resultados
    // "Salir ahora": se ajustan las opciones con el tiempo real del primer autobús.
    if (query.mode === 'now') applyLiveToResults(res).then((changed) => { if (changed && state.view === view && P.result === res) renderResults(res); });
  } catch (e) {
    console.error(e);
    box.innerHTML = `<div class="card"><div class="empty">No se pudieron calcular las rutas${navigator.onLine ? '' : ' (sin conexión: la primera vez hace falta descargar el horario)'}.</div></div>`;
  }
}

/* «far»: directos andando más; se resaltan los minutos a pie. */
function legsSummary(j, far = false) {
  const parts = [];
  const w = far ? 'walk-chip far' : 'walk-chip';
  if (j.accessWalk) parts.push(`<span class="${w}">${icon('walk')}${j.accessWalk}</span>`);
  j.legs.forEach((l) => {
    if (l.type === 'bus') parts.push(chip(l.route, false, false));
    else parts.push(`<span class="${w}">${icon('walk')}${l.min}</span>`);
  });
  if (j.egressWalk) parts.push(`<span class="${w}">${icon('walk')}${j.egressWalk}</span>`);
  return parts.join('<span class="sep">›</span>');
}

function renderResults(res) {
  const box = $('#pfResults');
  if (!box) return;
  const q = res.query;
  const T = q.time.getHours() * 60 + q.time.getMinutes();
  const head = q.mode === 'now'
    ? `Salidas desde ahora (${fmtTime(T)}) hasta las ${fmtTime(T + PLAN.NOW_WINDOW_MIN)}`
    : q.mode === 'dep'
      ? `Salidas entre las ${fmtTime(T - PLAN.WINDOW_MIN)} y las ${fmtTime(T + PLAN.WINDOW_MIN)}`
      : `Llegadas entre las ${fmtTime(T - PLAN.WINDOW_MIN)} y las ${fmtTime(T + PLAN.WINDOW_MIN)}`;
  const dayNote = ymd(q.time) !== ymd(new Date()) ? ` · ${q.time.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}` : '';
  // Título «Rutas»: separa los resultados de lo de arriba (Recientes plegada, lugares).
  let html = '<h2 class="res-title">Rutas</h2>';
  // Ir andando, lo primero (con horas): si está cerca, suele ser lo mejor.
  if (res.walkOnly) {
    const now = new Date();
    const start = q.mode === 'arr' ? T - res.walkOnly : q.mode === 'now' ? now.getHours() * 60 + now.getMinutes() : T;
    const near = res.walkDist < PLAN.ALREADY_THERE_M;
    html += `<div class="card walk-card"><a class="row" href="#/ruta/a-pie"><span class="walk-chip big">${icon('walk')}</span><div class="grow">
      <div class="j-times"><b>${near ? 'Estás a un paso' : `${fmtTime(start)} → ${fmtTime(start + res.walkOnly)}`}</b><span class="j-dur">${fmtDur(res.walkOnly)}</span></div>
      <div class="sub">Ir andando · unos ${res.walkDist < 1000 ? Math.round(res.walkDist / 10) * 10 + ' m' : (res.walkDist / 1000).toFixed(1) + ' km'} en línea recta · toca para ver el camino</div>
    </div></a></div>`;
  }
  if (res.walkDist < PLAN.ALREADY_THERE_M) { box.innerHTML = html; return; }
  html += `<h3>${esc(head)}${esc(dayNote)}</h3>`;
  html += estimateNote(q.time, ' Las horas de las rutas son aproximadas.');
  if (q.lessWalk) html += `<p class="hint">${icon('wheel')} Caminar lo mínimo: paradas a menos de ${PLAN.LESS_WALK_ACCESS_M} m y transbordos sin apenas andar; ordenadas por minutos a pie.</p>`;
  if (q.direct) html += `<p class="hint">${icon('bus')} Sin transbordos: solo autobuses directos.</p>`;
  else if (q.shared && state.plan.direct) html += `<p class="hint">${icon('bus')} Ruta compartida: se muestran también las rutas con transbordo.</p>`;
  const km = (m) => (m / 1000).toFixed(1).replace('.', ',') + ' km';
  if (res.far) html += `<div class="far-banner">${icon('walk')}<span>No hay autobuses directos cerca. <b>Andando más, sí</b>: paradas hasta a ${km(PLAN.FAR_ACCESS_M)}.</span></div>`;
  if (res.journeys.length) {
    html += `<div class="card list">${res.journeys.map((j, i) => {
      const first = j.legs[0];
      const fromStop = state.stops[first.fromStop];
      const tr = j.buses - 1;
      return `<a class="row journey" href="#/ruta/${i}">
        <div class="grow">
          <div class="j-times"><b>${fmtTime(j.leave)} → ${fmtTime(j.arrive)}</b><span class="j-dur">${fmtDur(j.arrive - j.leave)}</span></div>
          <div class="j-legs">${legsSummary(j, res.far)}</div>
          ${j.slowerThanWalk ? `<div class="slow-tag">${icon('slow')} Más lento que ir andando</div>` : ''}
          ${liveNoteHtml(j)}
          <div class="sub">${esc(state.routes[first.route].s)} a las ${fmtTime(first.dep)} desde ${esc(fromStop.name)} · ${tr === 0 ? 'directo' : tr === 1 ? '1 transbordo' : tr + ' transbordos'} · ${res.far
            ? `<span class="far-note">${j.walk} min a pie</span> (${j.accessWalk} hasta la parada y ${j.egressWalk} al bajar)`
            : `${j.walk} min a pie`}</div>
        </div></a>`;
    }).join('')}</div>`;
    if (res.far && res.transfersHidden) {
      const n = res.transfersHidden, less = res.transferWalk != null && res.transferWalk < Math.min(...res.journeys.map((j) => j.walk));
      html += `<div class="card far-tr"><div class="empty">Hay ${n === 1 ? '1 ruta' : n + ' rutas'} con transbordo${less ? (n === 1 ? ' que camina menos' : ' que caminan menos') : ''}.<br>
        <button class="btn-secondary pf-show-tr" id="pfShowTr">Ver rutas con transbordo</button></div></div>`;
    }
  } else if (q.direct && res.transfersHidden) {
    const n = res.transfersHidden;
    html += `<div class="card"><div class="empty">No hay autobuses directos en esa franja. Hay ${n === 1 ? '1 ruta' : n + ' rutas'} con transbordo.<br>
      <button class="btn-secondary pf-show-tr" id="pfShowTr">Ver rutas con transbordo</button></div></div>`;
  } else {
    html += `<div class="card"><div class="empty">No hay rutas en autobús en esa franja.${q.lessWalk ? ' Prueba a desactivar «Caminar lo mínimo» o cambia la hora.' : ' Prueba con otra hora.'}</div></div>`;
  }
  html += `<p class="hint">Según el horario programado. Abre una opción para ver el tiempo real del primer autobús.</p>`;
  box.innerHTML = html;
  const showTr = $('#pfShowTr', box);
  if (showTr) showTr.onclick = () => setPlanOpts({ direct: false });
}

/* Cambia opciones de ruta ({ lessWalk, direct }). Con save (desde Ajustes) se guardan; si no, valen solo para
   la búsqueda en curso. En Cómo llegar se actualizan las casillas y se vuelve a buscar al momento. */
function setPlanOpts(opts, save = false) {
  const P = state.plan;
  for (const [k, v] of Object.entries(opts)) {
    P[k] = !!v;
    if (save) lsSet(PLAN_OPT_KEYS[k], P[k]);
  }
  P.result = null;
  const cbLess = $('#pfLess'), cbDirect = $('#pfDirect');
  if (!cbLess || !cbDirect) return;
  cbLess.checked = P.lessWalk;
  cbDirect.checked = P.direct;
  renderPlanOptNote();
  if (P.from && P.to) runPlan();
}

/* «Solo para esta búsqueda»: si las casillas no coinciden con lo guardado en Ajustes. */
function renderPlanOptNote() {
  const el = $('#pfOptNote');
  if (el) el.hidden = Object.keys(PLAN_OPT_KEYS).every((k) => state.plan[k] === savedPlanOpt(k));
}

let planHiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { planHiddenAt = Date.now(); return; }
  const away = planHiddenAt ? Date.now() - planHiddenAt : 0;
  planHiddenAt = 0;
  if (away < PLAN_OPT_RESET_MS) return;
  const keys = Object.keys(PLAN_OPT_KEYS).filter((k) => state.plan[k] !== savedPlanOpt(k));
  if (keys.length) setPlanOpts(Object.fromEntries(keys.map((k) => [k, savedPlanOpt(k)])));
});

/* ---------- Detalle de una opción ---------- */
function viewRutaDetalle(i) {
  const res = state.plan.result;
  const j = res && res.journeys[i];
  if (!j) return go('#/ruta', { replace: true });
  setLayout('split');
  clearOverlay();
  hideAllStops(); // solo la ruta, sin el resto de paradas (route() las vuelve a poner)
  const q = res.query;
  const S = (si) => state.stops[si];
  const bounds = [];
  const addWalk = (a, b) => {
    L.polyline([a, b], { color: '#5d6b7a', weight: 4, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(lineLayer);
    bounds.push(a, b);
  };

  // Mapa
  let prevLL = [q.from.lat, q.from.lon];
  j.legs.forEach((l) => {
    const a = [S(l.fromStop).lat, S(l.fromStop).lon], b = [S(l.toStop).lat, S(l.toStop).lon];
    if (l.type === 'walk') { addWalk(a, b); prevLL = b; return; }
    if (prevLL) addWalk(prevLL, a);
    const pts = legPath(l), color = state.routes[l.route].c;
    L.polyline(pts, { color: '#fff', weight: 9, opacity: 0.95, interactive: false }).addTo(lineLayer);
    L.polyline(pts, { color, weight: 5, interactive: false }).addTo(lineLayer);
    addDirectionArrows(pts, color);
    // Paradas del tramo: intermedias pequeñas; subida y bajada grandes.
    const pat = plannerData.patterns[l.pi];
    for (let pos = l.fromPos; pos <= l.toPos; pos++) {
      const st = S(pat.stops[pos]);
      const end = pos === l.fromPos || pos === l.toPos;
      L.circleMarker([st.lat, st.lon], { radius: end ? 7 : 4, weight: end ? 3 : 2, color, fillColor: '#fff', fillOpacity: 1 })
        .on('click', (e) => { L.DomEvent.stopPropagation(e); go(`#/parada/${st.code}`); })
        .addTo(lineLayer);
    }
    bounds.push(...pts);
    prevLL = b;
  });
  addWalk(prevLL, [q.to.lat, q.to.lon]);
  L.circleMarker([q.from.lat, q.from.lon], { radius: 8, weight: 3, color: '#fff', fillColor: '#138a4b', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  L.circleMarker([q.to.lat, q.to.lon], { radius: 8, weight: 3, color: '#fff', fillColor: '#e53935', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  setTimeout(() => fitMap(L.latLngBounds(bounds), 28), 50);

  // Pasos
  const steps = [];
  steps.push(`<div class="step"><span class="st-time">${fmtTime(j.leave)}</span><span class="st-dot from"></span><div class="st-body"><b>Sal de ${esc(q.from.label)}</b></div></div>`);
  if (j.accessWalk) steps.push(`<div class="step walk"><span class="st-time"></span><span class="st-line walk"></span><div class="st-body">${icon('walk')} Camina ${j.accessWalk} min hasta <b>${esc(S(j.legs[0].fromStop).name)}</b></div></div>`);
  let firstBus = true;
  j.legs.forEach((l) => {
    if (l.type === 'walk') {
      steps.push(`<div class="step walk"><span class="st-time"></span><span class="st-line walk"></span><div class="st-body">${icon('walk')} Camina ${l.min} min hasta <b>${esc(S(l.toStop).name)}</b></div></div>`);
      return;
    }
    const r = state.routes[l.route];
    const n = l.toPos - l.fromPos;
    steps.push(`<div class="step bus" style="--lc:${esc(r.c)}">
      <span class="st-time">${fmtTime(l.dep)}</span><span class="st-line"></span>
      <div class="st-body">
        <div class="st-head">${chip(l.route, false, false)}<span>dirección <b>${esc(state.schedule.headsigns[l.hs] || r.l)}</b></span></div>
        <div>Sube en <a href="#/parada/${S(l.fromStop).code}">${esc(S(l.fromStop).name)}</a> <span class="code">Nº ${S(l.fromStop).code}</span></div>
        ${firstBus ? `<div class="live-hint" id="liveFirst"></div>` : ''}
        <div class="sub">${n} ${n === 1 ? 'parada' : 'paradas'} · ${fmtDur(l.arr - l.dep)}</div>
        <div>Baja en <a href="#/parada/${S(l.toStop).code}">${esc(S(l.toStop).name)}</a> a las <b>${fmtTime(l.arr)}</b></div>
      </div></div>`);
    firstBus = false;
  });
  if (j.egressWalk) steps.push(`<div class="step walk"><span class="st-time"></span><span class="st-line walk"></span><div class="st-body">${icon('walk')} Camina ${j.egressWalk} min hasta el destino</div></div>`);
  steps.push(`<div class="step"><span class="st-time">${fmtTime(j.arrive)}</span><span class="st-dot to"></span><div class="st-body"><b>Llegas a ${esc(q.to.label)}</b></div></div>`);

  const tr = j.buses - 1;
  setPanel(`
    <div class="j-detail-head">
      <div><div class="j-times big"><b>${fmtTime(j.leave)} → ${fmtTime(j.arrive)}</b></div>
      <div class="sub">${fmtDur(j.arrive - j.leave)} · ${tr === 0 ? 'directo' : tr === 1 ? '1 transbordo' : tr + ' transbordos'} · ${j.walk} min a pie</div><div id="liveHead">${liveNoteHtml(j)}</div></div>
      <button class="refresh-btn share-btn" id="shareBtn"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg><span>Compartir</span></button>
    </div>
    <div class="j-legs" style="margin:4px 4px 12px">${legsSummary(j)}</div>
    <p class="hint bus-note" id="busNote"></p>
    <div class="card steps">${steps.join('')}</div>
    <p class="hint">Horario programado. Los tiempos reales pueden variar.</p>`);

  $('#shareBtn').onclick = () => shareJourney(res.query, j);
  // «Ver en el mapa» de la nota del bus (se reescribe cada 10 s; el clic se recoge en la nota): centra el mapa
  // en tu bus, que puede quedar fuera de la vista del recorrido. Con el panel ampliado, se reduce para verlo.
  $('#busNote').onclick = (e) => {
    const btn = e.target.closest('[data-showbus]');
    if (!btn) return;
    const ll = busSession?.buses.find((b) => b.hl && b.key === btn.dataset.showbus)?.marker?.getLatLng();
    if (!ll) return;
    if (sheetState() === 'full') setSheet('half');
    setTimeout(() => focusMap(ll, Math.max(map.getZoom(), 15)), 50);
  };
  if (ymd(q.time) === ymd(new Date())) startRouteBuses(j);

  // Tiempo real del primer autobús, si sale en la próxima hora y media.
  const first = j.legs[0];
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (ymd(q.time) === ymd(now) && first.dep - nowMin <= 90 && first.dep >= nowMin - 5) {
    const el = $('#liveFirst');
    const line = state.routes[first.route].s;
    el.innerHTML = '<span class="live-dot"></span>Consultando tiempo real…';
    fetchLive(S(first.fromStop).code).then((est) => {
      const mine = est.filter((e) => String(e.linea).trim().toUpperCase() === line.toUpperCase());
      if (!$('#liveFirst')) return;
      el.innerHTML = mine.length
        ? `<span class="live-dot"></span>Tiempo real: ${mine.slice(0, 3).map((e) => `<b>${e.minutos <= 0 ? 'ya' : e.minutos + ' min'}</b>`).join(', ')} (${line} pasa ${mine[0].minutos <= 0 ? 'ahora' : 'a las ' + fmtTime(nowMin + mine[0].minutos)})`
        : first.fromPos === 0 // el bus empieza su recorrido en esta parada: el tiempo real no lo da hasta que sale
          ? `<span class="live-dot off"></span>La ${esc(line)} empieza su recorrido en esta parada. Aparecerá en el tiempo real cuando salga.`
          : `<span class="live-dot off"></span>Sin estimación en tiempo real para la ${esc(line)} ahora mismo`;
    }).catch(() => { if ($('#liveFirst')) el.textContent = 'Tiempo real no disponible'; });
  }
}

/* ---------- Elegir un punto en el mapa ---------- */
function startPick(field) {
  state.plan.pick = field;
  go('#/ruta/elegir');
}
function viewRutaElegir() {
  const field = state.plan.pick;
  if (!field) return go('#/ruta', { replace: true });
  setLayout('map');
  clearOverlay();
  const banner = document.createElement('div');
  banner.className = 'pick-banner';
  banner.id = 'pickBanner';
  banner.innerHTML = `<span>Toca el mapa o una parada para elegir el <b>${field === 'from' ? 'origen' : 'destino'}</b></span><button id="pickCancel">Cancelar</button>`;
  $('#main').appendChild(banner);
  $('#pickCancel').onclick = () => history.back();
}
function pickPoint(p) {
  const field = state.plan.pick;
  if (!field) return false;
  state.plan[field] = p;
  state.plan.pick = null;
  state.plan.result = null;
  history.back(); // vuelve al formulario (#/ruta)
  return true;
}
function onMapClickForPick(e) {
  if (!state.plan.pick || state.view !== 'ruta/elegir') return;
  const { lat, lng } = e.latlng;
  pickPoint({ type: 'point', lat, lon: lng, label: nearestStopName(lat, lng) });
}
function planFromStop(code, field) {
  const s = state.stopByCode.get(code);
  if (!s) return;
  state.plan[field] = { type: 'stop', code: s.code, lat: s.lat, lon: s.lon, label: stopLabel(s) };
  if (field === 'to' && (!state.plan.from || state.plan.from.code === code)) state.plan.from = { type: 'loc', label: 'Tu ubicación' };
  state.plan.result = null;
  go('#/ruta');
}


/* ======================================================================
 * Compartir una ruta
 * El enlace lleva origen, destino, hora y una "firma" de la opción (líneas, paradas de
 * subida y horas). Quien lo abre recalcula la ruta en su móvil y va a esa misma opción.
 * ====================================================================== */
function journeySig(j) {
  return j.legs.filter((l) => l.type === 'bus')
    .map((l) => `${state.routes[l.route].s}@${state.stops[l.fromStop].code}@${l.dep}`).join('|');
}
// "Tu ubicación" no significa nada para quien recibe el enlace: se describe el sitio.
function shareLabel(pt) {
  return pt.type === 'loc' ? nearestStopName(pt.lat, pt.lon).replace(/^Junto a/, 'Cerca de') : pt.label;
}
function shareUrl(q, j) {
  const pt = (x) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
  const t = new Date(q.time);
  // "Salir ahora" y "Salir a las…" se comparten como "salir a" la hora de esta opción.
  if (q.mode !== 'arr') t.setHours(0, j.leave, 0, 0);
  const p = new URLSearchParams({
    o: pt(q.from), on: shareLabel(q.from), d: pt(q.to), dn: shareLabel(q.to),
    m: q.mode === 'arr' ? 'arr' : 'dep', t: toLocalInput(t), k: journeySig(j),
  });
  return `${location.origin}${location.pathname}#/compartida?${p}`;
}
function shareText(q, j) {
  const S = (si) => state.stops[si];
  const tr = j.buses - 1;
  const today = ymd(q.time) === ymd(new Date());
  const day = today ? '' : `${q.time.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} · `;
  const lines = [
    `🚌 De ${shareLabel(q.from)} a ${shareLabel(q.to)}`,
    `${day}Salida ${fmtTime(j.leave)} · llegada ${fmtTime(j.arrive)} (${fmtDur(j.arrive - j.leave)}, ${tr === 0 ? 'directo' : tr === 1 ? '1 transbordo' : tr + ' transbordos'})`,
    '',
  ];
  if (j.accessWalk) lines.push(`🚶 ${j.accessWalk} min hasta ${S(j.legs[0].fromStop).name}`);
  for (const l of j.legs) {
    if (l.type === 'walk') { lines.push(`🚶 ${l.min} min hasta ${S(l.toStop).name}`); continue; }
    const r = state.routes[l.route];
    lines.push(`🚌 ${r.s} (dir. ${state.schedule.headsigns[l.hs] || r.l}) a las ${fmtTime(l.dep)} en ${S(l.fromStop).name} (Nº ${S(l.fromStop).code}) → baja en ${S(l.toStop).name} a las ${fmtTime(l.arr)}`);
  }
  if (j.egressWalk) lines.push(`🚶 ${j.egressWalk} min hasta el destino`);
  return lines.join('\n');
}
async function shareJourney(q, j) {
  const url = shareUrl(q, j);
  const text = shareText(q, j);
  if (navigator.share) {
    try { await navigator.share({ title: 'Ruta en bus · Vigo Bus', text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; /* si falla, se copia */ }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n\n${url}`);
    toast('Ruta copiada: pégala donde quieras');
  } catch {
    window.prompt('Copia este enlace:', url);
  }
}

/* Abrir un enlace compartido (#/compartida?o=…&d=…&m=…&t=…&k=…) */
async function viewCompartida(qs) {
  const p = new URLSearchParams(qs || '');
  const parsePt = (v, label) => {
    const [lat, lon] = String(v || '').split(',').map(Number);
    return isFinite(lat) && isFinite(lon) ? { type: 'point', lat, lon, label: label || 'Punto en el mapa' } : null;
  };
  const from = parsePt(p.get('o'), p.get('on')), to = parsePt(p.get('d'), p.get('dn'));
  if (!from || !to) { toast('El enlace de la ruta no es válido'); return go('#/ruta', { replace: true }); }
  const mode = p.get('m') === 'arr' ? 'arr' : 'dep';
  let time = new Date(p.get('t'));
  let moved = false;
  if (isNaN(time)) time = new Date();
  else if (ymd(time) < ymd(new Date())) {
    // Enlace de un día ya pasado: misma hora, hoy.
    const now = new Date();
    time.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
    moved = true;
  }
  setLayout('panel');
  clearOverlay();
  setPanel(`<h2>Ruta compartida</h2><p class="hint">De ${esc(from.label)} a ${esc(to.label)}</p><div class="spinner"></div>`);
  const view = state.view;
  Object.assign(state.plan, { from, to, mode, time, result: null, pick: null });
  try {
    // Sin «Sin transbordos»: la ruta compartida puede tener transbordo y hay que encontrarla.
    const query = { from, to, mode, time, lessWalk: !!state.plan.lessWalk, direct: false, shared: true };
    const res = await planTrips(query);
    res.query = query;
    state.plan.result = res;
    if (state.view !== view) return;
    const i = moved ? -1 : res.journeys.findIndex((j) => journeySig(j) === p.get('k'));
    if (moved) toast('La ruta compartida era de otro día: estas son las opciones de hoy a esa hora');
    else if (i < 0) toast('Esa opción ya no aparece; estas son las rutas a esa hora');
    go(i >= 0 ? `#/ruta/${i}` : '#/ruta', { replace: true });
  } catch {
    if (state.view === view) setPanel(`<h2>Ruta compartida</h2><div class="card"><div class="empty">No se pudo calcular la ruta.</div></div>`);
  }
}


/* ======================================================================
 * Lugares guardados ("Casa", "Trabajo"…) y búsquedas recientes
 * ====================================================================== */
const PLACES_KEY = 'vigobus.places', RECENT_KEY = 'vigobus.recent';
const getPlaces = () => lsGet(PLACES_KEY, []);
const setPlaces = (v) => lsSet(PLACES_KEY, v);
/* Tipo de lugar según su nombre: icono y color del círculo (naranja casa, marrón trabajo…). */
const PLACE_COLORS = { home: '#e03131', work: '#9c6b30', study: '#1c7ed6', gym: '#7048e8', star: '#d9a400' };
function placeKind(name) {
  const n = norm(name);
  if (/^(casa|home|mi casa)/.test(n)) return 'home';
  if (/trabajo|oficina|traballo|curro/.test(n)) return 'work';
  if (/\b(cole|colegio|instituto|uni|universidad|facultad|escola|escuela)\b/.test(n)) return 'study'; // palabras enteras: «Comunidad» no
  if (/(gimnasio|gym)/.test(n)) return 'gym';
  return 'star';
}
const placeColor = (name) => PLACE_COLORS[placeKind(name)];
// Icono del lugar en un círculo de color suave (sm: pequeño, para botones y textos).
const placeIcon = (name, sm = false) => `<span class="pic${sm ? ' sm' : ''}" style="--c:${placeColor(name)}">${icon(placeKind(name))}</span>`;
const placePoint = (pl) => (pl.code ? { type: 'stop', code: pl.code, lat: pl.lat, lon: pl.lon, label: pl.name }
  : { type: 'point', lat: pl.lat, lon: pl.lon, label: pl.name });

/* Guarda un punto con nombre. Devuelve true si se guardó. */
/* Lugar guardado en ese punto (a menos de 25 m), si lo hay. */
function savedPlaceAt(lat, lon) {
  return getPlaces().find((p) => distM([p.lat, p.lon], [lat, lon]) < 25) || null;
}
function savePlace(pt, suggested, givenName) {
  if (!pt || pt.type === 'loc' || !isFinite(pt.lat)) return false;
  const name = (givenName || window.prompt('Nombre del lugar (por ejemplo: Casa, Trabajo):', suggested || '') || '').trim();
  if (!name) return false;
  const list = getPlaces().filter((p) => norm(p.name) !== norm(name)); // mismo nombre: se sustituye
  list.push({ name, label: pt.label, lat: pt.lat, lon: pt.lon, code: pt.code || null });
  setPlaces(list);
  toast(`Guardado como «${name}»`);
  return true;
}
function removePlace(name) {
  setPlaces(getPlaces().filter((p) => p.name !== name));
}

/* t = cuándo se buscó (Inicio muestra la última durante 12 h); atPlace = lugar guardado junto al que
   estabas si el origen era «Tu ubicación» (para calcular la vuelta). */
// Una búsqueda reciente con el mismo origen y destino («Tu ubicación desde Tu ubicación») no sirve.
const recentKey = (p) => (p.type === 'loc' ? 'loc' : `${(+p.lat).toFixed(4)},${(+p.lon).toFixed(4)}`);
const validRecent = (r) => r && r.from && r.to && recentKey(r.from) !== recentKey(r.to);
function cleanRecent() {
  const all = lsGet(RECENT_KEY, []), ok = all.filter(validRecent);
  if (ok.length !== all.length) lsSet(RECENT_KEY, ok);
  return ok;
}
function addRecent(from, to, fromPos) {
  if (!from || !to) return;
  const strip = (p) => (p.type === 'loc' ? { type: 'loc', label: 'Tu ubicación' } : { type: p.type, code: p.code || null, lat: p.lat, lon: p.lon, label: p.label });
  const item = { from: strip(from), to: strip(to), t: Date.now() };
  if (!validRecent(item)) return; // mismo origen y destino: no se guarda
  // No se guarda la ubicación: solo el nombre del lugar guardado junto al que estabas, si lo hay.
  if (from.type === 'loc' && fromPos && isFinite(fromPos.lat)) {
    const pl = getPlaces().find((q) => distM([q.lat, q.lon], [fromPos.lat, fromPos.lon]) < 250);
    if (pl) item.atPlace = pl.name;
  }
  const k = recentKey(item.from) + '>' + recentKey(item.to);
  const list = lsGet(RECENT_KEY, []).filter((r) => recentKey(r.from) + '>' + recentKey(r.to) !== k);
  list.unshift(item);
  lsSet(RECENT_KEY, list.slice(0, 6));
}

/* Atajos bajo el formulario: lugares guardados, guardar destino y recientes. */
function renderPlanExtras() {
  const box = $('#pfExtras');
  if (!box) return;
  const P = state.plan;
  const places = getPlaces();
  const recent = cleanRecent();
  const toSaved = P.to && places.some((pl) => Math.abs(pl.lat - P.to.lat) < 1e-5 && Math.abs(pl.lon - P.to.lon) < 1e-5);
  let html = '';
  if (places.length) {
    html += `<div class="place-chips">${places.map((pl, i) => `<button data-place="${i}">${placeIcon(pl.name, true)} ${esc(pl.name)}</button>`).join('')}</div>`;
  }
  if (P.to && P.to.type !== 'loc' && !toSaved) {
    html += `<button class="link-btn" id="pfSaveTo">☆ Guardar «${esc(P.to.label)}» como lugar</button>`;
  }
  if (recent.length) {
    // Con origen y destino ya puestos, Recientes se pliega para que las rutas se vean sin desplazar.
    const rows = `<div class="card list">${recent.map((r, i) => `<button class="row" data-recent="${i}">
      <span class="addr-pin">${icon('history')}</span><span class="grow"><span class="title">${esc(r.to.label)}</span><span class="sub">desde ${esc(r.from.label)}</span></span></button>`).join('')}</div>`;
    html += P.from && P.to
      ? `<details class="rec-fold"><summary>${icon('history')}<span>Recientes (${recent.length})</span><span class="chev" aria-hidden="true">▾</span></summary>${rows}</details>`
      : `<h3>Recientes</h3>${rows}`;
  }
  if (!places.length && !P.result) {
    html += `<p class="hint">Consejo: guarda tus sitios habituales (Casa, Trabajo…) para calcular la ruta con un toque.</p>`;
  }
  box.innerHTML = html;
  box.querySelectorAll('[data-place]').forEach((b) => (b.onclick = () => {
    const pl = places[+b.dataset.place];
    P.to = placePoint(pl);
    if (!P.from || (P.from.lat === pl.lat && P.from.lon === pl.lon)) P.from = { type: 'loc', label: 'Tu ubicación' };
    P.result = null;
    viewRuta(); if (P.mode !== 'now') runPlan(); // con 'salir ahora' viewRuta ya busca
  }));
  box.querySelectorAll('[data-recent]').forEach((b) => (b.onclick = () => {
    const r = recent[+b.dataset.recent];
    P.from = r.from; P.to = r.to; P.result = null;
    viewRuta(); if (P.mode !== 'now') runPlan(); // con 'salir ahora' viewRuta ya busca
  }));
  $('#pfSaveTo')?.addEventListener('click', () => { if (savePlace(P.to)) renderPlanExtras(); });
}


/* ======================================================================
 * Ir andando: el camino por las calles (servicio de rutas a pie de FOSSGIS,
 * sobre OpenStreetMap). Si no responde, se dibuja la línea recta.
 * ====================================================================== */
const FOOT_ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
async function viewRutaAPie() {
  const res = state.plan.result;
  if (!res) return go('#/ruta', { replace: true });
  const q = res.query;
  setLayout('split');
  clearOverlay();
  hideAllStops();
  const A = [q.from.lat, q.from.lon], B = [q.to.lat, q.to.lon];
  L.circleMarker(A, { radius: 8, weight: 3, color: '#fff', fillColor: '#138a4b', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  L.circleMarker(B, { radius: 8, weight: 3, color: '#fff', fillColor: '#e53935', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  const now = new Date();
  const T = q.time.getHours() * 60 + q.time.getMinutes();
  const p = setPanel(`<div class="j-detail-head"><div><div class="j-times big"><b>${icon('walk')} Ir andando</b></div>
    <div class="sub" id="walkInfo">Buscando el camino…</div></div></div>
    <div class="card steps"><div class="step"><span class="st-time" id="wStart"></span><span class="st-dot from"></span><div class="st-body"><b>Sal de ${esc(q.from.label)}</b></div></div>
    <div class="step walk"><span class="st-time"></span><span class="st-line walk"></span><div class="st-body" id="wMid">${icon('walk')} Camina hasta el destino</div></div>
    <div class="step"><span class="st-time" id="wEnd"></span><span class="st-dot to"></span><div class="st-body"><b>Llegas a ${esc(q.to.label)}</b></div></div></div>
    <p class="hint" id="walkSrc"></p>`);
  const view = state.view;
  const show = (pts, meters, minutes, routed) => {
    if (state.view !== view) return;
    const start = q.mode === 'arr' ? T - minutes : q.mode === 'now' ? now.getHours() * 60 + now.getMinutes() : T;
    L.polyline(pts, { color: '#fff', weight: 8, opacity: 0.9, interactive: false }).addTo(lineLayer);
    L.polyline(pts, { color: '#1a73e8', weight: 5, dashArray: routed ? null : '2 8', lineCap: 'round', interactive: false }).addTo(lineLayer);
    addDirectionArrows(pts, '#1a73e8');
    fitMap(L.latLngBounds(pts), 30);
    $('#walkInfo').textContent = `${fmtDur(minutes)} · ${meters < 1000 ? Math.round(meters / 10) * 10 + ' m' : (meters / 1000).toFixed(1) + ' km'}`;
    $('#wStart').textContent = fmtTime(start);
    $('#wEnd').textContent = fmtTime(start + minutes);
    $('#wMid').innerHTML = `${icon('walk')} Camina ${fmtDur(minutes)} hasta el destino`;
    $('#walkSrc').textContent = routed
      ? 'Camino a pie calculado con OpenStreetMap (servicio de rutas de FOSSGIS).'
      : 'No se pudo calcular el camino por las calles: se muestra la línea recta y un tiempo aproximado.';
  };
  try {
    const url = `${FOOT_ROUTER}${q.from.lon},${q.from.lat};${q.to.lon},${q.to.lat}?overview=full&geometries=polyline`;
    const r = await (await fetch(url)).json();
    const route = r.routes && r.routes[0];
    if (r.code !== 'Ok' || !route) throw new Error(r.code);
    show(decodePolyline(route.geometry), route.distance, Math.max(1, Math.round(route.duration / 60)), true);
  } catch {
    show([A, B], res.walkDist, res.walkOnly, false);
  }
}


/* ======================================================================
 * Rutas con tiempo real ("salir ahora")
 * Para cada opción se busca en el tiempo real el primer autobús (misma línea, hora
 * cercana a la programada). Con su retraso se recalcula la llegada, se avisa si se
 * pierde el transbordo o si ya no da tiempo a llegar a la parada, y se reordena.
 * ====================================================================== */
async function applyLiveToResults(res) {
  const list = res.journeys;
  if (!list.length) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const stops = [...new Set(list.map((j) => j.legs[0].fromStop))].slice(0, 8);
  const live = new Map();
  await Promise.all(stops.map(async (si) => {
    try {
      const est = await Promise.race([fetchLive(state.stops[si].code), new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), 5000))]);
      live.set(si, est);
    } catch { /* sin tiempo real para esa parada */ }
  }));
  if (!live.size) return false;
  for (const j of list) {
    const first = j.legs[0];
    const est = live.get(first.fromStop);
    if (!est) continue;
    const line = state.routes[first.route].s.toUpperCase();
    // Estimación de esa línea más parecida a la hora programada (de 3 min antes a 25 después)
    let best = null;
    for (const e of est) {
      if (String(e.linea).trim().toUpperCase() !== line) continue;
      const t = nowMin + e.minutos;
      const d = t - first.dep;
      if (d < -3 || d > 25) continue;
      if (!best || Math.abs(d) < Math.abs(best.d)) best = { t, d };
    }
    if (!best) { j.live = { found: false }; continue; }
    const delay = best.d;
    let t = first.arr + delay, risk = false;
    for (const l of j.legs.slice(1)) {
      if (l.type === 'walk') { t += l.min; continue; }
      if (t + PLAN.MIN_TRANSFER_MIN > l.dep) risk = true; // no llega al siguiente bus
      t = Math.max(t, l.arr);
    }
    j.live = { found: true, delay, busAt: best.t, missStop: best.t - j.accessWalk < nowMin, risk, arrive: t + j.egressWalk };
  }
  // Reordenar por la llegada estimada (las muy justas se avisan, pero no se mueven:
  // quizá la persona sí llega a tiempo). Con «Caminar lo mínimo» manda lo que se anda, como en planTrips.
  const key = (j) => (j.live?.found ? j.live.arrive : j.arrive);
  list.sort(res.query?.lessWalk
    ? (a, b) => a.walk - b.walk || key(a) - key(b) || a.buses - b.buses
    : (a, b) => key(a) - key(b));
  return true;
}

function liveNoteHtml(j) {
  const L = j.live;
  if (!L) return '';
  if (!L.found) {
    const f = j.legs[0];
    return f.fromPos === 0 // empieza su recorrido en tu parada: el tiempo real no lo da hasta que sale
      ? `<div class="live-note muted">El ${esc(state.routes[f.route].s)} empieza en tu parada: sale a las ${fmtTime(f.dep)}</div>`
      : '<div class="live-note muted">Sin tiempo real para este autobús</div>';
  }
  const line = state.routes[j.legs[0].route].s;
  const parts = [];
  if (L.missStop) parts.push(`<div class="live-note tight">${icon('alert')} Muy justo: el ${esc(line)} pasa a las ${fmtTime(L.busAt)} y hasta la parada hay ${j.accessWalk} min andando</div>`);
  if (L.missStop) { /* ya avisado arriba */ } else if (L.delay > 1) parts.push(`<div class="live-note warn"><span class="live-dot"></span>${esc(line)} con ${L.delay} min de retraso · llegada ~${fmtTime(L.arrive)}</div>`);
  else if (L.delay < -1) parts.push(`<div class="live-note warn"><span class="live-dot"></span>${esc(line)} ${-L.delay} min adelantado: pasa a las ${fmtTime(L.busAt)}</div>`);
  else parts.push(`<div class="live-note ok"><span class="live-dot"></span>${esc(line)} a su hora</div>`);
  if (L.risk && !L.missStop) parts.push(`<div class="live-note bad">${icon('alert')} Con el retraso puedes perder el transbordo</div>`);
  return parts.join('');
}
