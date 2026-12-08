# 05 · Interfaz y mapa

## Paletas de colores de la app (Ajustes)
Elegibles en `#/ajustes`; se guardan en `vigobus.palette`; se aplican con `applyPalette` (app.js), que
pone `<html data-palette="…">`, actualiza la barra de estado (`theme-color`) y repinta las paradas.
Un script en `<head>` aplica la paleta guardada antes de pintar (sin destello). Colores en `styles.css`
(bloque «Paletas de colores»): `--brand` (barra/botones, texto blanco encima), `--accent-l`/`--accent-d`
(acentos en claro/oscuro → `--accent`), `--stop`/`--stop-fill`/`--stop-w` (paradas del mapa), `--ok`.

| id | Nombre | Barra | Paradas |
|---|---|---|---|
| `vitrasa` (**por defecto**) | Vitrasa | verde `#0a7d3e` | borde verde oscuro `#075a2c` (más grueso) |
| `azul` | Azul | `#0b5fa5` | borde azul |
| `ria` | Ría | turquesa `#00727f` | borde turquesa |
| `uva` | Uva | morado `#6a3fb5` | borde morado |
| `atardecer` | Atardecer | naranja `#c2410c` | borde naranja |
| `chicle` | Chicle | rosa `#be185d` | borde rosa |
| `noche` | Noche | azul marino `#1f2a44` | borde marino |
| `contraste` | Alto contraste | negro | relleno amarillo `#ffd400`, borde negro grueso |

Todas comprobadas con la fórmula WCAG: texto ≥ 4,5:1 (AA) y paradas ≥ 3:1 sobre parques y suelo del mapa.
En la paleta Vitrasa, el estado «a su hora» usa azul (`--ok`) para no confundirse con el color de la app.
Los colores de las **líneas** son siempre los oficiales. **Al añadir una paleta**: bloque CSS + entrada en
`PALETTES` (app.js, con `brand/stop/fill` para la muestra) y comprobar contraste.

## Estilos de mapa (`MAP_STYLES` en app.js)
| Clave | Fuente |
|---|---|
| `claro` | OpenFreeMap `positron` |
| `colorido` (**por defecto**) | OpenFreeMap `liberty` |
| `brillante` | OpenFreeMap `bright` |
| `oscuro` | OpenFreeMap `dark` **recoloreado** con `darkStyleFrom` (darkstyle.js) |
| `basico` | Teselas raster de OpenStreetMap |

- Los estilos vectoriales necesitan **WebGL**; sin él se usa `basico` y se avisa.
- El oscuro original casi no tenía contraste; `darkstyle.js` cambia colores por id de capa
  (agua azul, calles grises claras, autovías ámbar, parques verdes, textos claros con halo).
  Se carga primero un fondo y luego `setStyle(estilo transformado)`.
- La elección se guarda en `vigobus.mapStyle3`. **Si se cambia el estilo por defecto, cambiar
  el número de la clave** para que todos vean el nuevo (se hizo así con Claro y con Colorido).

## Elementos del mapa
- Paradas: círculos blancos con borde azul (radio según zoom). Tocar → parada.
- **Favoritas**: ★ dorada en círculo blanco (no un círculo de otro color: se confundiría con
  líneas amarillas). **Lugares**: chincheta blanca con borde e icono del color del lugar (`placeKind`/`placeColor`).
- Al ver una **línea** o una **ruta**, se ocultan las demás paradas, favoritas y lugares; solo
  se ven las paradas de esa línea/tramo (inicio/fin más grandes).
- **Flechas de sentido**: círculo del color de la línea con flecha blanca, cada ~110 px,
  recalculadas al mover/zoom y solo en la zona visible (`renderArrows`).
- Tramos a pie: gris punteado; camino real de «Ir andando»: azul `#1a73e8`.
- Origen verde, destino rojo.

