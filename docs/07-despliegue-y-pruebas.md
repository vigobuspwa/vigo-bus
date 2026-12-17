# 07 · Despliegue, actualización y pruebas

## Publicación (GitHub Pages)
- Las incidencias automáticas (festivos) llegan al correo de la cuenta del proyecto.
- Repo `vigobuspwa/vigo-bus`, rama `main`. Pages en modo **GitHub Actions**; se publica la carpeta `app/`.
- Flujo `.github/workflows/pages.yml`, dos trabajos (separados porque `deploy-pages` a veces no
  encontraba el paquete subido en el mismo trabajo):
  1. **build**: **comprueba el código** (ESLint y Ruff, ver «Comprobaciones antes de publicar»);
     `python3 tools/build_data.py`, **comprueba los datos** (`tools/check_data.py`) y hace la **prueba rápida** de la app
     (si se va a publicar); si todo va bien y `app/data` cambió → commit del bot y push;
     **marca la versión** (`vigobus-<run_id>-<attempt>`) en `VERSION` de `sw.js` y
     `APP_VERSION` y `APP_BUILD` (fecha y hora) de `app.js`; sube el paquete. Si faltan festivos en `FESTIVOS`, abre una
     **incidencia** por correo (permiso `issues: write`; ver doc 03; si falla, no impide publicar).
  2. **deploy**: publica; si falla (fallos pasajeros de GitHub: paquete no encontrado, token que
     no llega a tiempo), **reintenta una vez al minuto** (`deploy1` → `deploy2`).
- Disparadores: `push` a `main`, **diario 04:17 UTC** (solo publica si cambian los datos) y manual
  (`gh workflow run pages.yml -R vigobuspwa/vigo-bus`).
- GitHub desactiva las tareas programadas tras 60 días sin actividad; reactivar en Actions.
- Acciones de GitHub usadas: `actions/checkout@v7`, `configure-pages@v6`, `upload-pages-artifact@v5` y
  `deploy-pages@v5` (todas con Node 24). Si el registro avisa de que una usa una versión de Node obsoleta,
  subirla a la versión mayor más reciente y leer antes sus notas de versión. `upload-pages-artifact` no sube
  ficheros ocultos (que empiezan por punto) desde la v4: `app/` no debe tener ninguno.
- Comprobar: `gh run list -R vigobuspwa/vigo-bus --limit 1` y `gh run watch <id> --exit-status`.

## Comprobaciones antes de publicar
Se ejecutan en el trabajo **build**, antes de guardar los datos y de publicar. Si una falla, la ejecución acaba en
error (llega el correo de GitHub), no se guarda ni se publica nada y la app sigue con la versión anterior.

| Comprobación | Qué mira | En local |
|---|---|---|
| Código de la app | ESLint (`tools/checks/check_code.mjs`) **solo con reglas de fallos seguros**, no de estilo: nombres sin definir, claves o `case` repetidos, asignar a una constante, código inalcanzable, `if (x = …)`… Los scripts de `app/` comparten variables globales: cada archivo se revisa sabiendo qué declaran los demás; `sw.js` se revisa aparte, como service worker. Las variables sin usar solo avisan | `npm ci --prefix tools/checks` (una vez) y `node tools/checks/check_code.mjs` |
| Scripts de `tools/` | Ruff con pyflakes, errores de sintaxis y bugbear (`tools/ruff.toml`) | `uvx ruff@0.17.7 check tools/` |
| Datos | `tools/check_data.py`: que estén los 5 JSON y se puedan leer; paradas con nombre, coordenadas en Vigo y líneas con viajes; colores `#rrggbb`; paradas de líneas y patrones que existen en `stops.json`; trazados que se pueden decodificar y caen en Vigo; índices de viajes, servicios y destinos dentro de rango; horas hasta las 36:00; que todos los viajes del horario estén en el calculador; mínimos absolutos (800 paradas, 35 líneas con servicio, 2000 viajes, 100 patrones, 1000 calles) y que paradas, líneas, viajes y calles no **bajen más de un 20 %** respecto al último commit (los patrones no se comparan: dependen de cuántas variantes de recorrido trae cada semana; el 2026-12-11 bajaron de 607 a 329 con todos los viajes) | `python3 tools/check_data.py` |
| Prueba rápida | `tools/checks/smoke.mjs` (Playwright con el Chrome del sistema): sirve `app/` en local y la abre a 375×812, en español y hora de Madrid, con la ubicación en el centro de Vigo. Recorre bienvenida («Saltar todo»), Inicio, Mapa, una parada con tiempo real, su línea y su horario, Horarios, Líneas, Cerca, Avisos, Cómo llegar, Mis datos, Ajustes, Todos los accesos y el buscador; calcula una ruta (`planTrips`, próximo miércoles 10:30) entre dos paradas de una línea; prueba el tema oscuro; instala el service worker y abre Inicio y una parada **sin conexión**. La parada y la línea salen de los datos del día (la parada con más líneas de la primera línea larga). Falla si una pantalla no muestra lo esperado, si la app avisa «No se pudo abrir esta pantalla» o si hay errores de JavaScript (los recursos externos cortados no cuentan). **Sin red**: tiempo real y avisos de ejemplo (`routeExternal`); mapa base, camino a pie y demás se cortan. Guarda capturas de lo que falla en `SMOKE_OUT`; en Actions se suben a la ejecución (artefacto «capturas-prueba-rapida», 7 días). Solo se ejecuta si se va a publicar | `node tools/checks/smoke.mjs` (`VER=1` muestra el texto de cada pantalla; necesita `chromium` o `google-chrome`, o su ruta en `CHROMIUM_PATH`) |

