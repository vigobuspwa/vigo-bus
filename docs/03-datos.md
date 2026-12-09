# 03 · Datos

## Fuentes
| Dato | Origen | Cuándo se usa |
|---|---|---|
| GTFS de Vitrasa (horarios, paradas, trazados) | `https://datos.vigo.org/data/transporte/gtfs_vigo.zip` | `build_data.py` (diario en Actions) |
| Callejero (calles + numeración con coordenadas) | `calles.csv` y `calles-numeracion.csv` en `datos.vigo.org/data/transporte/` | `build_data.py` |
| Festivos (Galicia + locales de Vigo) | Tabla `FESTIVOS` por año en `build_data.py`, copiada del **DOG** (ver abajo) | `build_data.py` |
| Festivos de respaldo | `https://date.nager.at/api/v3/PublicHolidays/{año}/ES` (globales o `ES-GA`), solo si falta el año en `FESTIVOS` | `build_data.py` |
| **Tiempo real** | `https://datos.vigo.org/vci_api_app/api2.jsp?id=CÓDIGO&ttl=5&tipo=TRANSPORTE-ESTIMACION-PARADA` | App, en directo |
| **Avisos** de transporte | `https://datos.vigo.org/data/avisos/avisos_transporte_es.json` | App, en directo |
| Camino a pie | `https://routing.openstreetmap.de/routed-foot/route/v1/foot/LON,LAT;LON,LAT` (FOSSGIS/OSRM) | App, al abrir «Ir andando» |

### Particularidades importantes
- **Código de parada**: la API de tiempo real usa el número público (el de la marquesina),
  que en el GTFS es `stop_code` (`P006930` → `6930`). En toda la app las paradas se
  identifican por ese número.
- La API de tiempo real responde en **ISO-8859-1**: se decodifica con `TextDecoder('iso-8859-1')`
  (`fetchLive` en app.js). Devuelve `{estimaciones:[{linea, ruta, minutos, metros}]}`. CORS abierto.
- **Línea «-»** en el tiempo real: buses sin número de línea, que no están en el GTFS (servicios especiales,
  refuerzos o idas y vueltas a cocheras; Vitrasa no lo documenta). Visto en la parada 14264 hacia
  «TORRECEDEIRA - J. DE LA FUENTE» («J. de la Fuente» = rúa de Jenaro de la Fuente). Ningún viaje del GTFS tiene ese
  destino; en ese orden (Torrecedeira → Urzáiz–Príncipe → Jenaro de la Fuente) pasan la A, la 15C, la 9B y la N4.
  El 2026-12-03 a las 9:15 no aparecía en ninguna de las 1.161 paradas. El campo `ruta` a veces trae el nombre de
  una parada en vez del destino de la línea (p. ej. 5A «Rúa da Travesía de Vigo, 220»).
- **Calendario del GTFS**: Vitrasa publica solo **una semana** de `calendar_dates`. La app usa las
  fechas exactas si el día está dentro de esa semana; si no, el mismo día de la semana; los
  **festivos** (fuera de esa semana) usan el horario de **domingo** (`serviceDay` en app.js). La
  pantalla Horario lo avisa («Horario estimado»). Copiar por día de la semana es correcto: Vitrasa tiene
  variantes reales por día (nocturnos N1/C1 y N4 de viernes y sábado, refuerzos distintos el miércoles…);
  quitar los servicios que no van todos los días borraría esos nocturnos. Riesgo que queda: un servicio
  especial de un solo día dentro de la semana publicada se repetiría cada semana.
- **Festivos dentro de la semana publicada** (`build_data.py`): si el GTFS publica un festivo de `FESTIVOS` con
  servicios de laborable, se cambia por el horario de domingo (la semana del 4 al 10 de diciembre de 2026 traía el
  8 de diciembre con laborable y domingo a la vez). Si un día de laborable solo aparece como festivo, su horario
  habitual se copia del laborable más cercano de la misma semana (martes ← miércoles) y se avisa en el registro.
- **GTFS «para Google»** (`https://datos.vigo.org/data/transporte/gtfs_vigo_google.zip`): el Concello lo prepara
  con un calendario extendido (`calendar.txt` por rangos; el 2026-12-03 cubría del 4-11-2026 al 3-5-2027). Mismos
  viajes, horas y paradas que el semanal, pero el calendario es **la semana publicada repetida**: no aporta nada
  que la app no haga ya y arrastra sus errores (esa semana, los servicios de domingo marcados también los
  **martes**, por el festivo del día 8). Solo marca algunos festivos (8 y 25 de diciembre). No se usa; según el
  Concello, el GTFS se actualiza cuando Vitrasa cambia los horarios. `build_data.py` acepta los dos formatos.
- **La web de Vitrasa no sirve como fuente secundaria** (mirado 2026-12-01): su servicio interno solo da
  horas de salida de cabecera por línea, llega ~1 semana adelante y devuelve días vacíos incoherentes.
- Horarios con horas ≥ 24:00 (madrugada) se tratan como del día anterior.
- Avisos: `resumen` viene en HTML; se convierte a texto con `DOMParser` (no se inyecta HTML). Es un **extracto
  cortado a longitud fija** (a veces empieza con restos de etiqueta, «e>», que se quitan); no hay enlace ni texto
  completo en los datos abiertos (tampoco en el CSV). El completo está en `https://www.vitrasa.es/avisos`, que no
  permite leerlo desde otra web (sin CORS): la app enlaza a esa página.
