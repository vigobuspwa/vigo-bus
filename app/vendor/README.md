# Librerías de terceros (servidas desde el propio repositorio)

Se sirven desde aquí y no desde un CDN para que ningún tercero reciba la IP de quien usa la app
y para no depender de que el CDN funcione (auditoría de privacidad del 2026-12-02, doc 08).
Copiadas sin cambios del paquete oficial de npm (`npm pack`, que comprueba la integridad), salvo
que se ha quitado la última línea `//# sourceMappingURL=…` (los `.map` no se incluyen).

| Carpeta | Paquete npm | Archivos | Licencia |
|---|---|---|---|
| `leaflet-1.9.4/` | `leaflet@1.9.4` (`dist/`) | `leaflet.js`, `leaflet.css`, `images/` | BSD-2-Clause |
| `maplibre-gl-4.7.1/` | `maplibre-gl@4.7.1` (`dist/`) | `maplibre-gl.js`, `maplibre-gl.css` | BSD-3-Clause |
| `maplibre-gl-leaflet-0.0.22/` | `@maplibre/maplibre-gl-leaflet@0.0.22` | `leaflet-maplibre-gl.js` | ISC |

**Para actualizar una librería**: crear una carpeta nueva con la versión en el nombre (así cambia la
dirección y no se mezcla con la caché vieja), cambiar `index.html` y la lista `SHELL` de `sw.js`,
probar el mapa en local y borrar la carpeta antigua.
