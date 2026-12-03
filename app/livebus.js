/* Vigo Bus — autobuses en el mapa (posición ESTIMADA).
 *
 * No hay GPS público. La API de tiempo real da, por parada, los minutos y los METROS POR EL
 * RECORRIDO que le faltan a cada bus. Situando cada parada sobre el trazado de la línea, la
 * posición del bus es «distancia de la parada − metros». Varias paradas dan varias
 * observaciones del mismo bus, que se agrupan. Se consulta cada 10 s y, entre consultas, el
 * bus avanza suavemente según su velocidad estimada.
 *
 * Se muestra solo: al ver una línea (sus buses en ese sentido), en el detalle de una ruta (los
 * que vienen a tu parada de subida, destacando el tuyo) y en una parada (el más próximo de cada
 * línea). Usa globales de app.js / planner.js.
 */
'use strict';

const LIVEBUS = {
  POLL_MS: 10000,      // consulta al tiempo real
  TICK_MS: 500,        // animación (2 veces por segundo: se desliza y gasta la mitad que a 4; ver doc 05)
  CATCHUP_S: 4.5,      // un salto adelante se recorre en este tiempo, a velocidad constante
  MAX_STOPS: 14,       // paradas consultadas por línea (para no saturar la API)
  CLUSTER_M: 250,      // observaciones a menos de esto = mismo bus
  DEFAULT_SPEED: 5,    // m/s (~18 km/h) si aún no se conoce
  MAX_AHEAD_M: 800,    // lo máximo que se adelanta la estimación entre datos nuevos
  HOLD_M: 350,         // dato nuevo algo por detrás de lo dibujado: el bus espera, no retrocede
};
// OJO: la API de tiempo real solo cambia sus datos ~1 vez por minuto (medido: todas las paradas a la
// vez, cada ~62 s). Entre medias devuelve lo mismo: un dato repetido NO es una observación nueva.

let busLayer = null;
let busSession = null; // { kind, timer, tick, tracks:Map, buses:[] }

/* ---------- Geometría del recorrido ---------- */
function makeTrack(pts, circular) {
  const ll = pts.map((p) => L.latLng(p));
  const cum = [0];
  for (let i = 1; i < ll.length; i++) cum.push(cum[i - 1] + ll[i - 1].distanceTo(ll[i]));
  return { ll, cum, len: cum[cum.length - 1], circular };
}
function pointAt(tr, d) {
  if (tr.circular) d = ((d % tr.len) + tr.len) % tr.len;
  d = Math.max(0, Math.min(tr.len, d));
  let lo = 0, hi = tr.cum.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (tr.cum[m] <= d) lo = m; else hi = m; }
  const seg = tr.cum[hi] - tr.cum[lo] || 1, t = (d - tr.cum[lo]) / seg;
  const a = tr.ll[lo], b = tr.ll[hi];
  return L.latLng(a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t);
}
/* Sitúa las paradas sobre el trazado, en orden (proyección sobre segmentos, avanzando). */
function projectStops(tr, codes) {
  const out = [];
  let from = 0;
  const k = Math.cos((tr.ll[0].lat * Math.PI) / 180);
  for (const c of codes) {
    const s = state.stopByCode.get(c);
    if (!s) { out.push(null); continue; }
    let best = null;
    for (let i = from; i < tr.ll.length - 1; i++) {
      const a = tr.ll[i], b = tr.ll[i + 1];
      const ax = a.lng * k, ay = a.lat, bx = b.lng * k, by = b.lat, px = s.lon * k, py = s.lat;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
      const dist = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * 111320;
      if (!best || dist < best.dist) best = { i, dist, along: tr.cum[i] + t * (tr.cum[i + 1] - tr.cum[i]) };
      else if (best.dist < 40 && dist > best.dist + 60) break; // ya pasamos la parada
    }
    if (best) { from = best.i; out.push(best.along); } else out.push(null);
  }
  return out;
}

