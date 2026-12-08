# 04 · Calculador de rutas (`app/planner.js`)

## Motor
**RAPTOR** (rondas = nº de autobuses) ejecutado en el navegador sobre `planner.json`.
Para cubrir una franja horaria se ejecuta una vez por cada hora de salida candidata (estilo
rRAPTOR): cada autobús que pasa por una parada de acceso dentro de la ventana. Tarda 50–250 ms.

- `buildNetwork`: índices de paradas, patrones, `stopPatterns` y **transbordos a pie** entre
  paradas a ≤ 350 m (rejilla espacial). Cada transbordo guarda `[parada, minutos, metros]`.
- `dayTrips(fecha)`: viajes que circulan ese día (y los del anterior que pasan de medianoche),
  por patrón y ordenados; caché de 3 días.
- `raptor()`: por ronda, recorre los patrones de las paradas marcadas; sube al primer viaje
  posible (búsqueda binaria); margen de 1 min en transbordos entre autobuses. Tras cada ronda,
  transbordos a pie **solo desde paradas a las que se llegó en autobús** (sin encadenar paseos).
- `rebuild()`: reconstruye el viaje (tramos `bus` y `walk`) desde las etiquetas.
- El final del viaje siempre es «bajar del bus y andar» (no se termina con un transbordo a pie).

## Parámetros (`PLAN`)
| Parámetro | Valor | Significado |
|---|---|---|
| `WALK_M_PER_MIN` / `WALK_FACTOR` | 75 / 1,3 | ~4,5 km/h; distancia recta × 1,3 |
| `MAX_ACCESS_M` | 900 | Paradas de acceso/salida (todas las del radio, sin tope de número) |
| `MAX_TRANSFER_M` | 350 | Transbordo a pie |
| `MIN_TRANSFER_MIN` | 1 | Margen al cambiar de bus |
| `MAX_BUSES` | 3 | Hasta 2 transbordos |
| `MAX_TRIP_MIN` | 150 | Duración máxima |
| `WINDOW_MIN` | 15 | ± sobre la hora pedida |
| `NOW_WINDOW_MIN` | 45 | «Salir ahora»: de ahora a +45 min |
| `MAX_ARRIVE_LOOKBACK` | 100 | «Llegar a las»: salidas hasta 100 min antes |
| `MAX_RUNS` | 260 | Máx. ejecuciones (se muestrean si hay más) |
| `MAX_RESULTS` | 10 | Opciones mostradas |
| `TRANSFER_PENALTY_MIN` | 5 | Un transbordo extra debe compensar 5 min |
| `MIN_BUS_SAVING_MIN` | 3 | Si el bus no ahorra esto frente a andar → «más lento» |
| `ALREADY_THERE_M` | 150 | Más cerca: «Estás a un paso», sin buscar bus |
| `MAX_DIRECT_WALK_M` | 2500 | Hasta aquí se ofrece «Ir andando» |
| `LESS_WALK_ACCESS_M` / `_TRANSFER_M` | 300 / 120 | Modo «Caminar lo mínimo» |
| `FAR_ACCESS_M` / `FAR_MAX_WALK_MIN` | 1200 / 30 | «Sin transbordos» sin directos cerca: paradas hasta 1,2 km, ≤ 30 min a pie en total |

## Filtrado y orden
1. Ventana: salidas (ahora/salir a) o llegadas (llegar a) dentro del margen.
2. Quitar opciones dominadas (salen igual o más tarde, llegan igual o antes, con ≤ buses y sin
   andar bastante más).
3. Quitar opciones con un transbordo de más que no ahorran ≥ 5 min por transbordo.
4. **No se quitan** las opciones más lentas que ir andando (movilidad reducida): se marcan
   `slowerThanWalk` («🐢 Más lento que ir andando»). «Salir ahora» compara **hora de llegada**
   con salir andando ya; los otros modos comparan **duración**.
5. Orden: **Salir ahora** y **Llegar a las** → por hora de llegada; **Salir a las** → por duración.
   Con «Caminar lo mínimo» → por minutos a pie.
6. `diversify` limita a 10 manteniendo las de menos transbordos y la más rápida.
7. **Sin transbordos** (`q.direct`): solo opciones de un autobús (`buses === 1`). Antes de quitarlas se cuenta
   cuántas con transbordo se habrían mostrado (`transfersHidden`, tras `diversify`), para el mensaje «Hay N rutas
   con transbordo» cuando no queda ninguna. El filtro va al final: los pasos 2 y 3 nunca quitan una opción de un
   autobús por otra con más, así que el resultado es el mismo que buscar solo directas. `setDirect()` lo guarda y
   vuelve a buscar.
8. **Directos andando más** (`q.far`): si tras el paso 7 no queda ninguna (y no está «Caminar lo mínimo» ni el
   destino a un paso), `planTrips` se llama otra vez con `far: true`: paradas de acceso y salida hasta
   `FAR_ACCESS_M`, RAPTOR con una sola ronda (`maxBuses = 1`) y se quitan
   las que pasan de `FAR_MAX_WALK_MIN`. El resultado lleva `far: true` (aviso y minutos a pie resaltados) y
   `transferWalk`, lo mínimo que caminan las rutas con transbordo ocultas, para decir «que caminan menos» solo
   si es verdad. Tarda poco: una ronda en vez de tres.

## Ir andando
Tarjeta siempre arriba (con horas). Pulsable → `#/ruta/a-pie`: pide el camino real a FOSSGIS
(polyline) y lo dibuja; si falla, línea recta discontinua y tiempo aproximado.

## Tiempo real en rutas («Salir ahora»)
`applyLiveToResults`: consulta el tiempo real de la parada del **primer autobús** de cada opción
(máx. 8 paradas, 5 s de límite), busca la estimación de esa línea más cercana a la hora
programada (−3 a +25 min) y calcula `j.live = {delay, busAt, missStop, risk, arrive}`.
Los siguientes buses se suponen a su hora. Se reordena por llegada estimada **sin mover al final**
las opciones «muy justas» (puede que sí llegue); con «Caminar lo mínimo» se mantiene el orden por minutos a
pie (y, a igualdad, por llegada estimada). Avisos: a su hora,
retraso, adelantado, «Muy justo» (recuadro rojo) y «puedes perder el transbordo».

## Compartir ruta
`#/compartida?o=lat,lon&on=etiqueta&d=…&dn=…&m=dep|arr&t=AAAA-MM-DDTHH:MM&k=firma`.
La firma (`journeySig`) = `línea@paradaSubida@horaSalida` de cada bus. Quien lo abre recalcula y
va a esa opción; si el enlace es de otro día, se usan las opciones de hoy a esa hora.
«Tu ubicación» se comparte como «Cerca de <parada>» pero con sus coordenadas.
Al abrirla se busca **sin «Sin transbordos»** (`direct: false`, `shared: true`), porque la ruta puede tener
transbordo; si la casilla está marcada, los resultados lo dicen.

## Otros
- `state.plan.from` por defecto = «Tu ubicación» (se resuelve con GPS al buscar).
- Elegir en el mapa: `#/ruta/elegir` + `state.plan.pick` (`'from'|'to'`); un toque elige punto o parada.
