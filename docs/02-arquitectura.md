# 02 · Arquitectura

Web estática **sin build ni frameworks**: HTML + CSS + JavaScript clásico (scripts sin módulos
que comparten variables globales). Leaflet 1.9.4 para el mapa y MapLibre GL 4.7.1 (vía
`@maplibre/maplibre-gl-leaflet` 0.0.22) para las capas vectoriales, servidas desde `app/vendor/` (sin CDN; ver su README).

## Archivos
| Archivo | Papel |
|---|---|
| `app/index.html` | Estructura y orden de scripts |
| `app/styles.css` | Todos los estilos (tokens en `:root`, modo oscuro por `prefers-color-scheme`) |
| `app/darkstyle.js` | Recoloreado del estilo oscuro de OpenFreeMap (`darkStyleFrom`) |
| `app/app.js` | Núcleo: datos, mapa, router, vistas (inicio, mapa, parada, línea, cerca, avisos, búsqueda), tiempo real, panel deslizable, actualizaciones |
| `app/addresses.js` | Callejero: búsqueda, dirección más cercana, vista `#/lugar`, compartir ubicación |
| `app/horario.js` | Horario completo de parada y línea |
| `app/datos.js` | Mis datos (listado, copia de seguridad, borrado) y Ajustes |
| `app/juego.js` | Gamificación, en construcción: modo de pruebas oculto, acceso y sección Logros (`#/logros`). Ver doc 10 |
| `app/planner.js` | Calculador de rutas (motor + interfaz), lugares guardados, recientes, compartir ruta, ir andando, tiempo real en rutas |
| `app/livebus.js` | Autobuses en el mapa: posición estimada a partir del tiempo real (línea, ruta, parada) |
| `app/sw.js` | Service worker (caché y versión) |
| `app/vendor/` | Leaflet, MapLibre GL y el puente Leaflet–MapLibre, copiados del paquete oficial de npm con sus licencias; cómo actualizarlos, en `vendor/README.md` |
| `app/fonts/` | Tipografía Barlow y Barlow Condensed (woff2) y su licencia OFL (ver doc 05) |
| `app/manifest.webmanifest` | PWA: nombre, iconos (any/maskable), accesos directos |
| `app/data/*.json` | Datos generados (ver doc 03) |
| `tools/build_data.py` | Descarga GTFS, callejero y festivos → `app/data/` |
| `tools/check_data.py` | Comprueba que `app/data/*.json` están completos y son coherentes antes de publicar (doc 07) |
| `tools/checks/` | Comprobaciones con su propio `package.json` (no forman parte de la app): revisión del código con ESLint (`check_code.mjs`) y prueba rápida de la app en Chrome sin interfaz (`smoke.mjs`) (doc 07) |
| `tools/ruff.toml` | Reglas de Ruff para los scripts de `tools/` (doc 07) |
| `tools/export_pdf.mjs` | Exporta a PDF el manual y la infografía (docs/README.md) |
| `.github/workflows/pages.yml` | Actualización diaria y publicación (ver doc 07) |

**Orden de carga** (importa): `darkstyle.js → app.js → addresses.js → horario.js → datos.js → juego.js → planner.js → livebus.js`.
`app.js` termina llamando a `main()`, que es asíncrona y **espera a los datos y a `DOMContentLoaded`**
(cuando ya se han ejecutado todos los scripts). Antes solo esperaba a los datos: si llegaban muy deprisa
(desde la caché), `route()` podía llamar a `stopLiveBuses` (livebus.js) sin cargar y la app arrancaba a medias. `planner.js` crea `state.plan` al cargarse.
La primera vez (`welcomeFirstRun()`), `main()` muestra la bienvenida en vez de pedir la ubicación al abrir.

## Estado global (`state`, en app.js)
`stops` (array `{code,name,lat,lon,routes,n}`), `stopByCode` (Map), `routes`, `schedule`
(carga diferida), `userPos`, `liveTimer`, `view` (hash actual sin `#/`), `avisos`,
`mapStyle`, `vectorOk`, `refreshView` (función de refresco de la vista actual o null),
`favEdit`, `plan` (calculador: `from,to,mode,time,result,pick,lessWalk`), `searchMode` (`'horario'` en la
pantalla Horarios, `'place'` desde «Añadir» de Inicio; `endSearchMode()` lo devuelve al de la pantalla), `mapSeen` (el mapa se centra en ti la primera vez).

## Router (hash)
**Errores**: `route()` llama a la vista dentro de `routeView()` y recoge sus fallos (también los de las vistas
asíncronas): si la pantalla sigue a la vista, aviso «No se pudo abrir esta pantalla» y vuelta a Inicio. Así un
fallo en una pantalla no deja la app a medias ni, al arrancar, interrumpe el resto de `main()`.
**Navegación (botón Atrás como en una app)**: no se asigna `location.hash`; todo cambio de pantalla pasa
por `go(hash, {replace, sibling})` (los enlaces `<a href="#/…">` se interceptan en `initNav`). El
historial es la pila de la app: cada entrada lleva `{i}` y `nav.stack[i] = {h, s}` (`s`: `true` = paso del panel
ampliado o encogido; `'m'` = menú del saludo en Inicio (Atrás lo cierra); `'e'` = **modo edición** (favoritas en Inicio, lugares en Mis datos; `EDIT_KINDS`,
`startEdit(kind)`; Atrás → `editLeft()` restaura la copia `state.editSnap` tomada al entrar; «Hecho» → `endEdit(true)`); `'q'` = **paso de búsqueda**: se añade al escribir en el buscador, Atrás lo quita y
`onHistory` vacía el campo con `clearSearch()`; al tocar un resultado `go()` lo sustituye, como el del
panel; al borrar el texto a mano se quita con `history.back()`).
Reglas: la **base es Inicio** (`HOME = '#/inicio'`); las **pestañas** (`TAB_ROOTS`) van justo encima de Inicio y sustituyen a la de otra pestaña;
dentro de una sección se apila; `sibling` (parada o punto tocado en el mapa) sustituye a la parada o
punto abierto; si el destino ya está más abajo se vuelve a él (`navBackTo`, con `history.go` y el
`popstate` termina); `replace` para redirecciones. En la base (posición 0) Atrás avisa «Pulsa Atrás otra
vez para salir» y el siguiente sale. **Chrome se salta al ir atrás las entradas creadas sin un toque**:
por eso el paso extra de Inicio (y, en una entrada directa como `#/casa`, Inicio debajo) se añade al
primer toque (`navArm`, en `pointerup`), nunca al cargar. `popstate` → `onHistory()` → `route()` si cambió
el hash. La pila se guarda en `sessionStorage` (`vigobus.nav`) para sobrevivir a una recarga.

