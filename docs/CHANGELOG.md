# Historial de cambios

Formato: fecha · qué cambia (y por qué si no es obvio). **Añadir una entrada por cada cambio publicado.**
Lo más reciente, arriba.

## 2026-12-02
- **Arreglos leves**: las favoritas de Inicio se actualizan solas cada 30 s (como Cerca); el callejero se guarda al instalar, así que las direcciones se buscan sin conexión; foco visible en los campos de texto (anillo ámbar en el buscador, marca de color en Cómo llegar); los avisos caducan a medianoche en hora local (antes, en UTC, seguían una o dos horas); al importar una copia se descartan las búsquedas recientes mal formadas, que podían dejar Inicio sin pintar; un lugar con «uni» en el nombre (p. ej. «Comunidad») ya no lleva el icono de estudios; la bienvenida dice «Te damos la bienvenida a Vigo Bus». Documentación al día (doc 08, cifras de la infografía: 1.161 paradas y 45.190 portales) y comentarios del código. Manual (sin conexión) e infografía actualizados.
- Arreglo: con **«Caminar lo mínimo» y «Salir ahora»**, al llegar el tiempo real las rutas se reordenaban por hora de llegada y se perdía el orden por minutos a pie que anuncia el texto. Ahora se mantiene (a igualdad, manda la llegada estimada).
- Arreglos: la **copia de seguridad no incluía el estilo del mapa** (se guarda como texto plano y la exportación lo descartaba); ahora entra, se valida al importar y se aplica al momento. El **consejo «mantén pulsado el mapa»** salía a los 4 s de arrancar, tapado por la bienvenida o en Inicio, y quedaba como visto sin leerse: ahora sale la primera vez que se abre la pestaña Mapa.
- **Horario estimado, a la vista**: la parada decía «Horario teórico según el GTFS publicado» aunque Vitrasa no hubiera publicado el horario de hoy (ahora cubre del 20 al 26 de noviembre). La parada y las rutas muestran ahora el aviso «ℹ️ Horario estimado», como el horario completo. Si el horario no se puede cargar (primera vez sin conexión), Horario muestra un error con «Reintentar» en vez de quedarse cargando. Manual actualizado.
- **Líneas sin servicio**: el GTFS trae 15 líneas sin ningún viaje (LZD. PSA, TUR, MARISQUIÑO, variantes como «4A.» o «5B.» y una segunda «N1»). Salían en Líneas, Horarios y el buscador, y al tocarlas la app fallaba. Ahora no se muestran (quedan 44) y un enlace a una de ellas avisa y lleva a Líneas; la N1 apunta a la que tiene servicio. Además, si una pantalla falla, la app avisa y vuelve a Inicio, sin interrumpir el arranque (antes un enlace roto impedía la bienvenida, los avisos y el funcionamiento sin conexión). Manual e infografía: 44 líneas.
- **Documentación del proyecto en tono neutro**: `docs/` describe solo el proyecto (hoja de ruta en doc 09, razones de diseño en doc 08). El historial del repositorio se reúne en un único commit inicial.
- **Contacto**: botón «Escríbenos» en Ajustes → Ayuda, que abre el correo a `vigobus.pwa@gmail.com` con el asunto puesto (punto 3 de la auditoría). Correo propio del proyecto, no personal; sin enlace a GitHub. Manual actualizado (Dudas).
- **El proyecto se muda a una cuenta propia**: repositorio `vigobuspwa/vigo-bus` y app en **https://vigobuspwa.github.io/vigo-bus/**. Historial conservado, con los commits a nombre de «Vigo Bus» y las direcciones antiguas sustituidas; los PDF se quitan de los commits antiguos (llevaban la dirección vieja) y se regeneran. Al cambiar de dirección, los datos guardados no pasan solos: exportar la copia en la dirección vieja e importarla en la nueva.
- **Librerías del mapa servidas desde la propia app** (`app/vendor/`): Leaflet 1.9.4, MapLibre GL 4.7.1 y el puente 0.0.22, copiadas del paquete oficial de npm con sus licencias. Antes venían de cdnjs y jsDelivr, que recibían la IP de quien usa la app (punto 2 de la auditoría). Ya no se depende de esos servicios y no hace falta `integrity`. «Qué sale de tu móvil» (Mis datos) nombra ahora GitHub, que aloja la app, y aclara que la IP llega a cada servicio como en cualquier web. Mismas versiones; MapLibre, idéntico byte a byte; Leaflet, la compilación oficial en vez de la reminificada de cdnjs.
- **Privacidad: texto corregido sobre la ubicación** (lo detectó una auditoría externa). La bienvenida, Mis datos, el manual y la infografía decían que la ubicación «no se guarda ni se envía», pero «Ir andando» manda el origen y el destino exactos (a menudo, tu ubicación) al servicio de rutas a pie de FOSSGIS. Ahora dicen que no se guarda y que solo sale del móvil al abrir «Ir andando». Se envía sin redondear (decisión en doc 08).
- **Manual más corto**: de unas 2.360 a unas 1.200 palabras y de 11 a 7 páginas en PDF. Se quita lo que se descubre usando la app o describe detalles internos (el comportamiento de Atrás, tiempos de actualización, filas grises, el orden de los resultados, la caja «Recientes», los nombres de las 8 paletas…). «Diferencias entre navegadores» (tabla) se resume dentro de «Instalar»; «La pantalla» y «Mapa y búsqueda» se juntan; **Inicio pasa a ser el apartado 2** (es la primera pantalla); Ajustes se explica una sola vez (en Inicio); Dudas de 7 a 5; «Cómo leer los resultados» de 6 a 4 filas. Quedan 8 apartados. En el PDF los apartados ya no empiezan siempre en página nueva (`tools/export_pdf.mjs`). Mismo contenido en la versión azul. Infografía sin cambios.
- Pendientes: anotada la posibilidad de añadir Google Tag Manager y GA4 (con lo que habría que tener en cuenta).
- Arreglo: al repetir la bienvenida con todo ya hecho, «Empezar» llevaba a Inicio sin enseñar nada (la tarjeta solo muestra pasos pendientes). Ahora sale una vez «¡Todo listo! Ya tienes la app preparada.» con los pasos marcados; también al terminar el último paso. Manual actualizado.
- **Tema claro, oscuro o como el sistema**: nueva sección «Tema» en Ajustes, antes de los colores. Por defecto, como el sistema (cambia sola con el modo del móvil). El estilo del mapa sigue aparte. Entra en la copia de seguridad. Manual actualizado.
- **Repetir la bienvenida**: en Ajustes, nueva sección «Ayuda» con «Ver la bienvenida otra vez», por si te la saltaste. No borra nada de lo guardado. Manual actualizado.
- **Bienvenida la primera vez**: pantalla corta con lo que hace la app y la privacidad, con **Empezar** y **Saltar todo** igual de visibles. «Empezar» deja en Inicio la tarjeta **Primeros pasos** (permitir la ubicación —explicando antes para qué sirve—, guardar casa o trabajo, añadir una favorita), cada paso con **Saltar** y la tarjeta con **Ocultar**. La primera vez ya no se pide la ubicación nada más abrir. Quien ya usaba la app no la ve. Manual actualizado.
- **Elige qué sale en Inicio**: en Ajustes, nueva primera sección «Pantalla de Inicio» para mostrar u ocultar Última ruta, Ir a… y Tus paradas, ordenar los bloques con ▲▼ y elegir qué accesos se ven. Los ocultos siguen en Inicio → ⚙ → «Todos los accesos» (nueva pantalla); si se ocultan todos, Inicio muestra un enlace pequeño «Todos los accesos ›». Entra en la copia de seguridad. Manual actualizado.
- Arreglo: después de elegir Mis datos o Ajustes en el menú de Inicio, el primer toque en la pantalla siguiente no hacía nada.
- **Inicio más sencillo**: el saludo ocupa una línea (sin «¿A dónde vas hoy?») y lleva a la derecha un botón de ajustes con un menú: **Mis datos** y **Ajustes**. Quedan **6 accesos** en dos filas de 3, con su caja y tamaño (la rejilla se adapta al número). Editar y Actualizar de Tus paradas, igual. Manual actualizado.
- **Lugares en Mis datos con botón «Editar»**: la lista se ve sin controles; al pulsar «Editar» aparecen ✏️ ▲▼ ✕. «Hecho» guarda y Atrás sale deshaciendo los cambios, como en Tus paradas. Así no se cambian por error. Manual actualizado.
- **Ordenar y renombrar lugares en Mis datos**: cada lugar guardado lleva ✏️ (cambiar nombre; con Casa, Trabajo, Gimnasio… cambia el icono), ▲▼ (orden) y ✕ (borrar). El orden es el de «Ir a…» en Inicio y el de los botones de Cómo llegar. Se edita solo en Mis datos para no recargar Inicio. Manual actualizado.
- Arreglo: en Inicio, **Atrás dentro de «Editar favoritas» cerraba la app**. Ahora sale de la edición deshaciendo los cambios (aviso «Cambios descartados») y vuelve a Inicio; «Hecho» los guarda. Manual actualizado.
- **Recientes plegada como caja con borde** y título **«Rutas»** encima de los resultados (opción C de la maqueta): antes, plegada, parecía el título de lo que había debajo.
- **Cómo llegar más compacto**: campos de origen y destino más estrechos y menos espacio entre bloques; con origen y destino puestos, **Recientes se pliega** («Recientes (5) ▾»), así las rutas se ven sin desplazar. Arreglos: en Recientes el destino y el «desde…» salían pegados («Casadesde…»); no se guardan búsquedas con el mismo origen y destino («Tu ubicación desde Tu ubicación») y se borran las que hubiera; Recientes seguía a la vista con los resultados si el cálculo tardaba. Manual actualizado.
- Arreglo: si los datos llegaban muy deprisa (desde la memoria del móvil) antes de cargar todos los archivos de la app, podía arrancar a medias con un error. Ahora espera a tenerlo todo.
- **Avisos cortados**: los datos abiertos del Concello solo traen un resumen cortado a longitud fija (p. ej. «Desvío línea 6:» sin los desvíos). Ahora el texto cortado acaba en «…» y cada aviso lleva **«Ver el aviso completo en vitrasa.es»**, que abre la página de avisos de Vitrasa. Se quitan los restos de etiqueta del principio («e>»). Manual actualizado.
- **Pantalla Horarios**: el acceso «Horarios» de Inicio abre una pantalla propia con atajos al horario completo sin escribir: tus paradas, las 3 más cercanas y todas las líneas (con su recorrido). El buscador de arriba busca paradas y líneas. Antes solo se ponía el foco en el buscador y no se notaba que habías pulsado. En el horario de una línea, botones para cambiar de sentido. **Desde una parada, cada línea se abre en el sentido que pasa por ella.** Arreglo: «1 salidas» → «1 salida». Manual actualizado.
- **Atrás con el buscador escrito**: vacía el campo y quita los resultados, sin cambiar de pantalla; el siguiente Atrás ya va a la anterior. Tras tocar un resultado, Atrás vuelve a donde estabas antes de buscar. Antes Atrás cambiaba de pantalla con la búsqueda a medias, y era lioso. Manual actualizado.
- Arreglo: al borrar la última ruta con ✕ en Inicio, al volver a Inicio aparecía la anterior. Ahora la tarjeta no vuelve hasta que buscas una ruta nueva; las demás búsquedas siguen en «Recientes» de Cómo llegar. Manual actualizado.
- **Pantalla de Inicio**: la app abre en Inicio, una pantalla sin barra inferior con saludo, tu **última ruta** (12 h, con **Ir**, **Vuelta** y ✕ para borrarla), **Ir a…** con tus lugares en círculos de color y «Añadir», **8 accesos con icono** (Mapa, Cómo llegar, Paradas cerca, Líneas, Horarios, Avisos, Mis datos, Ajustes) y **tus paradas** con sus llegadas. «Favoritas» pasa a «Inicio» (primera pestaña) en la barra de las demás pantallas, y Atrás vuelve a Inicio en vez de al Mapa. «Horarios» abre el buscador para elegir parada o línea. Los lugares se borran desde Mis datos. El acceso directo «Favoritas» del icono pasa a «Mapa». Las búsquedas recientes guardan la hora (sin guardar la ubicación). Manual e infografía actualizados.
- **Buscador flotante sobre el mapa**: cuando se ve el mapa (pestaña Mapa, parada, línea, ruta) desaparece la franja verde de arriba; el buscador queda como una caja con sombra y el botón Atrás como un círculo, y el mapa gana ese espacio. Con el panel a pantalla completa y en las pantallas sin mapa, la barra verde de siempre. Manual actualizado.
- **Transiciones y siluetas de carga**: al abrir una pantalla, el contenido entra con un fundido y un pequeño deslizamiento (0,3 s). Mientras cargan las llegadas, el horario, Cerca o Avisos se ven filas grises con la forma de lo que va a aparecer, en lugar del círculo que gira. Sin animación si el móvil tiene «reducir animaciones». Manual actualizado.
- Pendientes: el punto 6 (marcadores del mapa) queda descartado por ahora tras ver la maqueta.
- **Cabecera de la parada**: los botones Horario, Cómo llegar aquí y Salir desde aquí llevan un icono encima del texto (reloj, bandera, flecha) y ya caben en una línea; igual en la ficha de un lugar (con Compartir). Las líneas siguen todas a la vista.
- **Avisos en desplegable**: en la parada y en la línea, los avisos ocupan una sola franja («5 avisos de servicio · Ver cuáles») que se abre para ver todos los títulos y el enlace a los avisos completos. Mismo amarillo, más discreto, para que destaquen las llegadas. Manual actualizado.

