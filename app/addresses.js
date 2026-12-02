/* Vigo Bus — búsqueda de direcciones con el callejero del Concello de Vigo.
 * Entiende cosas como "urzaiz 12", "Rúa de Urzáiz, 12", "calle principe 5",
 * "avenida de castelao" o "gran via 150". Usa globales de app.js (norm, loadJSON…). */
'use strict';

// Tipos de vía: lo que puede escribir la persona -> cómo empieza en el callejero (normalizado).
const STREET_TYPES = {
  rua: 'rua', calle: 'rua', c: 'rua', r: 'rua',
  avenida: 'avenida', avda: 'avenida', av: 'avenida', avd: 'avenida',
  praza: 'praza', plaza: 'praza', pza: 'praza', pz: 'praza',
  camino: 'camino', cmno: 'camino', cno: 'camino',
  travesia: 'travesia', trva: 'travesia', trav: 'travesia',
  estrada: 'estrada', carretera: 'estrada', ctra: 'estrada',
  rolda: 'rolda', ronda: 'rolda', paseo: 'paseo', subida: 'subida', baixada: 'baixada', bajada: 'baixada',
  barrio: 'barrio', lugar: 'lugar', parque: 'parque', ruela: 'ruela', calexon: 'calexon', callejon: 'calexon',
};
const ADDR_STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'del', 'la', 'el', 'las', 'los', 'a', 'o', 'as', 'os', 'e', 'y', 'n', 'no', 'num', 'numero']);

let addrData = null, addrPromise = null;
function loadAddresses() {
  if (!addrPromise) {
    addrPromise = loadJSON('data/addresses.json').then((raw) => {
      const [lat0, lon0] = raw.base;
      addrData = raw.streets.map(([name, flat]) => {
        const n = norm(name).replace(/[^a-z0-9 ]+/g, ' ');
        const tokens = n.split(/\s+/).filter(Boolean);
        const nums = [];
        for (let i = 0; i < flat.length; i += 3) nums.push({ num: flat[i], lat: (flat[i + 1] + lat0) / 1e5, lon: (flat[i + 2] + lon0) / 1e5 });
        return { name, tokens, type: tokens[0], nums };
      });
      return addrData;
    }).catch((e) => { addrPromise = null; throw e; });
  }
  return addrPromise;
}

function parseAddressQuery(q) {
  let s = norm(q).replace(/n[ºo°]\s*(\d)/g, ' $1').replace(/[^a-z0-9 ]+/g, ' ').trim();
  let num = null;
  const m = s.match(/^(.*?)\s+(\d{1,4})\s*[a-z]?$/);
  if (m && /[a-z]/.test(m[1])) { s = m[1]; num = +m[2]; }
  const words = s.split(/\s+/).filter(Boolean);
  let type = null;
  const rest = [];
  words.forEach((w, i) => {
    if (i === 0 && STREET_TYPES[w] && words.length > 1) { type = STREET_TYPES[w]; return; }
    if (!ADDR_STOP.has(w)) rest.push(w);
  });
  return { words: rest, type, num };
}

