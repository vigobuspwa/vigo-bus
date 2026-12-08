/* Vigo Bus — "Mis datos": ver lo que la app guarda en este dispositivo, borrarlo y
 * hacer/restaurar una copia de seguridad (archivo JSON).
 * Todo vive en localStorage del navegador; no hay servidor. */
'use strict';

// Correo de contacto del proyecto (Ajustes → Ayuda).
const CONTACT_EMAIL = 'vigobus.pwa@gmail.com';

// Lo que forma parte de la copia (los avisos descargados no: se vuelven a pedir).
const BACKUP_KEYS = {
  favs: 'vigobus.favs',
  favNames: 'vigobus.favNames',
  places: 'vigobus.places',
  recent: 'vigobus.recent',
  lessWalk: 'vigobus.lessWalk',
  direct: 'vigobus.direct',
  mapStyle: 'vigobus.mapStyle3',
  palette: 'vigobus.palette',
  home: 'vigobus.home',
  theme: 'vigobus.theme',
};

function collectBackup() {
  const data = {};
  for (const [k, key] of Object.entries(BACKUP_KEYS)) {
    let v = lsGet(key, null);
    // El estilo del mapa se guarda como texto plano (no JSON): lsGet no lo lee.
    if (v === null && key === BACKUP_KEYS.mapStyle) { try { v = localStorage.getItem(key); } catch { /* nada */ } }
    if (v !== null) data[k] = v;
  }
  return { app: 'vigo-bus', version: 1, exported: new Date().toISOString(), data };
}