## Autobuses en el mapa (`app/livebus.js`)
**Posición estimada**, no GPS (no se publica). La API de tiempo real da por parada los minutos y los
**metros por el recorrido** hasta cada bus (comprobado con la C1). Se sitúan las paradas sobre el trazado
(`projectStops`, proyección sobre segmentos en orden) y la posición del bus es `distancia de la parada − metros`;
las observaciones a ≤ 250 m se agrupan como un mismo bus (`clusterPositions`). En líneas circulares el
final y el principio son contiguos.
- **La API solo cambia sus datos ~1 vez por minuto** (medido: todas las paradas a la vez, cada ~62 s).
  Se consulta cada **10 s** para enterarse pronto, pero un dato **repetido no es una observación nueva**.
- Animación **2 veces por segundo** (`TICK_MS` 500) y **parada con la app en segundo plano** (ahorro de batería;
  a 4 por segundo era casi todo el gasto de CPU con una parada abierta, ver «Rendimiento» en doc 07). El bus avanza al 90 % de su velocidad estimada (de la parada más cercana,
  metros/minutos, y de dos datos nuevos consecutivos), hasta 800 m, sin pasar de la parada a la que llega.
- **Sin retrocesos**: si el dato nuevo queda < 350 m por detrás de lo dibujado, el bus espera; si queda
  más, se corrige despacio. Los datos se asignan a los buses por cercanía a lo dibujado (emparejamiento
  global), para que un bus que aparece detrás no le quite la posición al de delante.
  Los saltos hacia delante (el bus real fue más rápido) se recorren a **velocidad constante en ~4,5 s**
  (`CATCHUP_S`): se desliza, no salta. (Medido: 0 retrocesos en 130 s; avance máximo 16 m/s al alcanzar.)
- **Línea** (`startLineBuses`): sus buses en el sentido visto; consulta ≤ 14 paradas repartidas.
- **Detalle de ruta** (`startRouteBuses`): buses de la línea del primer tramo que vienen hacia tu parada
  de subida (desde 60 min antes de subir hasta 5 min después de la hora de bajada); el más cercano, **destacado**
  («tu bus»); la nota lleva **«Ver en el mapa»**, que centra el mapa en él (reduce el panel si está ampliado): el mapa
  se encaja al recorrido y un bus lejano queda fuera. **Desde 2 min antes de la hora de subir** se consultan también hasta 6 paradas entre la de subida y la
  de bajada (siempre esta), y se dibuja el bus que ya ha pasado tu parada hasta la de bajada (`stopAt` = bajada).
  Solo cuenta como tuyo si está a ≤ 500 m por minuto transcurrido desde la hora de subir (más adelante sería el viaje
  anterior); si lo hay, es el destacado y se quitan los textos de tiempo real del detalle (`#busNote`, `#liveFirst` y
  la nota sin datos de `#liveHead`). Necesario cuando el bus **empieza su recorrido en tu parada**: el tiempo real no
  lo da en esa parada ni antes de salir (medido con la 28 en Urzáiz–Príncipe el 2026-12-03: salió 3 min tarde y
  apareció a las 10:21 en las paradas siguientes, nunca en la de salida).
  Una posición **antes del principio del recorrido** (`pos < 0`: el bus aún hace su viaje anterior, a menudo en el
  sentido contrario) no se dibuja; si no hay otro bus que dibujar, `#busNote` dice «Tu 4A está acabando su recorrido
  anterior; aparecerá en el mapa cuando empiece el tuyo.» (sin «Ver en el mapa»). Dibujarlo en el sentido contrario se
  descartó: con varias variantes no siempre se sabe cuál es el viaje anterior.
