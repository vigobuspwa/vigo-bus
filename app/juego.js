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

function viewLogros() {
  setLayout('panel');
  setPanel(`<h2>Logros</h2>
    <p class="hint">🧪 Modo pruebas: esta sección solo se ve con el modo de pruebas encendido.</p>
    <div class="card"><div class="empty logros-empty"><span class="pic" style="--c:${JUEGO_ACT.c}">${icon('puzzle')}</span>
      <b>En construcción</b>
      Aquí irán tus colecciones de paradas y líneas, las insignias y los retos.</div></div>`);
}