## 2026-12-01
- **Iconos en lugar de emojis**: Horario, avisos, Tu ubicación, Elegir en el mapa, Caminar lo mínimo, andando, Editar, Ajustes, Mis datos, copia de seguridad, Compartir… pasan a iconos de trazo del estilo de la barra inferior (iguales en todos los móviles, con el color de la paleta). Los **lugares** llevan su icono en un **círculo de color** según el tipo (casa naranja, trabajo marrón, estudios azul, gimnasio morado, otros amarillo), también en la chincheta del mapa. Los textos que se comparten mantienen sus emojis. Manual actualizado con los mismos iconos.
- **Llegadas más vistosas**: en la parada, número de línea grande, «pasa a las» junto a la distancia, minutos más visibles con margen, en ≤ 3 min en el color de tiempo real con un punto que late, y «Llegando» en vez de «Ya»; cabecera «Llegadas en tiempo real» como etiqueta. Favoritas: piezas línea + minutos. Cerca: versión compacta y discreta, con el nombre de la parada algo mayor. **Separador muy suave entre filas en todas las listas** (la regla existía pero estaba anulada). Manual actualizado.
- Arreglo: los botones de la parada y de un punto del mapa (Horario, Cómo llegar aquí…) tienen el texto centrado en vertical; los que eran enlaces lo tenían arriba.
- **Tipografía**: Barlow para el texto y Barlow Condensed para títulos, horas, minutos de llegada y números de línea (la del manual y la infografía). Texto un punto más grande (16 px) y minutos y horas más visibles. Letras guardadas en la app (`app/fonts/`), sin pedir nada a Google y disponibles sin conexión.
- **Botón Atrás como en una app**: cambiar de pestaña ya no deja pasos; dentro de una sección Atrás sube un nivel; al principio de una sección vuelve al Mapa; en el Mapa avisa «Pulsa Atrás otra vez para salir». Las paradas o puntos tocados en el mapa se sustituyen en vez de apilarse y no se repiten pantallas. Entrando por un acceso directo o un enlace, Atrás lleva al Mapa. Antes Atrás recorría todo lo visitado. Manual actualizado.
- **Datos y batería**: las teselas del mapa ya guardadas en el móvil se usan sin volver a descargarlas (las de OpenFreeMap llevan la versión del mapa en su dirección, así que no cambian; con un mapa nuevo se descargan solas). Antes se pedían a la red cada vez. La caché se recorta una vez por ráfaga y no con cada tesela.
- **Batería**: la animación de los autobuses en el mapa pasa de 4 a 2 veces por segundo y se para con la app en segundo plano. Medido: era casi todo el consumo de CPU con una parada abierta (análisis en doc 07, «Rendimiento y batería»).
- **Horario**: aviso «ℹ️ Horario estimado» si el día elegido no está en la semana que publica Vitrasa (se usa el habitual de ese día de la semana). Manual actualizado. Investigado: la web de Vitrasa no sirve como fuente secundaria (doc 03).
- Si faltan festivos, la tarea diaria abre una **incidencia** en GitHub («Añadir los festivos de AAAA»), que llega por correo; solo una abierta a la vez.
- Aviso «Festivos» en GitHub Actions si faltan en `FESTIVOS` los del año en curso, o los del siguiente a partir de noviembre.
- **Festivos corregidos**: tabla `FESTIVOS` por año en `build_data.py`, copiada del DOG, con los de Galicia y los locales de Vigo de 2026 y 2027. Nager.Date fallaba con los gallegos (19-03 y 24-06 de 2026; 19-03 de 2027) y el 28-03 fijo no servía en 2027 (Vigo: 29-03 y 16-08). Nager.Date queda solo de respaldo, con aviso.

