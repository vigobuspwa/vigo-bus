# Vigo Bus

**App:** https://vigobuspwa.github.io/vigo-bus/ · **Documentación técnica:** [docs/](docs/README.md)

PWA instalable en Android con los autobuses urbanos de Vigo (Vitrasa), a partir de los
datos abiertos del Concello de Vigo.

## Funciones
- **Mapa** con las ~1160 paradas, tus favoritas (★) y lugares guardados; mantén pulsado para usar cualquier punto.
- **Tiempo real** de llegadas por parada y **autobuses en el mapa** (posición estimada) al ver una línea,
  una ruta o una parada.
- **Cómo llegar**: rutas con y sin transbordos (salir ahora, salir a, llegar a), ir andando, «caminar lo
  mínimo», tiempo real del primer bus y compartir.
- **Horarios completos** por día (festivos con horario de domingo), **líneas** con su recorrido y sentido,
  **avisos** de servicio, **Cerca** con tiempo real.
- **Direcciones** del callejero, **favoritas** con nombre propio, **lugares** (Casa, Trabajo…), recientes.
- **Ajustes**: 8 paletas de colores (incluida alto contraste) y estilo del mapa (con modo oscuro).
- **Mis datos**: todo en el dispositivo, copia de seguridad, borrado. Funciona sin conexión.

Detalle completo en [docs/01-funciones.md](docs/01-funciones.md). Manual de uso e infografía en `docs/`.

## Estructura
- `app/` — la web app (estática, sin build). Es lo que hay que publicar.
- `app/data/` — JSON generados a partir del GTFS (`planner.json` es la red para el calculador de rutas) y del callejero (`addresses.json`).
- `tools/build_data.py` — regenera `app/data/` descargando el GTFS y el callejero actuales:

```bash
python3 tools/build_data.py
```

## Probar en local
```bash
python3 -m http.server 8765 --directory app
```
y abre http://localhost:8765

## Instalar en Android
Para que Chrome ofrezca "Instalar aplicación", la app tiene que servirse por **HTTPS**.
Opciones gratis: GitHub Pages, Netlify o Cloudflare Pages (publicando la carpeta `app/`).
Después, en el móvil: abre la URL en Chrome → menú ⋮ → **Instalar aplicación**.

## Actualización automática
El flujo `.github/workflows/pages.yml` se ejecuta cada día a las 04:17 UTC: descarga el
GTFS de Vitrasa, regenera `app/data/` y, si ha cambiado, guarda el commit y vuelve a
publicar la web. También se puede lanzar a mano desde la pestaña *Actions* de GitHub.

GitHub desactiva las tareas programadas tras 60 días sin actividad en el repositorio; si
pasa, basta con reactivarla desde *Actions*.

Los avisos y el tiempo real no necesitan actualización: la app los consulta en directo.

## Notas sobre los datos
- El GTFS publicado suele traer solo una semana de calendario. Fuera de esas fechas la app
  usa el horario del mismo día de la semana, y los festivos pueden no coincidir.
- Datos: Concello de Vigo (datos.vigo.org). Mapa: © colaboradores de OpenStreetMap.
