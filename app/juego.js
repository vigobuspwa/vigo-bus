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

/* ---------- Pantalla Logros (#/logros) ----------
   De momento: paradas descubiertas (cuántas de cuántas, con barra) y las 10 últimas, cada una lleva a su parada. */
function viewLogros() {
  setLayout('panel');
  const list = juegoParadas();
  const total = state.stops.length;
  const ult = list.map((x, i) => [x, i]).sort((a, b) => (b[0][1] > a[0][1] ? 1 : b[0][1] < a[0][1] ? -1 : b[1] - a[1])).slice(0, 10).map(([x]) => x);
  const pct = total ? (list.length / total) * 100 : 0;
  setPanel(`<h2>Logros</h2>
    <p class="hint">🧪 Modo pruebas: esta sección solo se ve con el modo de pruebas encendido.</p>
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
