# 08 · Decisiones de diseño

Cada decisión con su porqué. Antes de deshacer una, revisar el motivo.

| Tema | Decisión | Por qué |
|---|---|---|
| Tipo de app | PWA (web instalable), no app nativa | No había SDK de Android; más simple de publicar y actualizar |
| Alojamiento | GitHub Pages, repo público | Gratis, HTTPS (necesario para instalar), publicación automática |
| Cuenta del proyecto | Cuenta de GitHub propia (`vigobuspwa`), no una organización; commits a nombre de «Vigo Bus» | El proyecto va separado de cualquier cuenta personal. Se hizo al principio porque cambiar de dirección obliga a reinstalar y a pasar los datos con la copia |
| Mapa por defecto | OpenFreeMap **Colorido** (`liberty`) | Elegido tras compararlo con Claro. CARTO se descartó (pide clave) |
| Modo oscuro | Recolorear el `dark` de OpenFreeMap | El original no tenía contraste |
| Favoritas en el mapa | ★ dorada, no cambiar el color del círculo | Un círculo amarillo se confunde con líneas amarillas (C3…) |
| Guardar dirección | Estrella junto al nombre + atajos Casa/Trabajo/Otro (opción «A+D») | Coherente con las paradas; alternativa «B+D»: botón ⭐ Guardar en la fila de botones |
| Pulsar en el mapa | **Mantener pulsado**, no un toque | El toque se da sin querer al mover el mapa y ya abre paradas |
| Horario completo | Hora completa + línea, por franjas; hoy empieza en la siguiente salida | La rejilla «hora | minutos» parecía numeración de filas |
| Botón Horario | Arriba, en la fila de acciones de la parada | Antes quedaba escondido |
| Panel | Deslizable a pantalla completa; Atrás lo reduce | Media pantalla fija era incómoda para algunas personas |
| Ir andando | Siempre arriba y pulsable (camino real) | Era la mejor opción en trayectos cortos y pasaba desapercibida |
| Buses lentos | Mostrarlos siempre, marcados «más lento que ir andando» | Puede haber problemas de movilidad |
| Caminar lo mínimo | Opción que limita paradas a 300 m y transbordos a 120 m | Movilidad reducida |
| Orden de rutas | Ahora: llegada · Salir a las: duración · Llegar a las: llegada | Al salir ya, importa a qué hora llegas (incluye la espera) |
| Bus «muy justo» | No moverlo al final; aviso destacado | No sabemos si la persona llega a tiempo |
| Rutas a < 150 m | «Estás a un paso», sin buscar bus | No tiene sentido coger el bus |
| Festivos | Horario de domingo fuera de la semana publicada | Vitrasa solo publica una semana de calendario |
| Festivos | Tabla anual a mano desde el DOG (Galicia + Vigo); Nager.Date solo de respaldo | No hay datos abiertos de festivos locales y Nager.Date fallaba con los gallegos; buscar en el DOG a diario sería pesado y poco fiable. Recordatorio: incidencia en GitHub (llega por correo); sin buscador automático del DOG (tarea anual corta y documentada; se rompería si cambia la web) |
| Datos del usuario | Solo en el dispositivo; copia de seguridad manual | Privacidad; sin servidor. Sincronización descartada por ahora |
| Manual e infografía | Versión principal en **verde** (color de Vitrasa); azules guardadas por si acaso | El mismo verde que la app |
| Extensión del manual | Breve (~1.200 palabras, 8 apartados, Inicio el 2.º): cuenta qué se puede hacer, no cómo se comporta cada botón; sin Atrás, tiempos de refresco ni tabla de navegadores. Se mantienen «Caminar lo mínimo», «Cómo leer los resultados», la copia de seguridad y Dudas | Un manual corto se lee; lo que se descubre usando la app sobra. Al añadir funciones, documentarlas con la misma brevedad |
| Ubicación en «Ir andando» | Se envía **exacta** (sin redondear) a FOSSGIS y los textos lo dicen («solo sale del móvil si abres "Ir andando"») | Redondear a ~10 m apenas protege (sigue señalando el portal) y a ~100 m desvía el inicio del camino; mejor precisión con un texto veraz |
| Librerías del mapa | En el repositorio (`app/vendor/`), no en CDN | Privacidad (un tercero menos que ve la IP), sin depender de cdnjs/jsDelivr y sin `integrity`; ~1 MB más en el repositorio, que ya se guardaba en caché igual |
| Color de la app | **Verde Vitrasa** por defecto (también el icono) y 8 paletas a elegir en Ajustes, incluida Alto contraste | Coherencia con Vitrasa; que cada persona elija y que todas se vean bien (contraste comprobado) |
| Publicación | Reintento automático del despliegue | Evitar correos por fallos pasajeros de GitHub |
| Autobuses en el mapa | Solo al ver una línea, el detalle de una ruta o una parada (el más próximo por línea); cada 10 s con movimiento suave; «posición aproximada» | No recargar el mapa ni la API; sensación de seguir al bus |
| Panel encogido | Tercer tamaño (franja con el título) para ver el mapa; cada vista nueva empieza a media pantalla | Ver buses y mapa con una parada marcada; al abrir algo nuevo, ver su información |
| Animación de los autobuses | 2 veces por segundo y parada en segundo plano | Era casi todo el gasto de batería con una parada abierta; en vídeo, 2/s se sigue viendo suave y 1/s va a saltos al alcanzar. Reversible: `TICK_MS` en `livebus.js` |
| Botón Atrás | Como en una app: pestañas sin pasos, Atrás sube un nivel en la sección, raíz de sección → Mapa, en el Mapa aviso «Pulsa Atrás otra vez para salir»; paradas/puntos del mapa se sustituyen; sin pantallas repetidas; al volver a una pestaña se abre desde su principio | Antes Atrás recorría todas las pantallas visitadas como un historial. El aviso evita cerrar sin querer (personas mayores); volver al principio de la pestaña es más predecible |
| Tipografía | Barlow (texto) y Barlow Condensed (títulos, horas, minutos, líneas), guardadas en la app | La misma letra que el manual y la infografía; recuerda a letreros y marquesinas; elegida con maqueta antes/después. Dentro de la app para no pedir nada a Google y que funcione sin conexión |
| Llegadas | Parada: línea grande, «pasa a las» junto a la distancia, «N min» en una línea con margen; ≤ 3 min destacado con punto que late; «Llegando». Favoritas: piezas línea + minutos. Cerca: compacta y discreta | Maqueta antes/después: «5 min» en una línea se lee mejor que el número con «MIN» debajo; en Cerca, que no compitan con el nombre de la parada |
| Separadores en listas | Línea de 1 px muy suave entre filas de todas las listas (salvo el recorrido de una línea) | Ayudan a distinguir las filas; la regla existía pero estaba anulada |
| Iconos | SVG de trazo en lugar de emojis; lugares con icono en círculo de color suave según su tipo | Se ven igual en todos los móviles y siguen paletas/modo oscuro; el color ayuda a reconocer los lugares (idea del círculo inspirada en la app del Concello) |
| Barra visual en las rutas | Descartada por ahora (se mantiene «🚶3 › 5A › 🚶4», ya con iconos) | Vista en maqueta; no aportaba claridad |
| Cabecera de la parada | Todas las líneas a la vista (varias filas); botones con icono encima del texto | Ver todas las líneas de un vistazo ayuda a quien no conoce la parada o la ciudad; la fila deslizable se descartó en maqueta |
| Marcadores del mapa | Se quedan como están (🚌 con el número en la píldora de color; paradas del mismo tamaño) | Maqueta del autobús dibujado vista; no mejoraba lo actual. Paradas más finas serían más difíciles de tocar |
| Transiciones y carga | Entrada suave y corta de cada pantalla nueva; siluetas de carga en vez del círculo que gira | Vídeo antes/después visto y aprobado; la app se siente más fluida sin hacer esperar (0,3 s). Sin animación con «reducir animaciones» |
| Buscador sobre el mapa | Flotante (caja con sombra, sin franja verde) cuando se ve el mapa; franja verde en el resto y con el panel ampliado | Más mapa a la vista y aspecto más limpio, como las apps de mapas; maqueta aprobada. En el móvil instalado la barra de estado sigue verde |
| Pantalla de Inicio | La app abre en Inicio; Atrás vuelve a Inicio; Inicio sin barra inferior (B1) con saludo, última ruta, «Ir a…», 8 accesos con icono (incluidos Mis datos y Ajustes) y tus paradas; «Favoritas» → «Inicio» en la barra de las demás pantallas | Inspirada en la app del Concello: lo primero que ves es lo tuyo; iconos grandes y fáciles. B1 frente a B2 (sin barra en ninguna pantalla): se mantiene la barra dentro de las secciones para moverse rápido |
| Última ruta en Inicio | Franja estrecha 12 h con **Ir** y **Vuelta** como botones iguales y ✕ (borra, con Deshacer); texto no pulsable | 12 h mejor que «solo hoy»; estrecha para no restar a los iconos; dos botones iguales para que se entienda que son dos acciones. Para la vuelta desde «Tu ubicación» solo se guarda el nombre del lugar cercano, no la ubicación (privacidad) |
| Atrás con el buscador escrito | Vacía el campo y los resultados y te deja en la misma pantalla; el siguiente Atrás cambia de pantalla | Cambiar de pantalla con la búsqueda a medias era lioso |
| Avisos cortados | Enlace «Ver el aviso completo en vitrasa.es» en cada aviso y «…» si el texto está cortado (opción A); el texto completo dentro de la app (B) queda como pendiente opcional | Los datos abiertos solo traen un resumen cortado y vitrasa.es no se puede leer desde la app; A es sencilla y siempre está al día |
| Recientes en Cómo llegar | Abierta con el formulario a medias; plegada con origen y destino puestos; «Caminar lo mínimo» mantiene su explicación; sin desplazarse solo hasta las rutas | Que las rutas se vean de un vistazo; la explicación ayuda a quien tiene movilidad reducida; bajar solo despista |
| Estilo de Recientes plegada | Caja con borde + título «Rutas» sobre los resultados (C), frente a solo caja (A) o botón píldora (B) | Plegada con título gris parecía el encabezado de las rutas; la píldora se confundía con los lugares |
| Atrás en Editar favoritas | Sale sin guardar (deshace los cambios, con aviso); «Hecho» guarda | Atrás funciona como «cancelar» |
| Ordenar lugares | Solo en Mis datos (▲▼, ✏️, ✕), **tras pulsar «Editar»** (Hecho guarda, Atrás descarta); se refleja en Inicio y Cómo llegar | Sin botón «Editar» en Inicio para no recargarlo; el botón evita cambios por error |
| Inicio simplificado | Saludo en una línea; Mis datos y Ajustes en un menú (botón con icono de ajustes junto al saludo); 6 accesos 3 + 3 con caja y tamaño de antes; Editar/Actualizar con texto | Menos elementos sin perder claridad: las cajas distinguen los accesos de los lugares; los botones con texto se entienden mejor |
| Personalizar Inicio | Ajustes → Pantalla de Inicio (primera sección): mostrar/ocultar Última ruta, Ir a…, Tus paradas; ordenar los 4 bloques; accesos solo mostrar/ocultar. «Todos los accesos» (icono de cuadrícula) en el menú del saludo si hay alguno oculto (C) y enlace pequeño solo si están todos ocultos (A); sin aviso al cambiar | Menos elementos en Inicio sin quedarse sin salida (Inicio no tiene barra); la opción en el menú no añade nada visible |
| Bienvenida | Pantalla corta (A) + tarjeta «Primeros pasos» en Inicio (C) con la ubicación explicada antes de pedirla; «Saltar todo» igual de grande que «Empezar», «Saltar» en cada paso y «Ocultar» | Saltar pasos o todo tiene que verse bien; contexto rápido sin obligar a nada |
| Repetir la bienvenida | Botón en Ajustes → Ayuda, siempre disponible; no toca los datos | Por si se salta por error |
| Contacto | Botón «Escríbenos» (correo `vigobus.pwa@gmail.com`) en Ajustes → Ayuda; sin issues de GitHub | Un correo no exige cuenta para escribir; dirección propia del proyecto para no publicar una personal |
| Tema | Ajustes → Tema (antes de Colores): Claro · Oscuro · Como el sistema (por defecto); el mapa conserva su estilo | Mapa independiente para poder combinar (app oscura con mapa claro…) |
| Borrar la última ruta en Inicio | ✕ borra la ruta y oculta la tarjeta hasta la próxima búsqueda (marca `hid` en la siguiente); se siguen guardando hasta 6 recientes | Que no «ascienda» la anterior; guardar solo una ruta haría perder «Recientes» en Cómo llegar |
| Horarios en Inicio | ~~Abre el buscador~~ → **pantalla Horarios** (opción A): tus paradas, 3 cercanas, todas las líneas con recorrido; el buscador sigue | Solo con el foco en el buscador no se notaba el toque. Líneas en filas con recorrido y no en rejilla de botones: hay variantes de nombre casi igual (4A, 4A-, 4A.) |
| Sentido de la línea | Desde una parada, la línea se abre en el sentido que pasa por ella (el de más recorrido por delante); desde Horarios, el primero con botón para cambiar | Lo útil es el sentido que te recoge en esa parada |
| Avisos en parada y línea | Desplegable cerrado de una línea, amarillo de siempre con detalles naranjas suaves | Lo más importante en una parada son las líneas y los horarios; una primera versión más llamativa se llevaba la vista |
