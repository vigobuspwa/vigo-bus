# 09 · Pendientes

Hoja de ruta del proyecto. Mantenerla al día: quitar lo que se termine (queda en el CHANGELOG) y añadir lo nuevo.

## Funciones
- [ ] **Idiomas**: gallego e inglés, con selector (castellano / galego / English) que se recuerde.
  Implica extraer todos los textos de la interfaz a un diccionario.
- [ ] (Opcional) **Texto completo de los avisos** dentro de la app: GitHub Actions descargaría cada hora
  vitrasa.es/avisos y guardaría el texto completo (plegado con «Ver más»). Depende de la estructura de esa
  página; hasta 1 h de retraso. Hoy: «…» y enlace «Ver el aviso completo en vitrasa.es».

## Calidad
- [ ] **Prueba rápida de la app** con Playwright en GitHub Actions, antes de publicar: abrir la app a 375×812,
  recorrer Inicio, una parada, Cómo llegar, Horarios y Ajustes, y fallar si hay errores en la consola o una
  pantalla no se dibuja. Complementa las comprobaciones de código y datos (doc 07).

## Datos
- [ ] **Cada año** (julio y octubre): añadir el año siguiente a `FESTIVOS` (procedimiento en doc 03). Si a partir
  de noviembre falta, GitHub Actions abre una incidencia.
- [ ] **Vigilar el horario de Vitrasa (GTFS)**: el 2026-12-01 seguía con la semana del 20 al 26 de noviembre
  (modificado el 19-11). Cuando haya historial, decidir si abrir una incidencia cuando pase X días sin cambiar.
  Según el Concello, se actualiza cuando Vitrasa cambia los horarios (no cada semana).
- [ ] **GTFS «para Google»** (doc 03): revisar si el Concello corrige los martes. Si su calendario fuera fiable,
  valdría para quitar el aviso «Horario estimado» durante meses (hay que mantener los festivos de `FESTIVOS`).
- [ ] **Línea «-»: averiguar qué servicio es.** La app ya lo muestra como «-» y «Fuera del horario publicado»
  (lo investigado, en doc 03). Para saber más: dejar un equipo consultando cada minuto, durante un día o más, la
  parada 14264 y alguna de Torrecedeira, y guardar cuándo aparece, con qué destino y por qué paradas pasa.
  También se puede preguntar al portal de datos abiertos del Concello.
- [ ] **Avisar al portal de datos abiertos del Concello de los trazados cambiados en el GTFS** (doc 03, «Trazados
  corregidos»): lista de combinaciones línea–sentido–destino con un `shape_id` que no pasa por sus paradas y el
  trazado que sí encaja. La app ya lo corrige al generar los datos.

## Por estudiar
- [ ] **Analítica de uso**. Si se plantea Google Tag Manager / Google Analytics 4, tener en cuenta:
  - La app dice que casi nada sale del móvil (Mis datos, doc 06, manual): habría que cambiar esos textos y la
    tabla «Qué sale del móvil».
  - En la UE, GA4 necesita **consentimiento previo** (banner de cookies con «Rechazar» igual de visible) y un
    aviso de privacidad; sin consentimiento no se cargaría nada (modo de consentimiento de Google).
  - Más peso y peticiones al abrir, y GTM permite cargar scripts de terceros sin tocar el código (riesgo).
  - Alternativas más ligeras y sin cookies: Plausible, Umami o GoatCounter (algunas sin necesidad de banner).
  - Qué medir: pantallas más usadas, búsquedas de rutas, uso de la instalación como app, errores.

## Ideas
- «Avísame cuando falten X minutos» (notificación). Sin servidor solo funciona con la app abierta
  o en segundo plano reciente; con un pequeño servidor (p. ej. Cloudflare Workers) sería fiable.
- Capas de otros transportes del portal de Vigo: aparcamientos con plazas libres, estaciones de
  tren, taxis, barcos de la ría.
- Guardar direcciones: alternativa «B+D» a la estrella (doc 08).

## Descartado por ahora
- Rutas con barra visual proporcional (probada en maqueta).
- Autobús dibujado como marcador del mapa (probado en maqueta); paradas más finas serían más difíciles de tocar.
- Sincronización entre dispositivos (requiere servidor y cuentas; descartada por privacidad).

## Problemas conocidos
- Firefox Android: pantalla gris al salir con Atrás (ver doc 07). No tiene arreglo desde la web.
- Samsung Internet (app instalada desde ese navegador): la barra de estado del teléfono tapa la parte de arriba
  de la app (el buscador sale cortado). Con Chrome se ve bien. Sin comprobar ni arreglar; posible causa,
  `viewport-fit=cover` en `index.html` (el teléfono dibuja la app bajo la barra y no da su alto).
- En la lista de rutas, el tiempo real solo mide el primer autobús; los siguientes se suponen a su hora (en el
  detalle, yendo en el primero, sí se ve el del transbordo). Con tres o más buses, solo se siguen los dos primeros.
- Tu ubicación en el mapa: probada solo con una posición simulada; queda comprobarla andando (precisión del halo,
  «Seguirme», punto gris sin señal y gasto de batería).
- Ajustes → Ubicación: la indicación para Firefox (candado → permiso de ubicación) no está comprobada en Android.
- La posición de los autobuses es **estimada** (±250 m aprox.); dos buses muy seguidos pueden verse como uno.