- Algunas líneas del GTFS tienen nombres con espacios/puntos raros (`" N1"`, `"U1 "`, `"15B."`);
  se recortan los espacios.

### Festivos: tarea anual
No hay datos abiertos con los festivos locales (ni en abertos.xunta.gal ni en datos.gob.es), y
Nager.Date tiene errores en los gallegos (en 2026 le faltaban el 19-03 y el 24-06; en 2027, el 19-03).
Por eso `FESTIVOS` se rellena a mano, desde el DOG, con dos publicaciones al año:
- **Junio-julio**: decreto del calendario laboral de Galicia → los 12 festivos en `"galicia"`.
- **Octubre**: «Resolución … festas laborais de carácter local para o ano AAAA» → la línea
  `NN. Vigo: …` (anexo IV, Pontevedra) en `"vigo"`. Cambian cada año (la Reconquista pasa al lunes
  si el 28 de marzo cae en domingo: 2027 → 29-03).
- Para encontrar el anuncio: sumario del día en `https://www.xunta.gal/dog/Publicados/AAAA/AAAAMMDD/Secciones2_gl.html`
  (sección III, Consellería de Emprego). P. ej. 2027: `…/2026/20261026/AnuncioG0767-161026-0001_gl.html`.
Si falta un año, se usa Nager.Date sin festivos locales y se avisa: si es el año en curso, o el
siguiente a partir de **noviembre**: aviso amarillo «Festivos» en la ejecución de GitHub Actions y
**incidencia (issue) «Añadir los festivos de AAAA»**, que llega por correo (paso «Avisar si faltan
festivos» de `pages.yml`; solo una abierta a la vez). Si no, solo en el registro. Al publicar los
festivos, **cerrar la incidencia**.

## `tools/build_data.py`
Uso: `python3 tools/build_data.py` (descarga) o `python3 tools/build_data.py ruta.zip`.
Si el callejero o los festivos fallan, avisa y **no** rompe la actualización de horarios.
Salida (JSON compacto) en `app/data/`:

### `stops.json` — `[[código, nombre, lat, lon, [idxLínea…]], …]`
Solo paradas con servicio. `idxLínea` = índice en `routes.json`.

### `routes.json` — `[{s, l, c, d:[{h, n, st:[códigos], p}]}]`
`s` nombre corto, `l` nombre largo, `c` color `#rrggbb`, `d` variantes por destino:
`h` destino, `n` nº de viajes, `st` paradas en orden, `p` trazado (polyline codificada, precisión 5,
simplificado ~4 m). Los trazados van en el sentido de la marcha (comprobado).

**Trazados corregidos.** El GTFS asigna a algunos viajes el trazado de otro recorrido: empieza y acaba a kilómetros
de sus paradas (en diciembre de 2026, 39 de 232 combinaciones línea–sentido–destino; en la app, 19 sentidos de 13
líneas: 11, 16, 23, 24, 28, 29, H2, 12B, 18B, C3d, C3i, 4C y 5A). `build_data.py` (`fix_shape`) comprueba cada
trazado con las paradas de su viaje: si más del 20 % quedan a más de 100 m, busca entre **todos** los trazados del
GTFS el que encaja (como mucho un 10 % de paradas lejos), lo **recorta** entre la primera y la última parada
emparejando las paradas en orden (así no vale el del sentido contrario por la misma calle ni se confunden la ida y
la vuelta en líneas que empiezan y acaban en el mismo sitio) y lo usa en `routes.json` y `planner.json`. Si ninguno
encaja, el trazado queda vacío (la app une las paradas). El registro de la generación dice cuántos se cambiaron
(«Trazados que no pasaban por sus paradas: N»). Si Vitrasa lo corrige, no se cambia nada.

### `schedule.json` — horario por parada
`{meta:{first_date,last_date,holidays:[AAAAMMDD]}, services:[[máscaraDías, [fechas]]],
headsigns:[…], trips:[[idxLínea, idxDestino, idxServicio]], stops:{código:[min, idxViaje, …]}}`
`máscaraDías`: bit 0 = lunes … bit 6 = domingo. En la última parada de cada viaje no se lista
salida.

### `planner.json` — red para el calculador
`{patterns:[[idxLínea, idxDestino, idxTrazado, [códigos], [[idxServicio, hora0, Δ1, Δ2…]…]]],
shapes:[polyline…]}` (trazados ya corregidos y recortados a las paradas del patrón, sin repetir). Un patrón = línea + secuencia exacta de paradas; los viajes llevan la hora
en la primera parada y los incrementos (minutos) hasta cada siguiente, ordenados por salida.

### `addresses.json` — callejero
`{base:[lat0, lon0], streets:[[nombreCompleto, [num, dLat, dLon, …]]]}` con coordenadas en
cienmilésimas de grado relativas a `base`; `num = 0` = punto sin número. ~1686 calles, 668 KB;
se descarga solo al buscar direcciones o mantener pulsado el mapa.

## Tamaños (aprox.)
stops 74 KB · routes 106 KB · schedule 1,2 MB · planner 464 KB · addresses 668 KB.