/* ---------- Marcadores y animación ---------- */
function busIcon(label, color, highlight) {
  return L.divIcon({
    className: 'bus-mk-wrap',
    html: `<div class="bus-mk ${highlight ? 'hl' : ''}" style="--lc:${esc(color)}"><span aria-hidden="true">🚌</span><b>${esc(label)}</b></div>`,
    iconSize: [0, 0],
  });
}
function stopLiveBuses() {
  if (!busSession) return;
  clearInterval(busSession.timer);
  clearInterval(busSession.tick);
  busSession = null;
  busLayer?.clearLayers();
}
function startSession(kind, poll) {
  stopLiveBuses();
  if (!busLayer) busLayer = L.layerGroup().addTo(map);
  busLayer.clearLayers();
  if (!map.hasLayer(busLayer)) busLayer.addTo(map);
  const sess = { kind, buses: [], view: state.view };
  busSession = sess;
  const run = () => { if (!document.hidden && busSession === sess && state.view === sess.view) poll(sess); };
  run();
  sess.timer = setInterval(run, LIVEBUS.POLL_MS);
  sess.tick = setInterval(() => animate(sess), LIVEBUS.TICK_MS);
  return sess;
}
/* Posición mostrada = último dato nuevo + avance estimado desde entonces (con tope), suavizada y
   SIN RETROCESOS: si la estimación queda un poco por detrás, el bus espera hasta que lo alcance. */
function animate(sess) {
  if (busSession !== sess || document.hidden) return; // en segundo plano no se dibuja: ahorra batería
  const now = Date.now();
  for (const b of sess.buses) {
    const ahead = Math.min(LIVEBUS.MAX_AHEAD_M, (0.9 * b.speed * (now - b.tObs)) / 1000);
    const limit = b.stopAt != null ? b.stopAt : Infinity; // no pasar de la parada a la que llega
    const desired = Math.min(b.obs + ahead, limit);
    const dt = LIVEBUS.TICK_MS / 1000;
    if (b.shown == null) b.shown = desired;
    else if (desired > b.shown) {
      // Hacia delante a velocidad constante: a su ritmo normal o, si el dato nuevo lo dejó atrás,
      // lo bastante rápido para alcanzarlo en ~4,5 s (se desliza, no salta).
      const gap = desired - b.shown;
      if (gap > 60 && (!b.catchRate || gap / b.catchRate > LIVEBUS.CATCHUP_S + 1.5)) b.catchRate = gap / LIVEBUS.CATCHUP_S;
      const rate = Math.max(b.speed * 1.2, b.catchRate || 0);
      b.shown = Math.min(desired, b.shown + rate * dt);
      if (desired - b.shown < 5) b.catchRate = 0;
    } else if (b.shown - desired > LIVEBUS.HOLD_M) b.shown += (desired - b.shown) * 0.03; // error grande: corrige despacio
    // si no, se queda quieto (como en un semáforo) hasta que la estimación lo alcance
    const ll = pointAt(b.track, b.shown);
    if (!b.marker) b.marker = L.marker(ll, { icon: busIcon(b.label, b.color, b.hl), interactive: false, keyboard: false, zIndexOffset: 900 }).addTo(busLayer);
    else b.marker.setLatLng(ll);
  }
}
/* Actualiza la lista de buses con observaciones nuevas, conservando identidad y velocidad.
   Emparejamiento global: primero los pares dato↔bus más cercanos a donde se DIBUJA el bus ahora
   (así un bus nuevo que aparece detrás no le «roba» la posición al de delante). */