## 2026-11-30
- El botón de ubicación centra tu posición en la parte visible del mapa, según el tamaño del panel.
- El mapa queda siempre a pantalla completa bajo el panel: al encogerlo ya está dibujado (no se ve recargar); paradas, líneas y rutas se centran en la parte visible.
- **Panel encogido**: tercer tamaño (franja con el título) para ver el mapa y los autobuses; arrastrar el asa hacia abajo; tocar la franja o Atrás lo devuelve a media pantalla.
- Documentación: Ajustes y paletas en 01-funciones; lista de funciones del README actualizada.
- Autobuses en el mapa: los saltos hacia delante se recorren deslizándose a velocidad constante en ~4,5 s; animación 4 veces por segundo.
- Autobuses en el mapa sin retrocesos: la API solo actualiza ~1 vez/min, así que los datos repetidos ya no se toman como nuevos; velocidad real; el bus espera en vez de volver atrás; emparejamiento por cercanía.
- **Autobuses en el mapa** (posición estimada con el tiempo real): al ver una línea, en el detalle de una ruta (tu bus destacado) y en una parada (el más próximo de cada línea). Consulta cada 10 s y movimiento suave. Tiempo real de parada cada 10 s.
- Arreglo: al cambiar de sentido en una línea, el selector ya no vuelve al principio ni el panel ampliado se reduce.
- **Paletas de colores** (Ajustes → Colores de la app): Vitrasa (verde, por defecto), Azul, Ría, Uva, Atardecer, Chicle, Noche y Alto contraste; contraste WCAG comprobado. Pantalla **⚙️ Ajustes** (paleta, estilo de mapa, caminar lo mínimo). App, icono y accesos directos en **verde Vitrasa**. Reintento automático de la publicación.
- PDF rehechos sin cortes feos (`tools/export_pdf.mjs`): infografía en una sola página tipo póster; manual en 8 páginas A4 con un apartado (o dos cortos) por página.
- Manual e infografía en **verde** (color de Vitrasa) como versión principal; las azules se conservan.
  PDF de ambos en `docs/pdf/`, generados con `node tools/export_pdf.mjs`. Regla: toda función nueva se refleja en manual e infografía.
