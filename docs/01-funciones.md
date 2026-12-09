# 01 · Funciones de la app

Barra superior: buscador (direcciones, paradas, líneas) y botón Atrás.

**Botón Atrás (como en una app, no como un historial)**: cambiar de pestaña no deja pasos; dentro de una
sección, Atrás sube un nivel (p. ej. Horario → parada → línea → Líneas); al principio de una sección,
vuelve a Inicio; en Inicio avisa «Pulsa Atrás otra vez para salir». Las paradas o puntos tocados en el
mapa se sustituyen entre sí; no se repiten pantallas (ir a una que ya está abierta más abajo vuelve a
ella). Panel ampliado o encogido: Atrás primero lo devuelve a media pantalla. **Con algo escrito en el
buscador, Atrás vacía el campo y quita los resultados** sin cambiar de pantalla (el siguiente Atrás ya
va a la anterior); tras tocar un resultado, Atrás vuelve a donde estabas antes de buscar. Si se abre la
app directamente en una pantalla (acceso directo, enlace compartido), Atrás lleva a Inicio.
La app abre en **Inicio** (sin barra inferior). En las demás pantallas, pestañas inferiores: **Inicio · Mapa · Ruta · Cerca · Líneas · Avisos**.

## Mapa (`#/mapa`)
- Todas las paradas (~1160) como círculos del color de la paleta (verde por defecto); las **favoritas** como ★ dorada y los
  **lugares guardados** como chincheta con su icono y su color (casa, trabajo, estudios, gimnasio, otros).
- Botón de capas: estilo del mapa (Claro, Colorido —por defecto—, Brillante, Oscuro, Básico).
- **Tu ubicación**: punto azul que se mueve contigo mientras ves el mapa (con el permiso ya dado; en segundo
  plano, en pantallas sin mapa o con el panel a pantalla completa se deja de pedir). Halo alrededor con la precisión que da el móvil (radio en metros, a escala
  del mapa). Sin posición nueva en 1 minuto, punto y halo en gris: es donde estabas, no donde estás.
- Botón de ubicación: centra en ti y activa **«Seguirme»** (botón relleno con el color de acento de la paleta,
  icono del color del fondo): el mapa te sigue. Se desactiva al arrastrar el mapa, al volver a tocar el botón o
  cuando la app lleva el mapa a otro sitio (abrir una parada, una línea, «Ver en el mapa»…).
- **Mantener pulsado** (o clic derecho) cualquier punto → se abre como dirección (ver «Lugar»).
  Un consejo lo explica una sola vez, la primera vez que se abre la pestaña Mapa.

## Buscador
- **Direcciones** del callejero de Vigo («urzaiz 12», «calle príncipe 5»…), **paradas** por nombre
  o número, y **líneas**. Lugares guardados: apartado «Tus lugares» y direcciones guardadas con ★.

## Parada (`#/parada/CÓDIGO`)
- Nombre, nº, estrella de favorita, nombre propio si lo tiene («★ Parada de casa»), líneas.
- Botones con icono encima del texto: **Horario · Cómo llegar aquí · Salir desde aquí**.
- **Descubrir** (gamificación, solo con su modo de pruebas; `juego.js`): en una parada aún no descubierta, 4.º botón
  con la pieza de puzle en magenta. Al pulsarlo, cuenta atrás de **10 s** en el propio botón (círculo que se llena;
  pasa a «Cancelar») mientras se lee la ubicación; cuenta la mejor lectura: se descubre si alguna con precisión de
  **25 m** o mejor la sitúa a **15 m** o menos. Una lectura precisa a más de 60 m lo para antes. Se cancela al
  tocarlo otra vez, al salir de la parada o al dejar la app. Resultados y errores en el aviso flotante: «¡Parada
  descubierta! Llevas N de 1154», «Estás a 50 m de esta parada. Acércate a la marquesina» (Reintentar), «El GPS no es
  lo bastante preciso ahora (±35 m)…» (Reintentar), sin ubicación o con «Usar mi ubicación» apagado → Ajustes. Con el
  modo de pruebas, el aviso añade la distancia y la precisión («🧪 9 m, ±6 m»). **Ya descubierta**: sin el botón y,
  bajo los botones, una frase fina sin enlaces: «Descubierta hoy» / «Descubierta el 8 de diciembre».