- **Transbordo** (mismo `startRouteBuses`, tramos `a` y `b`): desde 2 min antes de subir al primer bus se consultan
  menos paradas de ese tramo (3 anteriores + las de después) y 5 anteriores a la parada de transbordo (~14 en total).
  Del segundo tramo se dibuja **un** bus, destacado: el que llega a la parada de transbordo a la hora más parecida a
  la del horario (no el más cercano, que podría pasar antes de que llegues). Se dibuja también una línea fina de
  puntos del trazado por el que llega. Tiempos (`etaAt`): el dato de la parada si la consulta trae ese bus; si no,
  distancia / velocidad. «Tú» = tu bus hasta la parada de bajada (sin dato, el horario) + lo andado entre tramos.
  Si el segundo bus llega antes que tú, la nota pasa a ámbar (`.bus-note.warn`): «Puede que pierdas el 5B: …». Si tu
  primer bus aún no ha llegado a tu parada (retraso), manda su nota de siempre. Se pasa a seguir solo el segundo tramo
  a la hora de subir a él, salvo que tu primer bus siga en marcha (hasta 10 min después de su hora de bajada).
  «Ver en el mapa» lleva `data-showbus` con el tramo (`a`/`b`) y centra ese bus.
- **Parada** (`updateStopBuses`): el bus más próximo de **cada línea**, con el refresco de la parada (10 s).
- Marcador: píldora del color de la línea con 🚌 y su número. Se quitan al salir de la vista (`stopLiveBuses` en `route()`).

## Gestos
- **Mantener pulsado** (evento `contextmenu`, `tapHold: true`) → `openPointAt` → `#/lugar/…` con
  la dirección más cercana (≤ 40 m exacta, ≤ 250 m «Cerca de…»). Vibración corta.
- Los toques en marcadores llaman a `L.DomEvent.stopPropagation` para no contar como toque en el mapa.

## Panel
- `setLayout('split')`: mapa arriba, panel abajo. **Tres tamaños** (`setSheet` en app.js):
  `half` (media pantalla), `full` (clase `sheet-full`) y `peek` (encogido, clase `sheet-peek`: franja de
  112 px con el título y casi todo mapa).
- Asa: arrastrar arriba → peek→half→full; abajo → full→half→peek. Tocar el asa: half↔full. Encogido,
  tocar cualquier punto de la franja → half (ese toque no abre enlaces: `swallowClick`).
- **Atrás** desde full o peek → half: al salir de half se apunta un paso del panel en la pila
  (`navPush(hash, true)`, ver doc 02) y el `popstate` lo deshace. Si desde ahí se va a otra pantalla, el
  paso del panel se sustituye (no queda un paso «fantasma»). Cambiar de sentido en una línea conserva el tamaño.
- Cada vista nueva empieza a media pantalla (así ves la información de lo que abres).
- **El mapa ocupa siempre toda la pantalla y el panel va encima** (así, al encogerlo, lo de debajo ya está
  dibujado y no se ve recargar). Para que lo importante no quede tapado: `focusMap(latlng, zoom)` centra
  en la parte visible sobre el panel y `fitMap(bounds)` encaja con margen inferior = alto del panel
  (`panelInset()`: 52 % a media pantalla, 112 px encogido, 0 sin panel o a pantalla completa).
  El botón de **tu ubicación** también centra con `focusMap`. **«Seguirme»**: cualquier `focusMap`/`fitMap` lo
  desactiva, salvo los que centran en ti (tercer parámetro `onMe` de `focusMap`); arrastrar el mapa (`dragstart`)
  también. Posición continua: `watchLoc()` (`watchPosition`) desde la primera ubicación conseguida, solo con el mapa a la vista
  (`mapOnScreen()`: app en pantalla, sin `no-map` y sin panel a pantalla completa); `syncLoc()` lo para o lo
  retoma con `visibilitychange` y con los cambios de clase de `<body>` (`MutationObserver`); halo `accCircle` (`L.circle`, radio = `coords.accuracy`; el mapa dibuja
  en canvas, así que los colores van con `setStyle`, no con clases); gris (`.user-dot.stale`) tras `LOC_STALE_MS`
  (60 s) sin posición nueva. Ambos sin animación (`animate:false`), para no depender de que
  termine una animación de zoom. **Usar siempre estas funciones** en vistas con panel, no `setView`/`fitBounds`.