function mergeBuses(sess, found) {
  const now = Date.now();
  const pairs = [];
  found.forEach((f, fi) => sess.buses.forEach((b, bi) => {
    if (b.key !== f.key) return;
    const ref = b.shown ?? b.obs;
    const d = f.pos - ref;
    if (d > -LIVEBUS.HOLD_M - 150 && d < 900) pairs.push({ fi, bi, cost: Math.abs(d) });
  }));
  pairs.sort((a, b) => a.cost - b.cost);
  const fUsed = new Map(), bUsed = new Set();
  for (const p of pairs) if (!fUsed.has(p.fi) && !bUsed.has(p.bi)) { fUsed.set(p.fi, p.bi); bUsed.add(p.bi); }
  const next = [];
  found.forEach((f, fi) => {
    const prev = fUsed.has(fi) ? sess.buses[fUsed.get(fi)] : null;
    if (prev) {
      const changed = Math.abs(f.pos - prev.obs) > 5; // ¿dato nuevo o el mismo de la consulta anterior?
      if (changed) {
        const dt = (now - prev.tObs) / 1000;
        const v = dt > 20 ? (f.pos - prev.obs) / dt : null; // velocidad real entre dos datos nuevos
        let sp = prev.speed;
        if (v != null && v >= 0 && v < 20) sp = sp * 0.4 + v * 0.6;
        if (f.speed != null) sp = sp * 0.5 + f.speed * 0.5;
        prev.speed = Math.max(1, Math.min(15, sp));
        prev.obs = f.pos; prev.tObs = now;
      }
      prev.id ??= Math.random();
      Object.assign(prev, { stopAt: f.stopAt ?? null, hl: f.hl, label: f.label, color: f.color });
      prev.marker?.setIcon(busIcon(prev.label, prev.color, prev.hl));
      next.push(prev);
    } else {
      next.push({ ...f, id: Math.random(), obs: f.pos, tObs: now, speed: f.speed ?? LIVEBUS.DEFAULT_SPEED, shown: null, marker: null });
    }
  });
  for (const b of sess.buses) if (!next.includes(b)) b.marker?.remove();
  sess.buses = next;
  animate(sess);
}
/* Agrupa observaciones (posiciones por el recorrido) en autobuses. */
function clusterPositions(list) {
  list.sort((a, b) => a.pos - b.pos);
  const groups = [];
  for (const o of list) {
    const g = groups[groups.length - 1];
    if (g && o.pos - g.last <= LIVEBUS.CLUSTER_M) { g.items.push(o); g.last = o.pos; }
    else groups.push({ items: [o], last: o.pos });
  }
  // Posición del grupo: la mediana; minutos: el mínimo
  return groups.map((g) => {
    const ps = g.items.map((o) => o.pos).sort((a, b) => a - b);
    return { pos: ps[Math.floor(ps.length / 2)], items: g.items };
  });
}
/* Velocidad del bus según la parada más cercana por delante: metros / minutos (2–15 m/s). */
function speedFrom(items) {
  const near = items.filter((o) => o.min > 0 && o.metros > 0).sort((a, b) => a.metros - b.metros)[0];
  return near ? Math.max(2, Math.min(15, near.metros / (near.min * 60))) : undefined;
}
const sameLine = (a, b) => String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
function sampleIndexes(n, max) {
  if (n <= max) return [...Array(n).keys()];
  const step = (n - 1) / (max - 1);
  return [...new Set(Array.from({ length: max }, (_, i) => Math.round(i * step)))];
}

