# 06 · Datos de usuario y privacidad

**No hay servidor ni cuentas.** Todo lo del usuario está en `localStorage` del navegador, para el
origen `vigobuspwa.github.io`. Cada navegador (Chrome, Firefox) tiene sus propios datos.
Lectura/escritura siempre con `lsGet`/`lsSet` (app.js), que toleran fallos.

## Claves de `localStorage`
| Clave | Contenido | En la copia |
|---|---|---|
| `vigobus.favs` | `[código, …]` paradas favoritas, en el orden del usuario | Sí |
| `vigobus.favNames` | `{código: "Parada de casa"}` nombres propios | Sí |
| `vigobus.places` | `[{name, label, lat, lon, code}]` lugares guardados | Sí |
| `vigobus.recent` | `[{from, to, t, atPlace, hid}]` 6 últimas búsquedas («Tu ubicación» sin coordenadas). `t` = cuándo (Inicio muestra la última 12 h); `atPlace` = nombre del lugar guardado junto al que estabas, solo si lo había (para la vuelta); `hid` = no mostrarla en Inicio (tras borrar la última con ✕). **No se guarda la ubicación** | Sí |
| `vigobus.lessWalk` | `true/false` «Caminar lo mínimo» (solo desde Ajustes; en Cómo llegar se cambia sin guardar) | Sí |
| `vigobus.direct` | `true/false` «Sin transbordos» (solo desde Ajustes; en Cómo llegar se cambia sin guardar) | Sí |
| `vigobus.mapStyle3` | estilo de mapa elegido (texto plano, no JSON: `collectBackup` lo lee aparte; al importar se aplica al momento) | Sí |
| `vigobus.palette` | paleta de colores de la app (`vitrasa`, `azul`, `ria`…) | Sí |
| `vigobus.locOff` | `true` si en Ajustes se apagó «Usar mi ubicación» (la app no la pide aunque haya permiso). Es de cada móvil, como el permiso | No |
| `vigobus.welcome` | `{seen, card, skip}` si ya se vio la bienvenida, si se muestra «Primeros pasos» y las tareas saltadas | No |
| `vigobus.theme` | tema: `system`, `light` o `dark` | Sí |
| `vigobus.home` | `{order, hidden, hiddenActs}` qué sale en Inicio: orden de los bloques, bloques y accesos ocultos | Sí |
| `vigobus.avisosCache` | últimos avisos descargados (para sin conexión) | No |
| `vigobus.avisosVistos` | ids de avisos ya vistos | No |
| `vigobus.hintLongPress` | si ya se mostró el consejo de mantener pulsado | No |
| `vigobus.juego.paradas` | `[[código, 'AAAA-MM-DD'], …]` paradas descubiertas (gamificación) y el día, en el orden en que se descubrieron. Ni hora ni posición. **Pendiente** de entrar en la copia y en Mis datos antes de abrir la gamificación al público (doc 10) | Aún no |
| `vigobus.juego.lineas` | `[[línea, 'AAAA-MM-DD', n], …]` líneas con algún viaje confirmado: el primer día y cuántos viajes. Pendiente de la copia (doc 10) | Aún no |
| `vigobus.juego.viaje` | `{l, h, s, t}` viaje en marcha: línea, destino, parada y hora de «Subo». Se borra al confirmarse o a las 2 h | No |
| `vigobus.juego.subos` | `{parada: hora}` último «Subo» de cada parada (para la regla de una vez por hora; se descarta a la hora) | No |
| `vigobus.pruebasJuego` | `true` con el **modo de pruebas de la gamificación** encendido (oculto: 7 toques en la versión, en Ajustes); apagado, la clave no existe. Fuera del prefijo `vigobus.juego.*` para que borrar el progreso del juego no lo apague | No |

En `sessionStorage` (se borra al cerrar la app): `vigobus.nav`, la pila de pantallas para el botón
Atrás (`{i, stack:[{h, s}]}`), para que una recarga no la pierda. No es del usuario ni va en la copia.

**Si se añade una clave nueva:** añadirla aquí y, si es del usuario, a `BACKUP_KEYS` (datos.js).
La ubicación **no** se guarda (mientras se ve el mapa se sigue para mover el punto, solo en memoria; sin
mapa a la vista se deja de pedir). Solo sale del móvil, **exacta** (sin redondear), al abrir «Ir andando» con
«Tu ubicación» como origen o destino (a FOSSGIS, ver abajo) y en lo que el usuario comparte. Los textos
de la app (bienvenida, Mis datos), el manual y la infografía lo dicen así; si cambia, cambiarlos todos.
Gamificación (solo en pruebas): al pulsar **Descubrir** en una parada se lee la ubicación durante 10 s para medir
la distancia a la parada; no sale del móvil y solo se guarda la parada y el día. Al tocar **Subo** se lee unos
segundos; con un viaje en marcha (2 h como mucho), la app usa las posiciones que ya lee y, con la app abierta y el
permiso dado, una lectura cada 30 s (y, al volver a la app, una enseguida y otra a los 22 s), para confirmarlo. No se guarda ninguna posición: solo la línea y el día.

## Copia de seguridad (`app/datos.js`, pantalla `#/datos`)
Archivo `vigobus-copia-AAAA-MM-DD.json`:
```json
{ "app": "vigo-bus", "version": 1, "exported": "ISO", "data": { "favs": [], "favNames": {}, "places": [], "recent": [], "lessWalk": false, "mapStyle": "colorido" } }
```
`parseBackup` valida y sanea (paradas existentes, estilos de mapa conocidos, búsquedas recientes bien formadas, longitudes máximas). Importar: **Combinar**
(suma favoritas; lugar con el mismo nombre se sustituye) o **Sustituir todo**. «Borrar todos mis
datos» quita todas las claves `vigobus.*`.

## Qué sale del móvil
| A quién | Qué | Cuándo |
|---|---|---|
| Concello de Vigo (`datos.vigo.org`) | nº de parada; petición de avisos | Tiempo real / avisos |
| OpenFreeMap / OpenStreetMap | zonas del mapa vistas | Al usar el mapa |
| FOSSGIS (`routing.openstreetmap.de`) | coordenadas exactas de origen y destino (a menudo, tu ubicación) | Solo al abrir «Ir andando» |
| GitHub (`vigobuspwa.github.io`) | descarga de la app (aloja la web; ve la IP como cualquier web) | Al abrir la app o actualizarla |
| Vitrasa (`www.vitrasa.es`) | visita a su página de avisos (fuera de la app) | Solo al pulsar «Ver el aviso completo» |
| Quien reciba un enlace compartido | coordenadas de la ruta/ubicación | Al compartir |

Las letras (Barlow) y las librerías del mapa (Leaflet, MapLibre) van dentro de la app: no se piden a
Google Fonts ni a ningún CDN. Todos los servicios de la tabla reciben la IP, como en cualquier web.

Sin cookies, analítica, publicidad ni rastreo.