## Barra superior (buscador)
- **Con el mapa a la vista** (`body:not(.no-map)`: pestaña Mapa, parada, línea, ruta, elegir en el mapa) la
  barra `.topbar` flota sobre el mapa, sin franja verde: buscador como caja con sombra y botón Atrás como
  círculo flotante. El mapa ocupa también esa franja. Alto de la barra en `--tb` (zona segura + 68 px).
- **Panel ampliado** (`sheet-full`): vuelve la franja verde y el panel empieza en `--tb`.
- **Sin mapa** (`no-map`: Inicio, Cerca, Líneas, Avisos, Ruta…): barra verde normal.
- Resultados de búsqueda y aviso «Toca el mapa…» se colocan debajo del buscador flotante. En modo
  oscuro, la caja y el botón llevan un borde fino para separarse del mapa.

## Barra inferior (`.tabbar`)
- Cada pestaña con el color de su acceso en Inicio (`--c` por `data-tab` en styles.css); Inicio, que no tiene
  acceso, en turquesa `#0c8599`. En oscuro, el color mezclado con un 28 % de blanco (`--tc`), y Avisos en
  `#f2b300`. El texto de las inactivas, gris (`--muted`).
- Activa: fondo suave de su color tras el icono (píldora de 46×28 px: el SVG lleva `padding: 3px 12px`) y texto
  en su color y en negrita (800): no depende solo del color.
- Paleta Alto contraste: sin colores por pestaña; gris y la activa con el acento, en negrita y subrayada.

## Inicio (`viewInicio`, app.js)
- `body.home`: sin barra inferior (el aviso `#toast` baja). De arriba abajo: saludo (`.home-hi`, 28 px),
  última ruta (`.last-mini`: icono del lugar o de historial, texto en dos líneas, botones iguales `.lm-btn`
  **Ir** / **Vuelta** de 48 px de alto y `.lm-x`; al borrar, la siguiente reciente se marca `hid` y no se
  muestra hasta una búsqueda nueva), «Ir a…» (`.go-row`, círculos `.pic` de 58 px, se desliza
  de lado; «Añadir» con borde discontinuo), 6 accesos (`.acts`, rejilla de `--cols` columnas según el número, `actsCols()`: 6 → 3; círculo de 46 px con
  color propio y texto debajo; contador `.home-badge` en Avisos) y «Tus paradas».
- Colores de los accesos (`HOME_ACTS`): Mapa verde `#0a7d3e`, Cómo llegar azul `#1c7ed6`, Cerca naranja
  `#e8590c`, Líneas rosa `#c2255c`, Horarios morado `#7a3fe0`, Avisos amarillo (ocre `#b88a00` en claro, para
  llegar a 3:1 sobre blanco; `#f2b300` en oscuro, con `cd` → `--cd` en el `.pic`). Todos distintos entre sí.
  Con el modo de pruebas de la gamificación, **Logros** magenta `#b53bbd` (`JUEGO_ACT` en juego.js; `homeActs()`
  da la lista que se ve). Con 7 accesos la rejilla pasa a 4 columnas (4 + 3).
- Saludo (`.home-hi`) en una línea con `.hi-btn` (46 px, icono de ajustes) y su menú `.hi-menu` (filas de 48 px:
  Mis datos y Ajustes con su círculo gris; antes, «Todos los accesos» con icono de cuadrícula si hay alguno
  oculto). El menú es un paso de la navegación (`'m'`): Atrás lo cierra; un toque fuera solo lo cierra.
- Bloques de Inicio en el orden de `vigobus.home` (`homeConf()`). Todos los accesos ocultos: `.all-acts`, enlace
  pequeño a la derecha. Ajustes: filas `.hs-row` (casilla de 22 px, texto, ▲▼ `.fe-btn`).