/* ---------- 1) Una línea: sus buses en el sentido elegido ---------- */
function startLineBuses(ri, variant, pts) {
  const r = state.routes[ri];
  const circular = variant.st[0] === variant.st[variant.st.length - 1] || L.latLng(pts[0]).distanceTo(L.latLng(pts[pts.length - 1])) < 300;
  const track = makeTrack(pts, circular);
  const along = projectStops(track, variant.st);
  const idx = sampleIndexes(variant.st.length, LIVEBUS.MAX_STOPS).filter((i) => along[i] != null);
  startSession('linea', async (sess) => {
    const obs = [];
    await Promise.all(idx.map(async (i) => {
      try {
        const est = await fetchLive(variant.st[i]);
        for (const e of est) {
          if (!sameLine(e.linea, r.s) || e.metros == null) continue;
          let pos = along[i] - e.metros;
          if (pos < 0) { if (!track.circular) continue; pos += track.len; } // aún no ha entrado en este sentido
          obs.push({ pos, min: e.minutos, metros: e.metros });
        }
      } catch { /* parada sin datos */ }
    }));
    if (busSession !== sess) return;
    if (track.circular) obs.forEach((o) => { o.pos = ((o.pos % track.len) + track.len) % track.len; });
    let groups = clusterPositions(obs);
    // En una línea circular, el final y el principio del recorrido son contiguos: mismo bus
    if (track.circular && groups.length > 1 && groups[0].pos + track.len - groups[groups.length - 1].pos <= LIVEBUS.CLUSTER_M) {
      groups[0].items.push(...groups.pop().items);
    }
    const found = groups.map((g) => ({ key: `l${ri}`, track, pos: g.pos, speed: speedFrom(g.items), label: r.s, color: r.c, hl: false }));
    mergeBuses(sess, found);
    const note = document.getElementById('busNote');
    if (note) note.innerHTML = icon('bus') + ' ' + (found.length
      ? `${found.length} ${found.length === 1 ? 'autobús' : 'autobuses'} en este sentido · posición aproximada, se actualiza cada 10 s`
      : 'Ahora no hay autobuses de esta línea en este sentido (o no hay datos)');
  });
}

/* ---------- 2) Detalle de ruta: buses que vienen a tu parada de subida ---------- */
function startRouteBuses(j) {
  const leg = j.legs.find((l) => l.type === 'bus');
  if (!leg || !plannerData) return;
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  // Desde 60 min antes de subir hasta poco después de la hora de bajada (el bus puede ir con retraso).
  if (leg.dep - nowMin > 60 || nowMin > leg.arr + 5) return;
  const pat = plannerData.patterns[leg.pi];
  const r = state.routes[pat.route];
  const enc = plannerData.shapes[pat.shape];
  if (!enc) return;
  const codes = Array.from(pat.stops, (si) => state.stops[si].code);
  const track = makeTrack(decodePolyline(enc), false);
  const along = projectStops(track, codes);
  const boardAlong = along[leg.fromPos];
  const alightAlong = along[leg.toPos] ?? boardAlong;
  if (boardAlong == null) return;
  // Paradas anteriores a la de subida (por ahí vienen los buses) y la propia parada
  const before = [];
  for (let i = leg.fromPos; i >= 0 && before.length < 8; i -= 2) if (along[i] != null) before.push(i);
  // Paradas después de la de subida, hasta la de bajada (siempre incluida): ven el bus ya en marcha.
  // Hacen falta cuando el bus empieza su recorrido en tu parada (ahí el tiempo real no lo da) y para
  // seguirlo una vez montado. Como mucho 6.
  const after = [];
  const span = leg.toPos - leg.fromPos, step = Math.max(1, Math.ceil(span / 6));
  for (let i = leg.toPos; i > leg.fromPos && after.length < 6; i -= step) if (along[i] != null) after.push(i);
  startSession('ruta', async (sess) => {
    const t = new Date(), mins = t.getHours() * 60 + t.getMinutes();
    const boarding = mins >= leg.dep - 2; // ya es la hora de subir: interesa el bus que acaba de pasar
    const obs = [];
    let early = false; // el tiempo real lo sitúa antes del principio de este viaje: está acabando el anterior
    await Promise.all([...before, ...(boarding ? after : [])].map(async (i) => {
      try {
        const est = await fetchLive(codes[i]);
        for (const e of est) {
          if (!sameLine(e.linea, r.s) || e.metros == null) continue;
          const pos = along[i] - e.metros;
          if (pos >= 0 && pos <= (boarding ? alightAlong : boardAlong)) obs.push({ pos, min: e.minutos, metros: e.metros });
          else if (pos < 0) early = true;
        }
      } catch { /* sin datos */ }
    }));
    if (busSession !== sess) return;
    const groups = clusterPositions(obs);
    const coming = groups.filter((g) => g.pos <= boardAlong).sort((a, b) => b.pos - a.pos); // el más cercano a tu parada, primero
    // Ya pasado tu parada: solo el que pudo salir de ella a su hora o después (≈ 500 m por minuto desde la
    // hora de subida); uno más adelantado es el viaje anterior. El más retrasado de esos es el tuyo.
    const gone = groups.filter((g) => g.pos > boardAlong && g.pos - boardAlong <= Math.max(1, mins - leg.dep + 1) * 500)
      .sort((a, b) => a.pos - b.pos);
    const mine = gone[0] || coming[0];
    const found = [...coming, ...gone.slice(0, 1)].map((g) => ({ key: `r${leg.pi}`, track, pos: g.pos, speed: speedFrom(g.items),
      stopAt: g.pos > boardAlong ? alightAlong : boardAlong, label: r.s, color: r.c, hl: g === mine }));
    mergeBuses(sess, found);
    const note = document.getElementById('busNote');
    if (mine && mine === gone[0]) {
      // Ya en marcha después de tu parada: solo el bus en el mapa, sin textos (si vas montado, sobran).
      if (note) note.innerHTML = '';
      document.getElementById('liveFirst')?.replaceChildren();
      document.querySelectorAll('#liveHead .live-note.muted').forEach((n) => n.remove());
    } else if (note) note.innerHTML = mine
      ? `${icon('bus')} Tu ${esc(r.s)} (destacado) está a unos ${Math.max(0, Math.round((boardAlong - mine.pos) / 10) * 10)} m de la parada · posición aproximada<button class="link-btn" data-showbus>${icon('pin')} Ver en el mapa</button>`
      : early ? `${icon('bus')} Tu ${esc(r.s)} está acabando su recorrido anterior; aparecerá en el mapa cuando empiece el tuyo.`
      : '';
  });
}