- **Subo** (gamificación, solo con su modo de pruebas): en la fila de llegada de un bus que llega en **2 min o
  menos** (no en los «-»; una por línea), etiqueta pequeña «Subo» debajo de los minutos (la fila crece unos 4 px; zona
  táctil invisible de unos 32 px de alto que no llega a los minutos; no abre la línea). Al tocarla, lectura rápida
  de la ubicación (la del mapa si es de hace menos de 30 s; si no, hasta 5 s): a 15 m o menos, con precisión de
  25 m o mejor, el viaje queda **en marcha** («Viaje en la 4C en marcha. Se confirmará cuando te alejes con el
  bus»). Lejos o GPS impreciso: aviso y no se gasta el intento. **Un «Subo» por parada cada hora**; durante 2 min
  la etiqueta pasa a «Cancelar» (devuelve el intento). «Subo» **no descubre** la parada. Un viaje en marcha a la
  vez: un «Subo» en otra parada confirma el anterior si cumple las condiciones (transbordo) o lo descarta.
  **Confirmación** en las 2 h siguientes con cualquier posición que lea la app (mapa, Descubrir, «Subo» o una
  lectura cada 30 s con la app abierta, y al volver a la app una enseguida y otra a los 22 s, para que baste con abrirla
  un momento en el bus; solo con el permiso ya dado): a más de 400 m de la parada, a menos de 80 m
  del recorrido de la línea (cualquier sentido; su trazado o la línea que une sus paradas) y más rápido que andando: a más de 7 km/h de media en línea recta
  desde «Subo», o a más de 12 km/h entre dos lecturas del viaje separadas entre 20 s y 3 min (estas lecturas solo
  están en memoria) → «¡Viaje confirmado en la 4C! Llevas N de 45 líneas» (🧪 con distancia, velocidad media,
  velocidad entre lecturas y distancia al recorrido). Pasadas 2 h, se borra.
- Avisos que la afectan en un **desplegable** discreto («5 avisos de servicio · Ver cuáles»), cerrado al
  entrar; al abrirlo, todos los títulos (cada uno lleva a Avisos) y «Ver los avisos completos». También en la línea.
- **Llegadas en tiempo real** (cada 10 s y botón Actualizar), horario
  programado de las próximas 2 h (con el aviso «ℹ️ Horario estimado» si Vitrasa no ha publicado el de hoy;
  cada salida se puede tocar, ver «Tocar una salida» en Horario completo). En el mapa, el **bus más próximo de cada línea** (posición aproximada).
- Cada llegada: número de línea grande, destino, «a 830 m · pasa a las 16:32» y los minutos («3 min») a la
  derecha. En ≤ 3 min, en el color de tiempo real con un punto que late; a 0 min, **«Llegando»**.
- Buses **fuera del horario publicado** (línea que no está en el GTFS; la API manda «-» en los que no llevan
  número): pastilla del color de la app con el número tal cual («-», leído «Sin número de línea») y «Fuera del horario publicado ·»
  delante de la distancia. No se dibujan en el mapa (no hay recorrido que seguir).
- **Tocar una llegada** abre su línea en el sentido de ese bus (`#/linea/IDX/SENTIDO/PARADA`, `dirForArrival()`:
  el sentido que pasa por la parada cuyo destino coincide con el del tiempo real; si no, el de `dirAtStop()`).
  Sin flecha «›»: la fila se oscurece al pulsarla, como el resto de listas. Los buses «-» no se pueden tocar.

## Horario completo (`#/horario/parada/CÓDIGO`, `#/horario/linea/LÍNEA/SENTIDO`)
- Selector de día (‹ › calendario, Hoy); indica tipo de día (festivo = horario de domingo).
- Salidas con hora completa y línea, agrupadas en Madrugada / Mañana / Tarde / Noche.
- Hoy empieza en la siguiente salida (recuadrada en verde); las anteriores, plegadas.
- En parada: filtro por línea. En línea: salidas desde la cabecera de ese sentido, con **botones para cambiar
  de sentido** (sustituyen la pantalla: Atrás no pasa por el otro sentido).
- Si el día no está en la semana que publica Vitrasa: aviso **«ℹ️ Horario estimado»** (se usa el horario
  habitual de ese día de la semana, o el de domingo si es festivo; si es hoy, invita a mirar el tiempo real).
  `estimateNote()` en `app.js` (lo usan `scheduleNote()` del horario, la parada y las rutas), estilo `.sched-note`.