/* Busca direcciones; devuelve [{ label, lat, lon, street, exact }] */
function searchAddresses(q, max = 5) {
  if (!addrData) return [];
  const { words, type, num } = parseAddressQuery(q);
  if (!words.length || words.join('').length < 3) return [];
  const scored = [];
  for (const st of addrData) {
    let score = 0, ok = true;
    for (const w of words) {
      const exact = st.tokens.includes(w);
      if (exact) score += 3;
      else if (st.tokens.some((t) => t.startsWith(w))) score += 1;
      else { ok = false; break; }
    }
    if (!ok) continue;
    if (type && st.type === type) score += 2;
    score -= st.tokens.length * 0.05; // a igualdad, nombres más cortos
    scored.push({ st, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map(({ st }) => resolveNumber(st, num));
}

function resolveNumber(st, num) {
  const numbered = st.nums.filter((p) => p.num > 0);
  if (num != null && numbered.length) {
    // Número exacto, o el más cercano del mismo lado de la calle (misma paridad).
    let best = numbered.find((p) => p.num === num);
    let exact = !!best;
    if (!best) {
      const same = numbered.filter((p) => p.num % 2 === num % 2);
      const pool = same.length ? same : numbered;
      best = pool.reduce((a, b) => (Math.abs(b.num - num) < Math.abs(a.num - num) ? b : a));
    }
    return {
      label: `${st.name}, ${best.num}`, note: exact ? '' : `No consta el ${num}; el más próximo`,
      lat: best.lat, lon: best.lon, street: st.name, exact,
    };
  }
  // Sin número: un punto central de la calle.
  const pts = numbered.length ? numbered : st.nums;
  const mid = pts[Math.floor(pts.length / 2)];
  return { label: st.name, note: numbered.length ? `${numbered.length} portales` : '', lat: mid.lat, lon: mid.lon, street: st.name, exact: true };
}

/* Dirección del callejero más cercana a un punto: { label, dist } o null. */
function nearestAddress(lat, lon) {
  if (!addrData) return null;
  const k = Math.cos((lat * Math.PI) / 180);
  let best = null, bd = Infinity;
  for (const st of addrData) for (const p of st.nums) {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * k) ** 2;
    if (d < bd) { bd = d; best = { st, p }; }
  }
  if (!best) return null;
  const dist = Math.sqrt(bd) * 111320;
  return { label: best.p.num ? `${best.st.name}, ${best.p.num}` : best.st.name, dist };
}

/* Punto marcado manteniendo pulsado el mapa: se abre como una dirección. */
async function openPointAt(lat, lon) {
  let label = 'Punto en el mapa';
  try {
    await loadAddresses();
    const a = nearestAddress(lat, lon);
    if (a && a.dist <= 40) label = a.label;
    else if (a && a.dist <= 250) label = `Cerca de ${a.label}`;
  } catch { /* sin callejero: se queda como punto */ }
  go(placeHash({ lat, lon, label }), { sibling: true });
}

/* Compartir una ubicación: menú del móvil o, si no hay, copiar al portapapeles. */
async function sharePlace(lat, lon, label) {
  const url = `${location.origin}${location.pathname}${placeHash({ lat, lon, label })}`;
  const text = `📍 ${label}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Ubicación · Vigo Bus', text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('Ubicación copiada: pégala donde quieras'); }
  catch { window.prompt('Copia este enlace:', url); }
}

/* ---------- Vista de un lugar (dirección o punto) ---------- */
function placeHash(p) {
  return `#/lugar/${p.lat.toFixed(5)},${p.lon.toFixed(5)}/${encodeURIComponent(p.label)}`;
}
function viewLugar(coords, label) {
  const [lat, lon] = String(coords || '').split(',').map(Number);
  if (!isFinite(lat) || !isFinite(lon)) return go('#/mapa', { replace: true });
  label = label || 'Punto en el mapa';
  setLayout('split');
  clearOverlay();
  L.circleMarker([lat, lon], { radius: 10, weight: 4, color: '#fff', fillColor: '#e53935', fillOpacity: 1, interactive: false }).addTo(lineLayer);
  focusMap([lat, lon], 17);
  const near = state.stops
    .map((s) => ({ s, d: distM([lat, lon], [s.lat, s.lon]) }))
    .filter((x) => x.d <= 600)
    .sort((a, b) => a.d - b.d)
    .slice(0, 8);
  const p = setPanel(`
    <div class="stop-head"><div class="grow"><h2>${esc(label)}</h2><span class="code" id="placeSub"></span></div>
      <button class="star-btn" id="placeStar" aria-label="Guardar lugar">
        <svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z"/></svg>
      </button>
    </div>
    <div class="save-choices" id="saveChoices" hidden></div>
    <div class="plan-btns ico">
      <button data-plan="to">${icon('flag')}<span>Cómo llegar aquí</span></button>
      <button data-plan="from">${icon('depart')}<span>Salir desde aquí</span></button>
      <button id="sharePlaceBtn">${icon('share')}<span>Compartir</span></button>
    </div>
    <h3>Paradas cercanas</h3>
    ${near.length ? `<div class="card list">${near.map(({ s, d }) => stopRow(s, ` · ${fmtDist(d)}`)).join('')}</div>`
      : `<div class="card"><div class="empty">No hay paradas a menos de 600 m.</div></div>`}`);
  // Estrella (como en las paradas) y atajos Casa / Trabajo / Otro nombre.
  const pt = { type: 'point', lat, lon, label };
  const refreshStar = () => {
    const sv = savedPlaceAt(lat, lon);
    $('#placeStar').classList.toggle('on', !!sv);
    $('#placeStar').setAttribute('aria-pressed', !!sv);
    $('#placeSub').innerHTML = sv ? `${placeIcon(sv.name, true)} Guardado como «${esc(sv.name)}»` : `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  };
  const choices = $('#saveChoices');
  $('#placeStar').onclick = () => {
    const sv = savedPlaceAt(lat, lon);
    if (sv) {
      if (confirm(`¿Quitar «${sv.name}» de tus lugares?`)) { removePlace(sv.name); toast('Lugar quitado'); refreshStar(); }
      return;
    }
    const has = (n) => getPlaces().some((x) => norm(x.name) === norm(n));
    choices.innerHTML = `<div class="sc-title">Guardar como…</div>
      <button data-name="Casa">${placeIcon('Casa')} Casa${has('Casa') ? '<small>sustituye a la actual</small>' : ''}</button>
      <button data-name="Trabajo">${placeIcon('Trabajo')} Trabajo${has('Trabajo') ? '<small>sustituye al actual</small>' : ''}</button>
      <button data-name="">${icon('pencil')} Otro nombre…</button>
      <button data-cancel class="sc-cancel">Cancelar</button>`;
    choices.hidden = false;
    choices.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-cancel')) { choices.hidden = true; return; }
      if (savePlace(pt, '', b.dataset.name || undefined)) { choices.hidden = true; refreshStar(); }
    };
  };
  refreshStar();
  $('#sharePlaceBtn', p).onclick = () => sharePlace(lat, lon, label);
  p.querySelectorAll('[data-plan]').forEach((b) => (b.onclick = () => {
    state.plan[b.dataset.plan] = { type: 'point', lat, lon, label };
    if (b.dataset.plan === 'to' && !state.plan.from) state.plan.from = { type: 'loc', label: 'Tu ubicación' };
    state.plan.result = null;
    go('#/ruta');
  }));
}