/* ---------- 3) Parada: el bus más próximo de cada línea ---------- */
// Para cada línea, la variante cuyo recorrido pasa por la parada (preferible la de ese destino)
const stopTrackCache = new Map();
function trackForStop(ri, code, ruta) {
  const r = state.routes[ri];
  const variants = r.d.filter((v) => v.p && v.st.includes(code));
  if (!variants.length) return null;
  const v = variants.find((x) => ruta && x.h && norm(x.h).includes(norm(ruta).slice(0, 8))) || variants[0];
  const key = `${ri}|${r.d.indexOf(v)}|${code}`;
  if (!stopTrackCache.has(key)) {
    const pts = decodePolyline(v.p);
    const track = makeTrack(pts, v.st[0] === v.st[v.st.length - 1]);
    const along = projectStops(track, v.st)[v.st.indexOf(code)];
    stopTrackCache.set(key, along == null ? null : { track, along });
  }
  return stopTrackCache.get(key);
}
/* Se llama con cada respuesta de tiempo real de la parada (cada 10 s). */
function updateStopBuses(s, est) {
  if (!busSession || busSession.kind !== 'parada' || busSession.code !== s.code) {
    stopLiveBuses();
    const sess = startSession('parada', () => {}); // las consultas las hace la vista de parada
    sess.code = s.code;
  }
  const seen = new Set(), found = [];
  for (const e of est) { // vienen ordenadas por minutos: el primero de cada línea es el más próximo
    const lineKey = String(e.linea).trim().toUpperCase();
    if (seen.has(lineKey) || e.metros == null) continue;
    const ri = s.routes.find((x) => sameLine(state.routes[x].s, e.linea));
    if (ri == null) continue;
    const t = trackForStop(ri, s.code, e.ruta);
    if (!t) continue;
    let pos = t.along - e.metros, stopAt = t.along;
    if (pos < 0) { if (!t.track.circular) continue; pos += t.track.len; stopAt += t.track.len; } // circular: vuelta anterior
    seen.add(lineKey);
    const speed = e.minutos > 0 ? Math.min(15, e.metros / (e.minutos * 60)) : LIVEBUS.DEFAULT_SPEED;
    found.push({ key: `p${ri}`, track: t.track, pos, speed, stopAt, label: state.routes[ri].s, color: state.routes[ri].c, hl: false });
  }
  mergeBuses(busSession, found);
}