- Si el horario no se puede cargar (primera vez sin conexión), mensaje de error con **Reintentar**.
- **Tocar una salida** (horario de una parada y «Horario programado» del panel de la parada) abre su línea en el
  mapa en el sentido de ese viaje, con la parada marcada (`#/linea/IDX/SENTIDO/PARADA`, como una llegada en tiempo
  real). El sentido sale del destino del viaje (`dirForArrival()` con su `headsign`). Se toca la casilla entera
  (hora y línea), sin cambiar su tamaño; se oscurece al pulsarla y encima va la frase «Toca una salida para ver su
  recorrido en el mapa» (`TAP_HINT`). `depLink()` en `app.js`; con una línea sin servicio esta semana la casilla no
  es enlace. Atrás vuelve al horario en el mismo día (`horarioState`). En el horario de una línea no: ya se viene
  de ella.

## Horarios (`#/horarios`, desde Inicio)
- Pantalla de atajos al horario completo sin escribir: **Tus paradas** (favoritas), **Cerca de ti** (las 3
  paradas más cercanas, si hay ubicación; se pide sin avisar si falla) y **Por línea** (todas, con su
  recorrido, porque hay variantes de nombre casi igual; abren el primer sentido).
- Aquí el buscador de arriba busca paradas y líneas y abre su horario («Busca una parada o línea»).
- Atrás vuelve a Inicio.

## Líneas (`#/lineas`, `#/linea/IDX[/SENTIDO[/PARADA]]`)
- Lista de las **líneas con servicio** (`activeLines()`; hoy 44). El GTFS trae además líneas sin ningún viaje
  (especiales, de temporada o variantes antiguas como «4A.» o una segunda «N1»): no salen en Líneas, Horarios ni el
  buscador; un enlace a una de ellas avisa («La línea … no tiene servicio esta semana») y lleva a Líneas. Si vuelven
  a tener viajes, aparecen solas. Con dos líneas del mismo número, `lineByName()` elige la que tiene servicio.
- En una línea: **sus autobuses en el mapa** (posición aproximada, cada 10 s, con movimiento suave), recorrido con **flechas de sentido**, solo sus paradas,
  selector de sentido/variante, avisos y enlace al horario.
- **Desde una parada**, cada línea se abre en el sentido que pasa por ella (si pasa en los dos, el que tiene
  más recorrido por delante: no el sentido en el que es la última parada). `dirAtStop()` en app.js.
- **Viniendo de una llegada** (`PARADA` en la ruta), esa parada se marca: en el mapa, círculo más grande del color
  de la app y sin flecha de sentido encima (`arrowAvoid`); en la lista, fondo suave, círculo grande y «Vienes de aquí»,
  y la lista baja sola hasta ella. Se mantiene al cambiar de sentido si la parada está en el otro. Atrás vuelve a la parada.

## Ruta — calculador (`#/ruta`)
- Origen/destino: Tu ubicación, paradas, direcciones, lugares guardados, elegir en el mapa
  (`#/ruta/elegir`), recientes y atajos de lugares (Casa…).
- **Recientes** (hasta 6, destino y «desde…» en dos líneas): con el formulario a medias, abierta; con origen y
  destino puestos (y con resultados), **plegada** en «Recientes (N) ▾» para que las rutas se vean sin desplazar.
  No se guardan búsquedas con el mismo origen y destino (las que hubiera se borran solas).
- Formulario compacto: campos de origen y destino de 44 px de alto y menos espacio entre bloques.
- Modos: **Salir ahora** · **Salir a las…** · **Llegar a las…** (±15 min).
- **🦽 Caminar lo mínimo**.
- Las dos casillas empiezan como diga **Ajustes → Rutas** (lo único que se guarda). Cambiarlas en Cómo llegar vale
  solo para la búsqueda en curso: si no coinciden con Ajustes, debajo sale «Solo para esta búsqueda. Para que se
  recuerde, cámbialo en Ajustes» (con enlace). Vuelven a lo de Ajustes al abrir la app o si ha estado más de
  30 min en segundo plano (no al ir a otra pestaña y volver).
- **🚌 Sin transbordos** (se combina con la anterior): solo opciones de un autobús. Si no hay
  ninguna directa cerca (paradas a menos de 900 m), se buscan **directos andando más** (paradas hasta a 1,2 km,
  30 min a pie como mucho en total): aviso «No hay autobuses directos cerca. Andando más, sí», minutos a pie
  resaltados y desglosados, y debajo «Hay N rutas con transbordo» con el botón **Ver rutas con transbordo**
  (desmarca la casilla y vuelve a buscar). Con «Caminar lo mínimo» no se amplía. Si tampoco hay directos así,
  «No hay autobuses directos en esa franja. Hay N rutas con transbordo» y el mismo botón. No se aplica al abrir
  una ruta compartida (nota en los resultados).
