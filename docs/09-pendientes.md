# 09 · Pendientes

Hoja de ruta del proyecto. Mantenerla al día: quitar lo que se termine (queda en el CHANGELOG) y añadir lo nuevo.

## Funciones
- [ ] **Idiomas**: gallego e inglés, con selector (castellano / galego / English) que se recuerde.
  Implica extraer todos los textos de la interfaz a un diccionario.
- [ ] (Opcional) **Texto completo de los avisos** dentro de la app: GitHub Actions descargaría cada hora
  vitrasa.es/avisos y guardaría el texto completo (plegado con «Ver más»). Depende de la estructura de esa
  página; hasta 1 h de retraso. Hoy: «…» y enlace «Ver el aviso completo en vitrasa.es».

## Datos
- [ ] **Cada año** (julio y octubre): añadir el año siguiente a `FESTIVOS` (procedimiento en doc 03). Si a partir
  de noviembre falta, GitHub Actions abre una incidencia.
- [ ] **Vigilar el horario de Vitrasa (GTFS)**: el 2026-12-01 seguía con la semana del 20 al 26 de noviembre
  (modificado el 19-11). Cuando haya historial, decidir si abrir una incidencia cuando pase X días sin cambiar.
- [ ] **Línea «-»** en el tiempo real: en la parada 14264 (Urzáiz – Príncipe) aparece un bus hacia
  «TORRECEDEIRA - J. DE LA FUENTE» cuyo número de línea llega como «-» desde la API del Concello. Averiguar
  qué línea es (¿por el destino?) y mostrar su número.

## Revisión del código (2026-12-02)
Fallos e incoherencias encontrados en una revisión completa. Hecho: líneas sin servicio y fallos de pantalla (CHANGELOG).
- [ ] **Horario estimado en la parada**: el GTFS cubre del 20 al 26 de noviembre; la parada dice «Horario teórico
  según el GTFS publicado» aunque sea estimado. Avisar como en el horario completo.
- [ ] **Horario sin datos**: si `schedule.json` no se puede cargar (primera vez sin conexión), Horario no muestra error.
- [ ] **Copia de seguridad**: `vigobus.mapStyle3` se guarda como texto plano y `lsGet` no lo lee, así que no entra en
  la copia (doc 06 dice que sí).
- [ ] **Consejo «mantén pulsado el mapa»**: sale a los 4 s de arrancar aunque no se vea el mapa (bajo la bienvenida o en
  Inicio) y queda marcado como visto. Mostrarlo la primera vez que se abre el mapa.
- [ ] **Caminar lo mínimo + Salir ahora**: al llegar el tiempo real, `applyLiveToResults` reordena por llegada y se
  pierde el orden por minutos a pie que anuncia el texto.
- [ ] Leves: callejero sin conexión si no se usó antes (no está en `SHELL`); campos de texto sin estilo de foco;
  favoritas de Inicio sin refresco automático; avisos caducados visibles hasta las 01:00-02:00 (fecha en UTC);
  búsquedas recientes importadas sin validar; «uni» en el nombre de un lugar da icono de estudios; «Bienvenido».
- [ ] Documentación: doc 08 (filas «Botón Atrás» y «Pantalla de Inicio» desfasadas); infografía «1.157 paradas»
  (hoy 1.161); comentarios de `app.js` («20 s», «8 accesos») y una línea sin efecto en `liveNoteHtml`.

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
- El tiempo real solo mide el primer autobús de una ruta; los siguientes se suponen a su hora.
- La posición de los autobuses es **estimada** (±250 m aprox.); dos buses muy seguidos pueden verse como uno.