- Manual: en iPhone la app funciona igual en Safari, Chrome y Firefox (mismo motor); instalar desde Chrome/Firefox requiere iOS 16.4+.
- Manual de uso (`docs/manual.html`), con diferencias entre navegadores, publicado como página.
- Infografía: letrero «VIGO BUS · Toda a rede» en vez de la línea C1.
- Infografía del proyecto (`docs/infografia.html`), publicada como página para presentarlo.
- Documentación completa del proyecto (`docs/`), con la regla de documentar cada cambio.
- **Mis datos**: ver lo guardado, exportar/importar copia de seguridad (combinar o sustituir), borrar.
- Rutas: la opción «muy justa» ya no baja al final; aviso destacado («Muy justo…»).
- **Rutas con tiempo real** («Salir ahora»): retraso/adelanto del primer bus, llegada estimada,
  aviso de transbordo en riesgo, reordenación.
- **Favoritas** con nombre propio y orden (Editar: ✏️ ▲▼ ✕).
- **Accesos directos del icono** (Ir a casa, Cerca, Ruta, Favoritas) y ruta `#/casa`.
- **Tiempo real en Cerca** (12 paradas más cercanas, cada 30 s).
- **Favoritas y lugares en el mapa** (★ dorada y chinchetas con icono).
- **Mantener pulsado el mapa** → dirección más cercana con opciones; compartir ubicación.
- Rutas: buses siempre visibles aunque sean más lentos (marcados) y opción **Caminar lo mínimo**.
- Guardar dirección con **estrella + atajos** Casa/Trabajo/Otro; lugares guardados resaltados en búsquedas.
- **Ir andando** pulsable con el camino real por las calles (FOSSGIS).
- Orden de rutas según el modo (ahora y llegar: por llegada; salir a: por duración).
- Rutas cortas: ir andando primero; «Estás a un paso» a < 150 m.
- Atrás reduce el panel ampliado; la primera entrada del historial es el mapa.
- Horario completo más claro (hora completa, franjas, empieza en la siguiente), botón Horario arriba
  y **panel deslizable**.
- **Horario completo** de parada y línea por días.
- **Festivos** con horario de domingo (Nager.Date + locales de Vigo).
- **Lugares guardados** y **búsquedas recientes**.
- **Compartir ruta** (enlace que abre la misma opción).
- **Modo oscuro** del mapa con más contraste.
- **Aviso de versión nueva** con Recargar (versión única por publicación).
- Botón **Actualizar** en paradas y favoritas; refresco al volver a la app.
- Iconos para pantalla de inicio (Firefox mostraba un cuadrado gris).
- **Direcciones** con el callejero, **flechas de sentido**, solo paradas de la línea, estilo Colorido por defecto.
- **Calculador de rutas** (RAPTOR).
- Publicación en dos trabajos (fallo intermitente de `deploy-pages`).
- Estilo Claro por defecto y favicon.
- Arreglo de toques en paradas (un solo canvas), selector de estilo del mapa, actualizaciones sin caché HTTP.
- Mapa OpenFreeMap, **avisos** de servicio y **actualización diaria** de horarios.
- Primera versión: mapa de paradas, tiempo real, horario, líneas, cerca, favoritas, búsqueda, PWA sin conexión.