- Resultados: **Ir andando** siempre arriba (pulsable → `#/ruta/a-pie`, camino real por calles);
  opciones en autobús con y sin transbordos, etiqueta «🐢 Más lento que ir andando» si procede,
  aviso «ℹ️ Horario estimado» si el día no está publicado,
  y en «Salir ahora» estado en **tiempo real** del primer bus (a su hora / retraso / adelantado /
  transbordo en riesgo / «Muy justo»). Detalle en `#/ruta/N` con mapa, pasos, **Compartir** y
  **los autobuses que vienen a tu parada** (el tuyo, destacado; «Ver en el mapa» en la nota lo centra, porque lejos
  queda fuera de la vista del recorrido). Desde la hora de subir, **tu bus se sigue
  dibujando después de tu parada, hasta la de bajada**, sin textos (si vas montado, sobran).
- **Bus del transbordo**: con transbordo, desde la hora de subir al primer bus se dibuja también el del segundo
  tramo acercándose a la parada de transbordo (destacado, con una línea fina de puntos por donde llega), y la nota
  dice si llegas a enlazar: «Tu 5B llega a Praza de España en unos 9 min; tú, en unos 6» o, en ámbar, «Puede que
  pierdas el 5B: …», con «Ver en el mapa». A la hora de subir al segundo se sigue solo ese, como al primero.
- **Bus que empieza su recorrido en tu parada** (`fromPos === 0`) y sin dato de tiempo real: el tiempo real no lo da
  hasta que sale. Se explica en vez de «Sin tiempo real…»: «El 28 empieza en tu parada: sale a las 10:18» (resumen) y
  «La 28 empieza su recorrido en esta parada. Aparecerá en el tiempo real cuando salga.» (paso). Las circulares (C1)
  sí suelen tener dato en su primera parada, porque llegan de la vuelta anterior.
- **Bus que aún está acabando su recorrido anterior**: si tu parada está cerca del principio de la línea, el tiempo
  real lo sitúa antes del principio de tu recorrido (p. ej. el 4A a 2 km de Travesía de Vigo 7, que está a 1,7 km del
  inicio) y no se puede dibujar sobre él. La nota lo explica: «Tu 4A está acabando su recorrido anterior; aparecerá
  en el mapa cuando empiece el tuyo.» Desaparece en cuanto entra en el recorrido y se dibuja.
- Detalles del motor en [04-calculador-rutas.md](04-calculador-rutas.md).

## Lugar / dirección (`#/lugar/LAT,LON/ETIQUETA`)
- Estrella para guardar (atajos Casa / Trabajo / Otro nombre), Cómo llegar aquí, Salir
  desde aquí, **📤 Compartir** ubicación, paradas cercanas (≤ 600 m).

## Cerca (`#/cerca`)
- 25 paradas más cercanas; las 12 primeras con **llegadas en tiempo real** (cada 30 s;
  Actualizar vuelve a pedir la ubicación), en versión **compacta y discreta** («C1 3'», minutos en gris
  salvo ≤ 3 min) para que mande el nombre de la parada.

## Avisos (`#/avisos`, `#/avisos/LÍNEA`, `#/avisos/parada-CÓDIGO`)
- Avisos de transporte del Concello en directo, con contador de no leídos y etiqueta NUEVO.
- Los datos abiertos solo traen un **resumen cortado** a longitud fija: si no acaba en punto se le añade «…», y
  cada aviso lleva **«Ver el aviso completo en vitrasa.es»** (abre `https://www.vitrasa.es/avisos` fuera de la app).

## Bienvenida (solo la primera vez)
- Pantalla a toda la página (`showWelcome`): logo, «Te damos la bienvenida a Vigo Bus», tres tarjetas (tiempo real, cómo llegar,
  lo tuyo a mano), nota de privacidad y dos botones igual de grandes: **Empezar** (deja en Inicio la tarjeta
  «Primeros pasos») y **Saltar todo** (sin tarjeta). No sale a quien ya tenía favoritas o lugares.