- **Horarios** (`#/horarios`): título, explicación y listas de filas con círculo morado de reloj y flecha `›`
  (`.row > .chev`): Tus paradas, Cerca de ti y Por línea (número + recorrido, como la pestaña Líneas). Al
  pulsar Horarios en Inicio cambia de pantalla: antes solo se enfocaba el buscador y no se notaba el toque.
- Horario de una línea: botones `.seg` con los dos sentidos.

## Bienvenida y Primeros pasos
- `.welcome` (capa a toda pantalla, `role="dialog"`, foco en el título): tarjetas `.wl-list`, botones `.btn-primary`
  «Empezar» y `.wl-skip` «Saltar todo» del mismo tamaño (borde de 2 px en color de marca, para que se vea bien).
- `.first-steps` en Inicio (borde izquierdo de marca): filas `.fs-row` (casilla de 24 px, texto, botón «Saltar» de
  40 px), «Ocultar» en la cabecera y explicación de la ubicación `.fs-loc` con «Ahora no» / «Permitir».

## Cómo llegar (formulario)
- `.plan-form` compacto (campos de 44 px), menos margen en `#pfMode`, `.pf-toggle`, `.btn-primary` y lugares.
- Recientes plegada (`details.rec-fold`: **caja con borde**, icono de historial, «Recientes (N)» y `▾`; abierta,
  la lista queda pegada debajo) cuando hay origen y destino; `renderPlanExtras()` se repite al llegar los resultados.
- Título **«Rutas»** (`h2.res-title`) encima de los resultados, para que no parezcan parte de Recientes.
- `toast(msg, {label, run})`: aviso con botón (p. ej. «Deshacer»), 5 s.

## Convenciones visuales
- **Tipografía** (la del manual y la infografía): **Barlow** para el texto (16 px) y **Barlow Condensed**
  (`--display`) para títulos (`h2` 24 px, `h3` en mayúsculas), números de línea (`.chip`), minutos de
  llegada (`.eta .min` 26 px), horas de las rutas (`.j-times`), horario (`.dep`) y títulos de avisos.
  Letras guardadas en `app/fonts/` (woff2, juego «latin», 6 archivos, ~134 KB, licencia OFL en
  `fonts/OFL.txt`); `@font-face` al principio de `styles.css`, las dos más usadas con `preload` en
  `index.html` y todas en la caché del service worker. Si falta un carácter (p. ej. →), se usa la del sistema.
- Colores en `:root` (`--brand #0b5fa5`, `--ok`, `--warn`, `--star #f2b300`…), con **modo oscuro según el tema**
  de Ajustes (Claro / Oscuro / Como el sistema, `vigobus.theme`): `data-theme="dark"|"light"` en `<html>` (lo pone
  index.html antes de pintar y `applyTheme()` en app.js, que sigue al sistema en «Como el sistema»). Las reglas
  oscuras van con `:where([data-theme="dark"])` (sin sumar especificidad; antes eran `@media (prefers-color-scheme)`).
  El estilo del mapa es independiente del tema. Campos de texto a **16 px** (evita el zoom automático en móviles).
- Chips de línea con el color oficial de la línea.
- **Llegadas** (app.js): en la parada, filas `.live-row` (chip grande, «a X m · pasa a las HH:MM»,
  `.eta` con «N min» en una línea; clases `soon` ≤ 3 min y `now` = «Llegando», con `.wave`, punto que
  late). Cabecera «Llegadas en tiempo real» como etiqueta `.live-badge`. Favoritas y Cerca usan
  `livePill(e, compact)`: pieza `.lpill` línea + minutos; `compact` (Cerca) es discreta, sin recuadro.
  El punto no late con «reducir animaciones» (`prefers-reduced-motion`).