Solo **avisan** (no detienen la publicación): el calendario del GTFS caducado (la app usa el horario estimado),
bajadas de hasta un 20 % y las variables sin usar. Las versiones de ESLint y Ruff están fijadas
(`tools/checks/package-lock.json` y `ruff==0.17.7` en `pages.yml`): subirlas a propósito y volver a ejecutar en local.

Los horarios nuevos **solo se guardan** en el repositorio si pasan las comprobaciones de datos y la prueba rápida.
Si se cambia un texto que busca la prueba rápida (p. ej. «Cómo llegar» en Inicio, «Salir ahora» en Cómo llegar,
«Elige una parada» en Horarios, «Ver horario de salidas» en una línea, «Tema» en Ajustes), cambiarlo también en `smoke.mjs`.

**Si falla**: el registro de la ejecución (y las anotaciones del resumen) dicen archivo y línea; en la prueba rápida,
qué pantalla y qué se veía, y las capturas están en los artefactos de la ejecución. Si es un fallo
del código, arreglarlo y volver a publicar. Si fallan los **datos** en la ejecución diaria, la app sigue con los
horarios anteriores: mirar qué ha cambiado en el GTFS. Si el cambio es real (p. ej. Vitrasa quita muchas líneas
en verano), ajustar los mínimos o `MAX_BAJADA` de `check_data.py`; si no, esperar a que el Concello lo corrija
(la tarea vuelve a intentarlo cada día) o avisarle. Para probar con un GTFS concreto:
`python3 tools/build_data.py ruta.zip && python3 tools/check_data.py` (y `git checkout app/data` después).

## Versiones y actualización en el móvil
- En el repositorio `VERSION`/`APP_VERSION` valen `vigobus-dev` y `APP_BUILD` está vacío; **no cambiarlos a mano**.
  Al publicar, «Marcar versión» pone además en `APP_BUILD` la fecha y hora de Vigo (`TZ=Europe/Madrid`), que
  se ve en Ajustes → Ayuda («Versión del …»). Para comprobar la de la web: `curl -s …/app.js | grep APP_BUILD`.
- El service worker nuevo se activa solo; la app compara `APP_VERSION` con la del service worker
  (mensaje `'version'`) y, si difieren, muestra «Hay una versión nueva · Recargar». Se comprueba
  al volver a primer plano y cada 30 min.

**Comprobar una actualización en el móvil**: la versión instalada se ve al final de Ajustes. El aviso «Hay una
versión nueva · Recargar» solo sale si la app estaba **abierta o en segundo plano** al publicar; si se abre después,
ya carga la versión nueva (red primero) y no hace falta avisar. Prueba: dejar la app en segundo plano, publicar,
esperar a que la ejecución termine y volver a la app (comprueba al volver a primer plano y cada 30 min).

## Probar en local
```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory app
```
Abrir `http://localhost:8765` (mejor en tamaño de móvil, 375×812).
Antes de probar, borrar service worker y cachés antiguas:
```js
for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
for (const k of await caches.keys()) await caches.delete(k); location.reload();
```
Las funciones son globales: se pueden llamar desde la consola (`planTrips`, `viewRuta`,
`searchAddresses`, `state`…). Antes de publicar, ejecutar las comprobaciones (arriba): `node tools/checks/check_code.mjs` y `node tools/checks/smoke.mjs`.

## Rendimiento y batería (medido el 2026-12-01)
Chromium sin interfaz con `playwright-core` (instalado en una carpeta temporal y con `executablePath`
apuntando al Chromium del sistema), simulando un Pixel 7 con la CPU ralentizada 4 veces
(`Emulation.setCPUThrottlingRate`) y midiendo con `Performance.getMetrics` (`TaskDuration`). Son
cifras para comparar unas situaciones con otras, no las de un móvil real.

| Situación | Resultado |
|---|---|
| Arranque | ~0,3 s, ~10 MB de memoria JS |
| Mapa quieto | ~0 CPU |
| Parada con autobuses, animación a 4/s | ~1,4 s de CPU cada 30 s (casi todo, repintado) |
| Lo mismo sin animación | ~0,15 s cada 30 s |
| Tiempo real | ~8 KB cada 30 s |
| Datos comprimidos (gzip) | horario 372 KB · direcciones 282 KB · planificador 81 KB · líneas 35 KB · paradas 21 KB |
Conclusión: la animación de los autobuses era casi todo el gasto. Se bajó a 2/s y se para en segundo plano
(se comparó en vídeo 4, 2 y 1 por segundo: a 1/s los alcances se ven a saltos). El GPS solo se pide
puntualmente (`getCurrentPosition`, nunca `watchPosition`). Las teselas ya guardadas tampoco se vuelven a descargar (doc 02, service worker). La lógica del service
worker se puede probar en Node con `caches` y `fetch` simulados (el Chromium de pruebas no muestra sus peticiones).

## Problemas conocidos del entorno
- **Firefox para Android** (web añadida a la pantalla de inicio): al salir con Atrás desde el mapa
  muestra una pantalla gris vacía antes de cerrar. Es una entrada de historial de Firefox, fuera
  de la app; con Chrome no pasa. Recomendado instalar con Chrome.
- Los accesos directos del icono solo funcionan con la app instalada con Chrome (tardan en
  aparecer hasta que Chrome actualiza la app).