function exportBackup() {
  const json = JSON.stringify(collectBackup(), null, 2);
  const name = `vigobus-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`Copia guardada: ${name}`);
}

/* Valida el archivo y devuelve sus datos (o lanza un error con un mensaje claro). */
function parseBackup(text) {
  let b;
  try { b = JSON.parse(text); } catch { throw new Error('El archivo no es una copia de Vigo Bus válida.'); }
  if (!b || b.app !== 'vigo-bus' || typeof b.data !== 'object') throw new Error('El archivo no es una copia de Vigo Bus.');
  const d = b.data;
  const out = {};
  if (Array.isArray(d.favs)) out.favs = d.favs.map(Number).filter((c) => state.stopByCode.has(c));
  if (d.favNames && typeof d.favNames === 'object') out.favNames = Object.fromEntries(Object.entries(d.favNames).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.slice(0, 60)]));
  if (Array.isArray(d.places)) out.places = d.places.filter((p) => p && typeof p.name === 'string' && isFinite(p.lat) && isFinite(p.lon))
    .map((p) => ({ name: p.name.slice(0, 40), label: String(p.label || p.name).slice(0, 120), lat: +p.lat, lon: +p.lon, code: p.code ? +p.code : null }));
  if (Array.isArray(d.recent)) {
    // Solo búsquedas bien formadas: una entrada rota dejaría Inicio («Última ruta») sin pintar.
    const okPt = (p) => p && typeof p.label === 'string' && (p.type === 'loc' || (isFinite(p.lat) && isFinite(p.lon)));
    const pt = (p) => (p.type === 'loc' ? { type: 'loc', label: 'Tu ubicación' }
      : { type: p.type === 'stop' ? 'stop' : 'point', code: p.code ? +p.code : null, lat: +p.lat, lon: +p.lon, label: p.label.slice(0, 120) });
    out.recent = d.recent.filter((r) => r && okPt(r.from) && okPt(r.to)).slice(0, 6).map((r) => ({
      from: pt(r.from), to: pt(r.to), t: +r.t || 0,
      ...(typeof r.atPlace === 'string' ? { atPlace: r.atPlace.slice(0, 40) } : {}), ...(r.hid ? { hid: 1 } : {}),
    }));
  }
  if (typeof d.lessWalk === 'boolean') out.lessWalk = d.lessWalk;
  if (typeof d.direct === 'boolean') out.direct = d.direct;
  if (typeof d.mapStyle === 'string' && (d.mapStyle in MAP_STYLES || d.mapStyle === 'basico')) out.mapStyle = d.mapStyle;
  if (typeof d.palette === 'string' && PALETTES.some((p) => p.id === d.palette)) out.palette = d.palette;
  if (['system', 'light', 'dark'].includes(d.theme)) out.theme = d.theme;
  if (d.home && typeof d.home === 'object') out.home = { order: Array.isArray(d.home.order) ? d.home.order.filter((k) => k in HOME_BLOCKS) : [],
    hidden: Array.isArray(d.home.hidden) ? d.home.hidden.filter((k) => k in HOME_BLOCKS && k !== 'acts') : [],
    hiddenActs: Array.isArray(d.home.hiddenActs) ? d.home.hiddenActs.filter((k) => HOME_ACTS.some((a) => a.id === k)) : [] };
  return { exported: b.exported, data: out };
}

/* Combinar: se suman favoritas y lugares (un lugar con el mismo nombre se sustituye).
   Sustituir: se borra lo actual y se pone lo de la copia. */
function applyBackup(d, mode) {
  if (mode === 'replace') {
    for (const key of Object.values(BACKUP_KEYS)) { try { localStorage.removeItem(key); } catch { /* nada */ } }
  }
  if (d.favs) lsSet(BACKUP_KEYS.favs, mode === 'replace' ? d.favs : [...new Set([...getFavs(), ...d.favs])]);
  if (d.favNames) lsSet(BACKUP_KEYS.favNames, mode === 'replace' ? d.favNames : { ...lsGet(BACKUP_KEYS.favNames, {}), ...d.favNames });
  if (d.places) {
    if (mode === 'replace') lsSet(BACKUP_KEYS.places, d.places);
    else {
      const names = new Set(d.places.map((p) => norm(p.name)));
      lsSet(BACKUP_KEYS.places, [...getPlaces().filter((p) => !names.has(norm(p.name))), ...d.places]);
    }
  }
  if (d.recent && (mode === 'replace' || !lsGet(BACKUP_KEYS.recent, []).length)) lsSet(BACKUP_KEYS.recent, d.recent);
  if (d.lessWalk !== undefined) { lsSet(BACKUP_KEYS.lessWalk, d.lessWalk); state.plan.lessWalk = d.lessWalk; }
  if (d.direct !== undefined) { lsSet(BACKUP_KEYS.direct, d.direct); state.plan.direct = d.direct; }
  if (d.mapStyle) {
    setBaseMap(d.mapStyle); // al momento, como los colores (sin WebGL se queda el básico)
    try { localStorage.setItem(BACKUP_KEYS.mapStyle, d.mapStyle); } catch { /* nada */ }
  }
  if (d.palette) setPalette(d.palette);
  if (d.home) lsSet(BACKUP_KEYS.home, d.home);
  if (d.theme) setTheme(d.theme);
}

function deleteAllData() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('vigobus.')).forEach((k) => localStorage.removeItem(k));
  } catch { /* nada */ }
}

function viewDatos() {
  setLayout('panel');
  const favs = getFavs().map((c) => state.stopByCode.get(c)).filter(Boolean);
  const places = getPlaces();
  const recent = lsGet(BACKUP_KEYS.recent, []);
  const p = setPanel(`
    <h2>Mis datos</h2>
    <p class="hint">Todo se guarda <b>solo en este dispositivo</b>, dentro del navegador. No hay cuentas ni servidor: nadie más lo ve. Si borras los datos del navegador, se pierde; haz una copia para no perderlo o para pasarlo a otro móvil.</p>

    <h3>Paradas favoritas (${favs.length})</h3>
    <div class="card list">${favs.length ? favs.map((s) => `<div class="row"><div class="grow"><div class="title">${esc(favName(s.code) || s.name)}</div><div class="sub">Nº ${s.code}${favName(s.code) ? ' · ' + esc(s.name) : ''}</div></div></div>`).join('') : '<div class="empty">Ninguna</div>'}</div>

    <div class="section-head"><h3>Lugares guardados (${places.length})</h3>${places.length ? (state.placeEdit
      ? `<button class="refresh-btn" id="placeDoneBtn">✓ <span>Hecho</span></button>`
      : `<button class="refresh-btn" id="placeEditBtn">${icon('pencil')} <span>Editar</span></button>`) : ''}</div>
    <div class="card list">${places.length ? places.map((pl, i) => `<div class="row${state.placeEdit ? ' fav-edit-row' : ''}">${placeIcon(pl.name)}<div class="grow"><div class="title">${esc(pl.name)}</div><div class="sub">${esc(pl.label)}</div></div>
      ${state.placeEdit ? `<button class="fe-btn" data-ren-place="${i}" aria-label="Cambiar el nombre de ${esc(pl.name)}">${icon('pencil')}</button>
      <button class="fe-btn" data-up-place="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(pl.name)}">▲</button>
      <button class="fe-btn" data-down-place="${i}" ${i === places.length - 1 ? 'disabled' : ''} aria-label="Bajar ${esc(pl.name)}">▼</button>
      <button class="fe-btn" data-del-place="${i}" aria-label="Borrar ${esc(pl.name)}">✕</button>` : ''}</div>`).join('') : '<div class="empty">Ninguno</div>'}</div>

    <p class="hint">${state.placeEdit
      ? `${places.length > 1 ? '▲▼ cambia el orden en que salen en Inicio y en Cómo llegar. ' : ''}${icon('pencil')} cambia el nombre (con Casa, Trabajo, Gimnasio… cambia también el icono). Pulsa «Hecho» para guardar; Atrás sale sin guardar.`
      : `${places.length ? 'Con «Editar» puedes ordenarlos, cambiarles el nombre o borrarlos. ' : ''}Para guardar un lugar, búscalo y pulsa la estrella ☆ (o «Añadir» en Inicio).`}</p>

    <div class="section-head"><h3>Búsquedas recientes (${recent.length})</h3>${recent.length && !state.placeEdit ? '<button class="link-btn" id="clearRecent">Borrar</button>' : ''}</div>
    <div class="card list">${recent.length ? recent.map((r) => `<div class="row"><div class="grow"><div class="title">${esc(r.to.label)}</div><div class="sub">desde ${esc(r.from.label)}</div></div></div>`).join('') : '<div class="empty">Ninguna</div>'}</div>

    <h3>Copia de seguridad</h3>
    <div class="card data-actions">
      <button class="btn-primary" id="expBtn">${icon('download')} Exportar copia</button>
      <button class="btn-secondary" id="impBtn">${icon('upload')} Importar copia</button>
      <input type="file" id="impFile" accept="application/json,.json" hidden>
      <div id="impBox"></div>
      <p class="hint">La copia es un archivo con tus favoritas, sus nombres, tus lugares, las búsquedas recientes y tus preferencias. Ábrelo desde «Importar» en otro móvil o navegador.</p>
    </div>

    <h3>Borrar</h3>
    <div class="card data-actions">
      <button class="btn-danger" id="delAll">${icon('trash')} Borrar todos mis datos</button>
      <p class="hint">Quita favoritas, lugares, búsquedas y preferencias de este dispositivo. No se puede deshacer (salvo que tengas una copia).</p>
    </div>
    <p class="hint">Qué sale de tu móvil (además de tu dirección IP, como en cualquier web): la descarga de la app desde GitHub, que la aloja; el número de parada al consultar el tiempo real (Concello de Vigo), las zonas del mapa que miras (OpenFreeMap / OpenStreetMap) y, solo al abrir «Ir andando», el origen y el destino exactos, que pueden ser tu ubicación (FOSSGIS). Si pulsas «Ver el aviso completo», abres la web de Vitrasa. Tu ubicación no se guarda y no se envía en ningún otro caso.</p>`);

  $('#clearRecent')?.addEventListener('click', () => { lsSet(BACKUP_KEYS.recent, []); viewDatos(); });
  // Lugares (con «Editar»): el orden de aquí es el de Inicio («Ir a…») y el de los botones de Cómo llegar.
  $('#placeEditBtn', p)?.addEventListener('click', () => startEdit('places'));
  $('#placeDoneBtn', p)?.addEventListener('click', () => endEdit(true));
  const movePlace = (i, d) => { const l = getPlaces(); [l[i], l[i + d]] = [l[i + d], l[i]]; setPlaces(l); viewDatos(); };
  p.querySelectorAll('[data-up-place]').forEach((b) => (b.onclick = () => movePlace(+b.dataset.upPlace, -1)));
  p.querySelectorAll('[data-down-place]').forEach((b) => (b.onclick = () => movePlace(+b.dataset.downPlace, 1)));
  p.querySelectorAll('[data-ren-place]').forEach((b) => (b.onclick = () => {
    const l = getPlaces(), i = +b.dataset.renPlace, old = l[i].name;
    const name = (window.prompt(`Nuevo nombre para «${old}»:`, old) || '').trim();
    if (!name || name === old) return;
    if (l.some((q, j) => j !== i && norm(q.name) === norm(name))) return toast(`Ya tienes un lugar llamado «${name}»`);
    l[i] = { ...l[i], name };
    setPlaces(l);
    // La «Vuelta» de la última ruta recuerda el lugar por su nombre.
    lsSet(BACKUP_KEYS.recent, lsGet(BACKUP_KEYS.recent, []).map((r) => (r.atPlace === old ? { ...r, atPlace: name } : r)));
    viewDatos();
  }));
  p.querySelectorAll('[data-del-place]').forEach((b) => (b.onclick = () => {
    const pl = places[+b.dataset.delPlace];
    if (confirm(`¿Borrar el lugar «${pl.name}»?`)) { removePlace(pl.name); viewDatos(); }
  }));
  $('#expBtn', p).onclick = exportBackup;
  $('#impBtn', p).onclick = () => $('#impFile', p).click();
  $('#impFile', p).onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const box = $('#impBox', p);
    try {
      const b = parseBackup(await file.text());
      const d = b.data;
      box.innerHTML = `<div class="imp-preview">
        <b>Copia del ${b.exported ? new Date(b.exported).toLocaleDateString('es-ES') : '?'}</b>:
        ${(d.favs || []).length} favoritas, ${(d.places || []).length} lugares, ${(d.recent || []).length} búsquedas.
        <div class="imp-btns"><button class="btn-primary" data-mode="merge">Combinar con lo que tengo</button>
        <button class="btn-secondary" data-mode="replace">Sustituir todo</button>
        <button class="link-btn" data-mode="cancel">Cancelar</button></div></div>`;
      box.onclick = (ev) => {
        const m = ev.target.closest('[data-mode]')?.dataset.mode;
        if (!m) return;
        if (m === 'cancel') { box.innerHTML = ''; return; }
        if (m === 'replace' && !confirm('Se borrarán tus favoritas y lugares actuales y se pondrán los de la copia. ¿Seguir?')) return;
        applyBackup(d, m);
        toast(m === 'replace' ? 'Copia restaurada' : 'Copia combinada con tus datos');
        viewDatos();
      };
    } catch (err) {
      box.innerHTML = `<div class="imp-preview bad">${esc(err.message)}</div>`;
    }
  };
  $('#delAll', p).onclick = () => {
    if (!confirm('¿Borrar todas tus favoritas, lugares, búsquedas y preferencias de este dispositivo? No se puede deshacer.')) return;
    deleteAllData();
    toast('Datos borrados');
    setTimeout(() => location.reload(), 600);
  };
}


/* ---------- Ajustes: colores de la app, estilo del mapa, caminar lo mínimo y sin transbordos ---------- */
/* Ajustes → Pantalla de Inicio: mostrar u ocultar y ordenar los bloques; mostrar u ocultar cada acceso.
   Se guarda al momento (vigobus.home). */
function homeSettingsHtml() {
  const c = homeConf();
  return `<h3>Pantalla de Inicio</h3>
    <div class="card list">${c.order.map((k, i) => `<div class="row hs-row"><label>${k === 'acts' ? '<span class="hs-gap"></span>' : `<input type="checkbox" data-hblock="${k}" ${c.hidden.includes(k) ? '' : 'checked'}>`}<span><span class="t">${HOME_BLOCKS[k][0]}</span><small>${HOME_BLOCKS[k][1]}</small></span></label>
      <button class="fe-btn" data-hup="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${HOME_BLOCKS[k][0]}">▲</button>
      <button class="fe-btn" data-hdown="${i}" ${i === c.order.length - 1 ? 'disabled' : ''} aria-label="Bajar ${HOME_BLOCKS[k][0]}">▼</button></div>`).join('')}</div>
    <p class="hint">Marca lo que quieres ver en Inicio; ▲▼ cambia el orden. El saludo va siempre arriba.</p>
    <h3>Accesos en Inicio</h3>
    <div class="card list">${HOME_ACTS.map((a) => `<div class="row hs-row hs-acc"><label><input type="checkbox" data-hact="${a.id}" ${c.hiddenActs.includes(a.id) ? '' : 'checked'}><span class="pic" style="--c:${a.c}">${icon(a.ic)}</span><span class="t">${a.label}</span></label></div>`).join('')}</div>
    <p class="hint">Los accesos ocultos siguen en Inicio → ${icon('settings')} → Todos los accesos.</p>`;
}
function bindHomeSettings(p) {
  const toggle = (list, k, on) => { const c = homeConf(); c[list] = c[list].filter((x) => x !== k); if (!on) c[list].push(k); setHomeConf(c); };
  p.querySelectorAll('[data-hblock]').forEach((i) => (i.onchange = () => toggle('hidden', i.dataset.hblock, i.checked)));
  p.querySelectorAll('[data-hact]').forEach((i) => (i.onchange = () => toggle('hiddenActs', i.dataset.hact, i.checked)));
  const move = (i, d) => {
    const c = homeConf(); [c.order[i], c.order[i + d]] = [c.order[i + d], c.order[i]]; setHomeConf(c);
    const y = p.scrollTop; viewAjustes(); $('#panel').scrollTop = y; // sin volver arriba
  };
  p.querySelectorAll('[data-hup]').forEach((b) => (b.onclick = () => move(+b.dataset.hup, -1)));
  p.querySelectorAll('[data-hdown]').forEach((b) => (b.onclick = () => move(+b.dataset.hdown, 1)));
}
/* Ajustes → Ubicación. Una web no puede quitarse el permiso ni volver a pedirlo si se bloqueó: según el estado
   del permiso se ofrece «Permitir» (sin decidir), el interruptor «Usar mi ubicación» (permitida; ver locOff en
   app.js) o los pasos para cambiarlo en Chrome (bloqueada). Se repinta si el permiso cambia (p. ej. al volver
   de los ajustes de Chrome). */
function renderLocSettings(box) {
  const host = esc(location.host);
  const steps = (list) => `<ol class="loc-steps">
      <li>En <b>Chrome</b>: <b>⋮</b> → <b>Configuración</b> → <b>Ajustes de los sitios web</b> → <b>Ubicación</b></li>
      <li>En «${list}», junto a <b>${host}</b>, toca <b>⋮</b> → <b>Quitar</b></li></ol>`;
  const paint = (st) => {
    if (!box.isConnected) return;
    if (!st && state.userPos) st = 'granted'; // el navegador no dice el estado, pero ya hay ubicación
    const dot = (c, t) => `<div class="loc-state"><span class="loc-dot" style="background:${c}"></span><span>${t}</span></div>`; // un solo bloque de texto: el hueco del flex no parte la frase
    if (st === 'granted') {
      const on = !locOff();
      box.innerHTML = `${dot(on ? 'var(--ok)' : 'var(--muted)', on ? '<b>Permitida</b>' : '<b>Permitida</b>, pero desactivada en la app')}
        <label class="pf-toggle"><input type="checkbox" id="setLocOn" ${on ? 'checked' : ''}><span>${icon('locate')} Usar mi ubicación</span><small>Desactívalo y la app no la pedirá: sin punto azul, ni Cerca, ni «Tu ubicación»</small></label>
        <details class="loc-more"><summary>Quitar el permiso del todo</summary>${steps('Permitido')}</details>`;
      $('#setLocOn', box).onchange = (e) => { setLocOff(!e.target.checked); paint('granted'); };
    } else if (st === 'denied') {
      box.innerHTML = `${dot('var(--warn)', '<b>Bloqueada</b> en el navegador')}
        <p class="hint">La app no puede volver a preguntarte. Para usarla:</p>${steps('Bloqueado')}
        <p class="hint">Después vuelve aquí y toca <b>Permitir</b>. En Firefox: toca el candado junto a la dirección y cambia el permiso de ubicación.</p>`;
    } else { // sin decidir, o el navegador no lo dice
      box.innerHTML = `${dot('var(--muted)', '<b>Sin permiso todavía</b>')}
        <p class="hint">Sirve para ver las paradas cercanas, salir desde donde estás y verte en el mapa. No se guarda.</p>
        <button class="btn-primary loc-allow" id="setLocGo">${icon('locate')} Permitir</button>
        <p class="hint">Después el móvil te preguntará si das permiso.</p>`;
      $('#setLocGo', box).onclick = async () => {
        lsSet(LOC_OFF_KEY, false);
        await locate({ center: false });
        locPermission().then(paint);
      };
    }
  };
  locPermission().then(paint);
  navigator.permissions?.query({ name: 'geolocation' }).then((r) => { r.onchange = () => paint(r.state); }).catch(() => {});
}

/* Modo de pruebas de la gamificación (oculto): 7 toques seguidos en la versión lo encienden o apagan, como las
   opciones de desarrollador de Android. Desde el 4.º toque, un aviso cuenta los que faltan. */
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
      $('#setPruebas').hidden = on; // sin repintar Ajustes, para no mover la pantalla
      toast(`Gamificación de pruebas: ${on ? 'desactivada' : 'activada'}`);
    } else if (n >= 4) {
      const f = 7 - n;
      toast(`🧪 ${f === 1 ? 'Falta 1 toque' : `Faltan ${f} toques`}`);
    }
  };
}

function viewAjustes() {
  setLayout('panel');
  const cur = document.documentElement.dataset.palette || 'vitrasa';
  const styles = [...Object.entries(MAP_STYLES).map(([k, v]) => [k, v.label]), ['basico', 'Básico']];
  const p = setPanel(`
    <h2>Ajustes</h2>
    ${homeSettingsHtml()}
    <h3>Tema</h3>
    <div class="seg" id="setTheme">${[['light', 'Claro'], ['dark', 'Oscuro'], ['system', 'Como el sistema']].map(([k, l]) => `<button data-theme-opt="${k}" class="${getTheme() === k ? 'on' : ''}" aria-pressed="${getTheme() === k}">${l}</button>`).join('')}</div>
    <p class="hint">Fondos y textos claros u oscuros. «Como el sistema» cambia solo con el modo del móvil. El estilo del mapa se elige aparte.</p>
    <h3>Colores de la app</h3>
    <div class="pal-grid">${PALETTES.map((pl) => `
      <button class="pal-card ${pl.id === cur ? 'on' : ''}" data-pal="${pl.id}" aria-pressed="${pl.id === cur}">
        <span class="pal-swatch" style="background:${pl.brand}"><span class="pal-stop" style="border-color:${pl.stop};background:${pl.fill}"></span><span class="pal-bar"></span></span>
        <span class="pal-name">${esc(pl.name)}</span><span class="pal-desc">${esc(pl.desc)}</span>
      </button>`).join('')}</div>
    <p class="hint">Cambia la barra, los botones y las paradas del mapa. Los colores de cada línea de autobús son siempre los oficiales.</p>
    <h3>Estilo del mapa</h3>
    <div class="seg" id="setMap">${styles.map(([k, label]) => `<button data-style="${k}" class="${state.mapStyle === k ? 'on' : ''}" ${k !== 'basico' && !state.vectorOk ? 'disabled' : ''}>${esc(label)}</button>`).join('')}</div>
    <h3>Rutas</h3>
    <label class="pf-toggle"><input type="checkbox" id="setLess" ${savedPlanOpt('lessWalk') ? 'checked' : ''}><span>${icon('wheel')} Caminar lo mínimo</span><small>Paradas cerca y transbordos sin andar</small></label>
    <label class="pf-toggle"><input type="checkbox" id="setDirect" ${savedPlanOpt('direct') ? 'checked' : ''}><span>${icon('bus')} Sin transbordos</span><small>Solo autobuses directos, sin cambiar de bus</small></label>
    <p class="hint">Así empiezan las casillas de Cómo llegar. Allí puedes cambiarlas solo para una búsqueda.</p>
    <h3>Ubicación</h3>
    <div id="setLoc"></div>
    <h3>Ayuda</h3>
    <button class="btn-secondary" id="setWelcome">Ver la bienvenida otra vez</button>
    <p class="hint">Vuelve a mostrar la pantalla de bienvenida y los primeros pasos. No se borra nada de lo que tienes guardado.</p>
    <a class="btn-secondary btn-mail" href="mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Vigo Bus: sugerencia o error')}">${icon('mail')} Escríbenos</a>
    <p class="hint">¿Una idea, un error o algo que no se entiende? Escribe a <b>${CONTACT_EMAIL}</b>.</p>
    <p class="hint pruebas-tag" id="setPruebas" ${juegoPruebas() ? '' : 'hidden'}>🧪 Modo pruebas: gamificación activada</p>
    <p class="hint app-version" id="setVersion">${esc(appVersionText())}</p>`);
  bindHomeSettings(p);
  bindJuegoPruebas($('#setVersion', p));
  renderLocSettings($('#setLoc', p));
  $('#setWelcome', p).onclick = showWelcome;
  p.querySelectorAll('[data-theme-opt]').forEach((b) => (b.onclick = () => {
    setTheme(b.dataset.themeOpt);
    p.querySelectorAll('[data-theme-opt]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  }));
  p.querySelectorAll('[data-pal]').forEach((b) => (b.onclick = () => { setPalette(b.dataset.pal); viewAjustes(); }));
  p.querySelectorAll('#setMap [data-style]').forEach((b) => (b.onclick = () => {
    if (b.disabled) return;
    setBaseMap(b.dataset.style);
    try { localStorage.setItem(MAP_STYLE_KEY, state.mapStyle); } catch { /* nada */ }
    viewAjustes();
  }));
  // Ajustes guarda cómo empiezan las opciones de ruta (y cambia también las de la búsqueda en curso).
  $('#setLess', p).onchange = (e) => setPlanOpts({ lessWalk: e.target.checked }, true);
  $('#setDirect', p).onchange = (e) => setPlanOpts({ direct: e.target.checked }, true);
}