`route()` en app.js se ejecuta tras cada cambio de pantalla. Al entrar: limpia temporizador,
`refreshView`, buscador, banner de elegir; `showAllStops()`; luego despacha:

| Hash | Vista (archivo) |
|---|---|
| `#/inicio` (o vacío → se sustituye por `#/inicio`; `#/favoritos` redirige) | `viewInicio` (app); `body.home` oculta la barra inferior |
| `#/mapa` | `viewMapa` (app) |
| `#/parada/C` | `viewParada` (app) |
| `#/linea/I[/S[/P]]` | `viewLinea` (app); `S` = sentido (desde una parada, el que pasa por ella); `P` = parada de la que se viene al tocar una llegada (se marca «Vienes de aquí») |
| `#/accesos` | `viewAccesos` (app): los 6 accesos (`HOME_ACTS`), aunque estén ocultos en Inicio |
| `#/horarios` | `viewHorarios` (app): atajos al horario; el buscador queda en modo `'horario'` |
| `#/lineas` · `#/cerca` | app |
| `#/avisos[/LÍNEA \| /parada-C]` | `viewAvisos` (app) |
| `#/horario/parada/C` · `#/horario/linea/I/S` | `viewHorario` (horario) |
| `#/lugar/LAT,LON/ETIQUETA` | `viewLugar` (addresses) |
| `#/datos` | `viewDatos` (datos) |
| `#/ajustes` | `viewAjustes` (datos): pantalla de Inicio (`homeSettingsHtml`), tema, paletas, estilo de mapa, caminar lo mínimo, sin transbordos |
| `#/ruta` · `#/ruta/N` · `#/ruta/elegir` · `#/ruta/a-pie` | planner |
| `#/compartida?…` | `viewCompartida` (planner); se trata antes del `split('/')` |
| `#/casa` | redirige a `#/ruta` con destino «Casa» (acceso directo del icono) |

## Maquetación
`setLayout(mode)`: `'map'` (solo mapa), `'panel'` (panel a pantalla completa, mapa oculto),
`'split'` (mapa a pantalla completa con el panel encima, ~52 %; centrar con `focusMap`/`fitMap`). `setPanel(html)` pinta el panel y antepone el asa
del panel deslizable; al llegar a una pantalla nueva (otro `location.hash`) añade `#panel.enter` (entrada suave),
y también si se vuelve a pintar en menos de 0,4 s (la silueta sustituida enseguida); al repintar la misma pantalla,
no. `skel(n)` / `SKEL_CARD(n)`: silueta de carga de `n` filas. Clase `body.sheet-full` = panel ampliado (ver doc 05).

## Capas del mapa
`baseLayer` (MapLibre o teselas OSM), `stopLayer` (paradas, canvas), `lineLayer` (recorridos y
marcadores de la vista), `arrowLayer` (flechas de sentido), `favLayer` (★ y chinchetas).
**Un único renderer de canvas** para todo (si hay dos, el de arriba se traga los toques).
Funciones: `clearOverlay()`, `hideAllStops()`/`showAllStops()`, `addDirectionArrows()`,
`refreshFavLayer()`.

## Service worker (`sw.js`)
- `VERSION` = nombre de la caché; GitHub Actions lo sustituye en cada publicación (doc 07).
- Instala la lista `SHELL` (app, datos —también el callejero, para buscar direcciones sin conexión—, librerías).
  **En cada versión nueva no se descarga todo**: `vendor/` y `fonts/` (`KEEP`) se copian de la caché anterior (no
  cambian: la carpeta de cada librería lleva su versión; **si se cambia una letra, darle otro nombre de archivo**) y
  lo demás se pide con `cache: 'no-cache'`, así que lo que no ha cambiado vuelve como «304, sin cambios». Medido:
  en una actualización solo bajan el `sw.js` y lo que cambió. Esto también evita guardar copias viejas de la caché
  HTTP (GitHub Pages las da por buenas 10 min). App y datos: **red primero** (sin caché HTTP)
  y caché si no hay conexión. Teselas (`vigobus-tiles-ofm`, máx. 600, recortada una vez por ráfaga): las de OpenFreeMap con
  versión en la dirección (`/…/20261122_124456_pt/…`), fuentes, sprites y relieve se sirven de la caché
  **sin preguntar a la red** (no cambian; con un mapa nuevo cambia la dirección); el estilo, el índice
  `/planet` y las de OSM, de la caché y se actualizan por detrás. `datos.vigo.org`: solo red.
- Responde al mensaje `'version'` (lo usa la app para el aviso de versión nueva).
- **Al añadir un archivo JS/imagen nuevo, añadirlo a `SHELL`.**