- **Separador entre filas** de las listas (`.list > * + *`): 1 px, color de `--line` al 70 %, muy suave.
  Va después de `.row` (que quita bordes) y no en `.timeline` (recorrido de una línea).
- Botones de acción en fila de tres (`.plan-btns.ico`, icono de 22 px encima del texto): parada =
  Horario (clock) / Cómo llegar aquí (flag) / Salir desde aquí (depart); lugar = Cómo llegar aquí /
  Salir desde aquí / Compartir (share).
- **Avisos de una parada o línea** (`renderAlertBox`): `<details class="alert-box">` cerrado al entrar,
  de una sola línea (44 px): triángulo en círculo amarillo claro, «N avisos de servicio · Ver cuáles» y
  flecha que gira. Fondo amarillo de siempre y raya izquierda de 4 px en amarillo anaranjado apagado,
  para que se vea sin quitar protagonismo a líneas y horarios. Abierto: todos los títulos (enlaces a
  `#/avisos/…`) y «Ver los avisos completos ›».
- Botón «Actualizar» con giro mínimo de 0,6 s (para que se note).
- **Entrada de pantallas**: al abrir una pantalla, su contenido aparece con fundido y deslizamiento de 10 px
  hacia arriba (0,22 s, escalonado unas centésimas: título primero). Solo en pantallas nuevas, no al repintar.
- **Siluetas de carga** (`.skel`): filas grises con brillo lento con la forma de una llegada (línea, texto,
  minutos) mientras cargan llegadas, horario programado, Cerca, Avisos y el horario completo; texto oculto
  «Cargando…» para lectores de pantalla. El círculo que gira (`.spinner`) queda para «Calculando rutas…» y la
  ruta compartida.
- Con «reducir animaciones» (`prefers-reduced-motion`) no hay entrada ni brillo.
- Avisos: toasts abajo; aviso de versión nueva fijo con «Recargar».

## Iconos de la interfaz
- **Sin emojis en la interfaz**: `icon(nombre)` (app.js, `ICON_PATHS`) da un SVG de trazo de 24×24 que toma el
  color del texto (clase `.ic`), del estilo de la barra inferior; inspirados en Lucide (licencia ISC).
  Nombres: walk, bus, pencil, pin, alert, clock, history, wheel, lock, settings, map, slow, share,
  download, upload, trash, home, work, study, gym, star, flag, depart. Se ven igual en todos los móviles y respetan
  paletas y modo oscuro.
- **Círculos de color** (`.pic`, `--c`): en oscuro, el color mezclado con un 28 % de blanco, como en la barra
  inferior (o `--cd` si lo trae, p. ej. Avisos), para que cada acceso coincida con su pestaña.
- **Lugares**: `placeIcon(nombre, sm)` (planner.js) = icono en un círculo de color suave (`.pic`, `--c`).
  Tipo por el nombre (`placeKind`): casa roja `#e03131` (antes naranja; el naranja es ahora de Cerca), trabajo marrón `#9c6b30`, estudios azul
  `#1c7ed6`, gimnasio morado `#7048e8`, otros estrella amarilla `#d9a400` (`PLACE_COLORS`).
- Se quedan como texto: ★/☆ de favoritas (decisión), → ✕ ✓ ▲▼, y los **emojis de los textos que se
  comparten** (WhatsApp…), donde no caben dibujos. El 🚌 de los marcadores del mapa, pendiente (mejora 6).

## Iconos de la app
Verde Vitrasa `#0a7d3e` (antes azul). `favicon.ico` (no se enlaza con `sizes="any"`: Firefox lo usaba para la pantalla de inicio y salía
un cuadrado gris), PNG 32/192/512, `apple-touch-icon` 180, manifiesto con iconos `any` y
`maskable` separados. Fuentes SVG en `app/icons/favicon.svg` y `maskable.svg`
(regenerar PNG con `rsvg-convert`). Iconos de accesos directos `sc-*.png` (96 px).
