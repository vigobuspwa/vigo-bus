/* Vigo Bus — horario completo de una parada o de una línea, por días.
 * #/horario/parada/CODIGO   y   #/horario/linea/IDX_LINEA/IDX_SENTIDO
 * Usa globales de app.js (state, loadSchedule, serviceDay, ymd, chip…). */
'use strict';

/* Todas las salidas de un día en una parada (incluye las de la madrugada del día
   anterior, con horas >= 24:00). filter(trip) permite quedarse con una línea. */
function departuresOn(code, date, filter = () => true) {
  const sch = state.schedule;
  const list = sch && sch.stops[code];
  if (!list) return [];
  const today = serviceDay(date);
  const yesterday = serviceDay(new Date(date.getTime() - 86400000));
  const out = [];
  for (let i = 0; i < list.length; i += 2) {
    const m = list[i], t = sch.trips[list[i + 1]];
    if (!filter(t)) continue;
    if (m < 1440 && today(t[2])) out.push({ min: m, route: t[0], headsign: sch.headsigns[t[1]] });
    if (m >= 1440 && yesterday(t[2])) out.push({ min: m - 1440, route: t[0], headsign: sch.headsigns[t[1]] });
  }
  return out.sort((a, b) => a.min - b.min);
}

const horarioState = { date: null, line: null }; // día elegido y filtro de línea (parada)

function dayInputValue(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayKind(d) {
  if ((state.schedule.meta.holidays || []).includes(ymd(d))) return 'festivo (horario de domingo)';
  return ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()];
}

/* Aviso si el día elegido no está en la semana que publica Vitrasa: entonces se usa el
   horario habitual de ese día de la semana (o el de domingo si es festivo). */
function scheduleNote(d) {
  return estimateNote(d, ymd(d) === ymd(new Date()) ? ' Consulta también el tiempo real en la parada.' : '');
}

/* Salidas con la hora completa, agrupadas por franjas del día. Hoy se empieza por la
   siguiente salida; las anteriores quedan plegadas tras un botón. */
const PERIODS = [['Madrugada', 0, 360], ['Mañana', 360, 840], ['Tarde', 840, 1260], ['Noche', 1260, 1440]];
/* code: en el horario de una parada, cada salida abre su línea en el mapa. */
function renderDepartures(deps, showLine, code = null) {
  if (!deps.length) return `<div class="card"><div class="empty">No hay salidas este día.</div></div>`;
  const now = new Date();
  const isToday = ymd(horarioState.date) === ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const past = isToday ? deps.filter((d) => d.min < nowMin) : [];
  const shown = isToday && !horarioState.showPast ? deps.filter((d) => d.min >= nowMin) : deps;
  const nextMin = isToday ? (deps.find((d) => d.min >= nowMin) || {}).min : undefined;
  let html = '';
  if (past.length) {
    html += `<button class="link-btn" id="hPast">${horarioState.showPast ? 'Ocultar' : 'Ver'} ${past.length === 1 ? 'la salida anterior' : `las ${past.length} salidas anteriores`}</button>`;
  }
  if (!shown.length) return html + `<div class="card"><div class="empty">No quedan más salidas hoy.</div></div>`;
  html += `<div class="card">${PERIODS.map(([name, a, b]) => {
    const list = shown.filter((d) => d.min >= a && d.min < b);
    if (!list.length) return '';
    return `<div class="dep-period">${name}</div><div class="dep-grid">${list.map((d) => {
      const cls = isToday && d.min < nowMin ? 'past' : d.min === nextMin ? 'next' : '';
      const inner = `<b>${fmtTime(d.min)}</b>${showLine ? chip(d.route, false, false) : ''}`;
      if (code != null) return depLink(d.route, code, d.headsign, d.min, inner, `dep ${cls}`.trim());
      return `<span class="dep ${cls}" title="${esc(d.headsign)}">${inner}</span>`;
    }).join('')}</div>`;
  }).join('')}</div>`;
  return html;
}