- **Primeros pasos** (arriba de Inicio, opcional): Permite tu ubicación (al tocarla, explica para qué sirve y que no se
  guarda; «Permitir» / «Ahora no»), Guarda tu casa o tu trabajo (abre el buscador de lugares), Añade una parada
  favorita (lleva a Cerca). Cada tarea con **Saltar**; se marcan solas al hacerlas; **Ocultar** quita la tarjeta.
  Cuando no queda ninguna (p. ej. al repetir la bienvenida con todo hecho) sale **una vez** como «¡Todo listo!»
  con todo marcado, hasta salir de Inicio (`state.fsDoneShow`).
- **Ajustes → Ayuda → «Ver la bienvenida otra vez»**: la repite aunque ya haya datos (no se borra nada; solo cambia
  `vigobus.welcome`); con «Empezar» vuelve la tarjeta con todos los pasos (los ya hechos, marcados) y se va a Inicio.
- La primera vez **no se pide la ubicación al abrir**; tras «Ahora no» tampoco se pide al abrir mientras no haya
  permiso (se puede dar desde el botón de ubicación del mapa o Cerca).

## Inicio (`#/inicio`; `#/favoritos` antiguo lleva aquí)
- Pantalla principal, **sin barra inferior**. Atrás desde cualquier pestaña vuelve aquí; aquí avisa
  «Pulsa Atrás otra vez para salir».
- Saludo según la hora («Buenos días / tardes / noches»), en una línea, con un **botón de ajustes** a la derecha que
  abre un menú con **Mis datos** y **Ajustes** (Atrás o tocar fuera lo cierran; tocar fuera no pulsa lo de debajo).
- **Última ruta** (si se buscó hace menos de **12 h**): franja con el destino, la hora y el origen, y dos
  botones iguales: **Ir** (repite la ruta con la hora actual) y **Vuelta** (al revés). **✕** la quita y la
  borra de las recientes, con «Deshacer» unos segundos; la tarjeta no vuelve a salir (no «asciende» la
  anterior) hasta que busques una ruta nueva. Las demás siguen en «Recientes» de Cómo llegar. Si el origen era «Tu ubicación», la vuelta va al
  lugar guardado junto al que estabas (si lo había); si no, deja el destino por elegir.
- **Ir a…**: tus lugares en círculos de color (tocar = ruta desde donde estás) y **Añadir** (abre el
  buscador solo con direcciones: se guarda con la ☆).
- **6 accesos** en caja, en una rejilla que se adapta al número (6 → 3 + 3): Mapa, Cómo llegar, Paradas cerca,
  Líneas, **Horarios** (abre la pantalla Horarios: tus paradas, las cercanas y las líneas, cada una a su horario
  completo) y Avisos (con el número de no leídos). Mis datos y Ajustes, en el menú del saludo.
- Qué bloques salen, en qué orden y qué accesos: en Ajustes → Pantalla de Inicio.
- **Tus paradas**: favoritas con llegadas en tiempo real (cada 30 s, como Cerca) como **piezas línea + minutos** («C1 | 3 min»);
  **Editar**: nombre propio, ▲▼ ordenar, ✕ quitar; **Hecho** guarda y **Atrás deshace los cambios** («Cambios
  descartados») y vuelve a Inicio (antes Atrás cerraba la app).
- Los lugares se **ordenan (▲▼), renombran (✏️, el icono sigue al nombre) y borran (✕) en Mis datos** (`#/datos`),
  tras pulsar **Editar** (para no cambiarlos sin querer): **Hecho** guarda y **Atrás** sale deshaciendo los cambios.
  el orden es el de «Ir a…» y el de los botones de Cómo llegar. Al renombrar se actualiza el `atPlace` de las
  recientes (la «Vuelta»). Mis datos también permite ver, exportar/importar y borrar todo (doc 06). No hay botón
  de editar en Inicio, para no recargarlo.

## Ajustes (`#/ajustes`, desde Inicio)
- **Pantalla de Inicio** (la primera sección): casillas para mostrar u ocultar Última ruta, Ir a… y Tus paradas, y
  ▲▼ para ordenar los 4 bloques (también Accesos; el saludo va siempre arriba). **Accesos en Inicio**: una casilla
  por acceso. Se guarda al momento (`vigobus.home`). Los accesos ocultos siguen en Inicio → ⚙ → **Todos los
  accesos** (`#/accesos`, solo en el menú si hay alguno oculto); si están todos ocultos, Inicio muestra además un
  enlace pequeño «Todos los accesos ›» (Inicio no tiene barra inferior).
