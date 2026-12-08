# Documentación de Vigo Bus

Índice. Empieza por el documento del área en la que vayas a trabajar.

| Documento | Contenido |
|---|---|
| [01-funciones.md](01-funciones.md) | Qué hace la app, pantalla por pantalla, y cómo se comporta |
| [02-arquitectura.md](02-arquitectura.md) | Archivos, módulos, estado global, rutas `#/…`, maquetación, service worker |
| [03-datos.md](03-datos.md) | Fuentes de datos, `build_data.py` y formato de cada JSON |
| [04-calculador-rutas.md](04-calculador-rutas.md) | Motor RAPTOR, parámetros, filtros, orden y tiempo real |
| [05-interfaz-y-mapa.md](05-interfaz-y-mapa.md) | Mapa, estilos, capas, gestos, panel deslizable, convenciones visuales |
| [06-datos-usuario-privacidad.md](06-datos-usuario-privacidad.md) | `localStorage`, copia de seguridad y qué sale del móvil |
| [07-despliegue-y-pruebas.md](07-despliegue-y-pruebas.md) | GitHub Pages, Actions, versiones, cómo probar y trucos de depuración |
| [08-decisiones.md](08-decisiones.md) | Decisiones de diseño y su porqué |
| [09-pendientes.md](09-pendientes.md) | Tareas pendientes, ideas y problemas conocidos |
| [10-ideas-gamificacion.md](10-ideas-gamificacion.md) | Gamificación: banco de ideas y lo hecho hasta ahora (en construcción, oculta tras un modo de pruebas) |
| [CHANGELOG.md](CHANGELOG.md) | Historial de cambios |
| [manual-verde.html](manual-verde.html) | **Manual de uso (versión principal, en verde Vitrasa)** |
| [infografia-verde.html](infografia-verde.html) | **Infografía (versión principal, en verde)** |
| [manual.html](manual.html) · [infografia.html](infografia.html) | Versiones en azul, con el mismo contenido |
| [pdf/](pdf/) | Manual e infografía en PDF (versión verde). Se regeneran con `node tools/export_pdf.mjs` |

### Manual e infografía: mantenerlos al día
- Toda **funcionalidad nueva o cambio visible** debe reflejarse en el **manual** y, si cambia lo que
  se cuenta en ella (funciones, cifras, tecnologías), en la **infografía**.
- Se edita primero la **versión verde** (la que se usa). Las azules son la misma página con otros
  colores: si se mantienen, aplicar el mismo cambio de contenido (solo cambian los tokens de color
  del bloque `:root`).
- **Breve**: el manual cuenta qué se puede hacer, no cada detalle de comportamiento (decisión en
  doc 08). Añadir lo nuevo en una o dos frases dentro del apartado que toque.
- Después: regenerar los PDF con `node tools/export_pdf.mjs`.

**Regla:** todo cambio publicado actualiza el CHANGELOG y el documento afectado (regla del proyecto).