async function viewHorario(kind, a, b) {
  setLayout('panel');
  clearOverlay();
  if (!horarioState.date) horarioState.date = new Date();
  const p = setPanel(SKEL_CARD(6));
  const view = state.view;
  try {
    await loadSchedule();
  } catch {
    // Primera vez sin conexión (el horario aún no está guardado en el móvil) o fallo de la red.
    if (state.view !== view) return;
    setPanel(`<h2>Horario</h2><div class="card"><div class="empty">No se pudo cargar el horario${navigator.onLine ? '' : ' (sin conexión)'}.<br>Se guarda en el móvil la primera vez que se descarga.<br><br><button class="btn-secondary" id="hRetry">Reintentar</button></div></div>`);
    $('#hRetry').onclick = () => route();
    return;
  }
  if (state.view !== view) return;
  let title, sub, code, filter, linesHere = [];
  if (kind === 'parada') {
    const s = state.stopByCode.get(+a);
    if (!s) return go('#/mapa', { replace: true });
    code = s.code;
    title = s.name;
    sub = `Parada Nº ${s.code}`;
    linesHere = s.routes;
    if (horarioState.code !== s.code) { horarioState.code = s.code; horarioState.line = null; } // otra parada: sin filtro
    filter = (t) => horarioState.line == null || t[0] === horarioState.line;
  } else {
    const r = state.routes[+a], d = r && r.d[+b || 0];
    if (!d) return go('#/lineas', { replace: true });
    code = d.st[0];
    title = `${r.s} → ${d.h}`;
    sub = `Salidas desde ${state.stopByCode.get(code)?.name || 'la cabecera'}`;
    filter = (t) => t[0] === +a && state.schedule.headsigns[t[1]] === d.h;
  }
  const render = () => {
    if (state.view !== view) return;
    const deps = departuresOn(code, horarioState.date, filter);
    p.innerHTML = `
      <div class="stop-head"><div class="grow"><h2>${esc(title)}</h2><span class="code">${esc(sub)}</span></div></div>
      <div class="day-pick">
        <button id="hPrev" aria-label="Día anterior">‹</button>
        <input type="date" id="hDate" value="${dayInputValue(horarioState.date)}">
        <button id="hNext" aria-label="Día siguiente">›</button>
        <button id="hToday" class="link-btn">Hoy</button>
      </div>
      <p class="hint">${esc(dayKind(horarioState.date))} · ${deps.length} ${deps.length === 1 ? 'salida' : 'salidas'}</p>
      ${scheduleNote(horarioState.date)}
      ${kind === 'parada' && linesHere.length > 1 ? `<div class="seg">
        <button data-line="" class="${horarioState.line == null ? 'on' : ''}">Todas</button>
        ${linesHere.map((ri) => `<button data-line="${ri}" class="${horarioState.line === ri ? 'on' : ''}">${esc(state.routes[ri].s)}</button>`).join('')}
      </div>` : ''}
      ${kind === 'linea' && state.routes[+a].d.length > 1 ? `<div class="seg">${state.routes[+a].d.map((x, i) => `<button data-hdir="${i}" class="${i === (+b || 0) ? 'on' : ''}">→ ${esc(x.h)}</button>`).join('')}</div>` : ''}
      ${kind === 'parada' && deps.length ? TAP_HINT : ''}
      ${renderDepartures(deps, kind === 'parada' && horarioState.line == null, kind === 'parada' ? code : null)}
      <p class="hint">Horario programado. Los festivos se tratan como domingo.</p>`;
    const shift = (n) => { const d = new Date(horarioState.date); d.setDate(d.getDate() + n); horarioState.date = d; horarioState.showPast = false; render(); };
    $('#hPast')?.addEventListener('click', () => { horarioState.showPast = !horarioState.showPast; render(); });
    $('#hPrev').onclick = () => shift(-1);
    $('#hNext').onclick = () => shift(1);
    $('#hToday').onclick = () => { horarioState.date = new Date(); render(); };
    $('#hDate').onchange = (e) => { const [y, m, dd] = e.target.value.split('-').map(Number); if (y) { horarioState.date = new Date(y, m - 1, dd, 12); render(); } };
    // Cambiar de sentido: sustituye esta pantalla (Atrás no pasa por el otro sentido).
    p.querySelectorAll('[data-hdir]').forEach((btn) => (btn.onclick = () => go(`#/horario/linea/${a}/${btn.dataset.hdir}`, { replace: true })));
    p.querySelectorAll('[data-line]').forEach((btn) => (btn.onclick = () => {
      horarioState.line = btn.dataset.line === '' ? null : +btn.dataset.line; render();
    }));
  };
  render();
}