- **Tema**: Claro · Oscuro · **Como el sistema** (por defecto; cambia solo con el modo del móvil). El mapa conserva
  su estilo aparte.
- **Colores de la app**: 8 paletas (Vitrasa —verde, por defecto—, Azul, Ría, Uva, Atardecer, Chicle,
  Noche y Alto contraste). Cambian barra, botones, barra de estado y paradas del mapa; los colores de
  las líneas no. Detalle y contraste en [05-interfaz-y-mapa.md](05-interfaz-y-mapa.md).
- Estilo del mapa y cómo empiezan «Caminar lo mínimo» y «Sin transbordos» en Cómo llegar (allí se cambian solo para una búsqueda).
- **Ubicación**: estado del permiso (punto de color) y lo que se puede hacer en cada caso. **Sin decidir** (o el
  navegador no lo dice): para qué sirve y botón **Permitir** (hace salir la pregunta del móvil). **Permitida**:
  interruptor **«Usar mi ubicación»**; apagado (`vigobus.locOff`), la app no pide la ubicación aunque haya permiso:
  sin punto azul, Cerca lleva a Ajustes y «Tu ubicación» no se resuelve. Desplegable cerrado «Quitar el permiso del
  todo». **Bloqueada**: la web no puede volver a preguntar; pasos para cambiarlo. Pasos de Chrome (Android): ⋮ →
  Configuración → Ajustes de los sitios web → Ubicación → en «Permitido»/«Bloqueado», junto a la dirección de la
  app, ⋮ → Quitar (vuelve a «Preguntar antes», y entonces sirve «Permitir»). Se repinta con el `onchange` del
  permiso.
- **Ayuda**: «Ver la bienvenida otra vez» y **«Escríbenos»**, que abre el correo (`mailto:`) a
  `vigobus.pwa@gmail.com` con el asunto «Vigo Bus: sugerencia o error»; la dirección también se ve escrita
  (para quien no tenga app de correo). Está en la constante `CONTACT_EMAIL` de `datos.js`.
- Al final, la **versión** («Versión del 2 de diciembre de 2026, 23:09»; en local, «Versión de desarrollo»):
  fecha y hora de Vigo de la publicación (`APP_BUILD`), para saber si se tiene la última.
- **Modo de pruebas de la gamificación (oculto)**: **7 toques seguidos** en la versión (menos de 1,5 s entre uno y
  otro) lo encienden o apagan, como las opciones de desarrollador de Android. Desde el 4.º toque, un aviso cuenta
  los que faltan («🧪 Faltan 3 toques»); al 7.º, «Gamificación de pruebas: activada/desactivada». Encendido, encima
  de la versión sale «🧪 Modo pruebas: gamificación activada». Sirve para ir probando la gamificación mientras se
  construye: apagado (como lo tiene todo el mundo), la app se ve como si no existiera. Clave `vigobus.pruebasJuego`
  (doc 06); todo el código de la gamificación está en `juego.js`. No sale en el manual.
  - Con el modo encendido aparece el acceso **Logros** (pieza de puzle, magenta) al final de los accesos de Inicio,
    en Todos los accesos y en Ajustes → Pantalla de Inicio (se puede ocultar como los demás). Abre `#/logros`, de
    Si hay un viaje en marcha, una frase fina arriba. **Líneas en las que has viajado**:
    cuántas de las líneas con servicio, con barra, y el **álbum**: todas las líneas, en su color las conseguidas y
    con borde punteado gris las que faltan (cada una abre la línea). **Paradas descubiertas**: cuántas de cuántas
    (número grande y barra) y las 10 últimas con su fecha (cada una abre la parada). Con el modo apagado, `#/logros` lleva a Inicio. Ideas y estado en [10-ideas-gamificacion.md](10-ideas-gamificacion.md).

## Otros
- **Compartir ruta**: enlace `#/compartida?o=…&d=…&m=…&t=…&k=…` que abre la misma opción.
- **Accesos directos del icono** (Android/Chrome): Ir a casa (`#/casa`), Cerca, Ruta, Mapa.
- **Aviso de versión nueva** con botón Recargar.
- **Panel deslizable**: asa para pantalla completa; Atrás lo reduce.
- Funciona sin conexión (salvo tiempo real, avisos nuevos, camino a pie y zonas de mapa no vistas); el callejero
  se guarda al instalar, así que las direcciones también se buscan sin conexión.
