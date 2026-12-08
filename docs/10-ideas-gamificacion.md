# 10 · Ideas: gamificación

**Estado: empezada, paso a paso.** Banco de propuestas para convertir el uso del autobús en un juego
(colecciones, insignias, retos, resúmenes). No es una lista de tareas: lo que se haga se documenta en el resto de
documentos y queda anotado en «Hecho» (abajo).

## Hecho
- **Modo de pruebas oculto** (2026-12-08): 7 toques en la versión (Ajustes → Ayuda) lo encienden o apagan; solo con
  él encendido se verá lo que se vaya construyendo. Es un paso previo al interruptor público (E1), que se añadirá
  más adelante; al lanzar la gamificación, el modo de pruebas se quita. Detalle en doc 01 (Ajustes), doc 06
  (`vigobus.pruebasJuego`) y doc 08. Las claves del juego irán con el prefijo `vigobus.juego.*` (ver E5).
- **Acceso y sección «Logros»** (D5, 2026-12-08): acceso con **pieza de puzle** en magenta `#b53bbd`, al final de
  los accesos de Inicio (también en Todos los accesos y en Ajustes, ocultable). Abre `#/logros`, de momento «En
  construcción». Solo con el modo de pruebas. Horarios pasa a `#7a3fe0` para distinguirse. Código en `juego.js`.
  Opciones descartadas, en doc 08.
- **Descubrir paradas** (A4, 2026-12-08): botón «Descubrir» en la parada (10 s, 15 m, mejor lectura) y contador
  en Logros con las últimas descubiertas. Detalle en doc 01 (Parada) y doc 08. Clave `vigobus.juego.paradas`.
- **Viaje comprobado «Subo»** (A3, 2026-12-08): «Subo» en las llegadas, viaje en marcha y confirmación al
  alejarse con el bus; álbum de líneas en Logros. Reglas y cifras en doc 01 (Parada) y doc 08. Claves
  `vigobus.juego.lineas`, `vigobus.juego.viaje` y `vigobus.juego.subos`.

## Pendiente antes de abrir la gamificación al público
- Interruptor público (E1) y quitar el modo de pruebas (y las cifras 🧪).
- Progreso en la copia de seguridad (E4), en Mis datos (qué se guarda) y botón «Borrar mi progreso» (E5).
- Textos de privacidad (doc 06, Mis datos, manual, infografía): la ubicación se lee 10 s al pulsar Descubrir.
- Afinar con pruebas en la calle las cifras de Descubrir (15 m, ±25 m) y de «Subo» (2 min, 400 m, 80 m, 7 km/h, 2 h).
- Textos de privacidad: con un viaje en marcha, la app lee la ubicación cada 30 s con la app abierta.

Cada idea lleva un código (A1, B3…) para poder nombrar combinaciones («A2 + B1 + B6 + D2»). **Todas se pueden
combinar entre sí**: las de la sección A son la base sobre la que se apoyan casi todas las demás.

## Condiciones de partida
Cualquier versión debe respetar lo que ya es la app:
- **Sin servidor ni cuentas**: todo el progreso en `localStorage` (doc 06), en la copia de seguridad y en
  «Borrar todos mis datos».
- **Privacidad**: no guardar la ubicación ni un historial de movimientos sin decirlo con claridad (ver F1).
- **Accesibilidad y movilidad reducida**: nada que premie andar más ni que meta prisa (ver F3).
- **Discreta**: quien solo quiere ver cuándo pasa el bus no debe notarla (ver E1 y E2).

## A · Cómo sabe la app que se ha viajado (base)
Se pueden usar a la vez; cada viaje tendría un grado de «certeza».

| | Idea | A favor | En contra |
|---|---|---|---|
| **A1** | **Uso de la app**: paradas consultadas, rutas calculadas, horarios vistos | Funciona ya, sin pedir nada | Premia mirar la app, no viajar |
| **A2** | **Viaje declarado**: botón «Voy en este bus» en el detalle de ruta o en una llegada; al final, «¿Llegaste?» | Sencillo y honrado | Se puede hacer trampa (el juego es personal: no importa) |
| **A3** | **Viaje comprobado**: con la app abierta, si la posición avanza con el bus, el viaje cuenta como hecho | Más «real» | Gasta batería; solo se guardaría el resultado, nunca la ubicación |
| **A4** | **Paradas pisadas**: estar a menos de ~30 m de una parada la marca como visitada | Base del álbum (B1) | Es un historial de movimientos: ver F1 |

## B · Mecánicas

### Colecciones
- **B1 · Álbum de paradas**: las ~1160 paradas agrupadas por barrios o parroquias; completar un barrio. En el
  mapa, las conseguidas con otro aspecto.
- **B2 · Álbum de líneas**: «Has viajado en 12 de 44 líneas»; una pegatina por línea con su color.
- **B3 · Mapa que se descubre**: niebla sobre el mapa que se despeja por donde se ha viajado (a partir de los
  recorridos de las líneas, no del GPS).

### Logros
- **B4 · Insignias** con sabor local: *Madrugador* (bus antes de las 7:00), *Búho* (línea nocturna, N1),
  *Vuelta completa* (la C1 entera), *Transbordo perfecto* (llegar al segundo bus con margen), *Playero* (Samil
  en verano), *Fiel* (la misma ruta 10 veces), *Explorador* (10 barrios), *Todoterreno* (viajar con lluvia;
  solo con hora y fecha, sin pedir el tiempo a ningún servicio).
- **B5 · Niveles**: puntos por viaje y nombres de nivel (p. ej. Pasaxeiro → Habitual → Veterano → Lenda de
  Vitrasa).

### Constancia
- **B6 · Rachas semanales** (no diarias, que agobian): «4 semanas seguidas usando el bus», con un comodín por
  semana perdida.
- **B7 · Récords personales**: competir solo con uno mismo («tu mes con más viajes», «tu transbordo más rápido»).

### Retos
- **B8 · Reto de la semana, igual para todos sin servidor**: se genera a partir de la fecha (misma semilla en
  todos los móviles). Ej.: «Esta semana: sube a una línea que no hayas usado nunca».
- **B9 · Rutas temáticas** «Vigo en bus»: miradores, playas, museos, Castrelos… Lista preparada a mano con las
  paradas cercanas e insignia al completarla.

### Impacto
- **B10 · Contador verde**: CO₂ ahorrado frente al coche, km en bus, equivalencia en árboles.
- **B11 · Contador de ahorro**: lo que habría costado en coche o taxi (tarifas ajustables, sin cifras inventadas).
- **B12 · Metros andados** en los tramos a pie; opcional y desactivado con «Caminar lo mínimo» (ver F3).

### Mientras se espera
- **B13 · «¿Cuánto tarda?»**: apostar los minutos que faltan para el bus; el tiempo real dice si se acertó.
- **B14 · Preguntas sobre Vigo y sus buses**, solo si faltan más de 3 min («¿Qué línea va a Samil?», «¿Dónde está
  esta parada?» con un trozo del mapa).

### Resumen, mascota y compartir
- **B15 · «Tu año en bus»**: resumen anual (viajes, líneas, barrios, CO₂, parada favorita) como imagen
  generada en el móvil para compartir. Diciembre es el momento natural.
- **B16 · Mascota**: una gaviota viguesa o un autobusito que crece, se viste con las insignias y saluda en Inicio.
- **B17 · Compartir sin servidor**: insignia o resumen como imagen, o un enlace de reto («Te reto: 10 líneas
  este mes»). **Sin ranking global** (necesitaría servidor y cuentas).

## C · Recompensas
- **C1 · Desbloqueables**: paletas nuevas, iconos extra para los lugares, un estilo de mapa especial, marcos para
  la estrella de las favoritas. Nunca quitar nada de lo que ya hay.
- **C2 · Solo reconocimiento**: insignias y estadísticas, sin desbloqueos (lo más discreto).
- **C3 · Celebración al llegar**: aviso breve y confeti opcional, respetando «reducir movimiento» del sistema
  (`prefers-reduced-motion`); vibración opcional.

## D · Dónde se ve
- **D1 · Pantalla nueva** «Tus viajes» o «Logros» (`#/logros`).
- **D2 · Bloque en Inicio** («Esta semana: 5 viajes · racha 3 🔥»), ordenable y ocultable como los demás
  (`vigobus.home`).
- **D3 · Detalles en pantallas que ya existen**: en la parada, «¡Parada nueva para tu álbum!»; en la línea,
  «Te falta esta línea»; en los resultados de ruta, «Esta opción te da una insignia».
- **D4 · Solo dentro de Mis datos** (lo menos visible).
- **D5 · Sección propia con acceso en Inicio**: un acceso con **icono propio** entre los accesos de Inicio
  (y en «Todos los accesos»), que abre la sección de la gamificación. Todo lo del juego vive ahí: aunque esté
  activada, **no se mezcla con el resto de la app** ni la recarga. Es independiente del interruptor (E1):
  activada, el acceso aparece; desactivada, desaparece. Como los demás accesos, se puede ocultar o reordenar.
  Combinable con D1 (sería su pantalla) y, si se quiere algo más visible, con D2 o D3 como opciones aparte.

## E · Opciones para el usuario
- **E1 · Interruptor general** (decidir si viene encendido o apagado).
- **E2 · Intensidad**: Solo estadísticas / Estadísticas + insignias / Todo (retos, rachas, mascota).
- **E3 · Elegir piezas una a una** (rachas sí, mascota no…).
- **E4 · Copia de seguridad**: el progreso entra en la copia (`BACKUP_KEYS`) y en «Borrar todos mis datos».
- **E5 · Borrar solo los datos del juego**: botón «Borrar mi progreso» (o «Empezar de cero») que quita
  únicamente lo de la gamificación (viajes registrados, álbumes, insignias, rachas, retos, mascota) y deja
  intactos favoritas, lugares, recientes y ajustes. Sirve para empezar de cero o para borrar ese historial por
  privacidad sin perder el resto. Con confirmación clara de qué se borra y que no se puede deshacer (si no se
  ha hecho una copia antes). Para que sea fácil, todo el juego debería ir en claves propias de `localStorage`
  (p. ej. con el prefijo `vigobus.juego.*`), separadas de las demás. Estaría en la propia sección (D5) y en Mis
  datos. Desactivar el interruptor (E1) **no** borraría nada: al volver a activarlo, el progreso seguiría ahí
  (o, al desactivarlo, se podría preguntar si se quiere borrar también).

## F · Riesgos y cuidados
- **F1 · Privacidad**: guardar qué paradas se pisaron y cuándo es un historial de movimientos. Salidas
  combinables: (a) guardar solo códigos de parada, sin fecha; (b) guardar solo totales; (c) avisarlo claramente
  y dejarlo apagado por defecto. Cualquiera obliga a actualizar doc 06, Mis datos, el manual y la infografía.
- **F2 · Rachas que agobian**: semanales y con comodín.
- **F3 · Accesibilidad**: nada que premie andar más o meter prisa; con movilidad reducida, mismos logros y
  misma utilidad.
- **F4 · Que no estorbe**: E1 y E2.

## Combinaciones de ejemplo
| Paquete | Ideas | Esfuerzo |
|---|---|---|
| **Mínimo** | A2 + B2 + B10 + D5 + C2 (o D4 en vez de D5) | Bajo |
| **Explorador** | A2 + A4 (con F1a) + B1 + B3 + B9 + D1 + D3 | Medio |
| **Constancia** | A2 + B5 + B6 + B8 + D2 + C3 | Medio |
| **Fin de año** | A1 + B15 + B17 (solo con lo que ya se puede saber hoy) | Bajo |
| **Completo** | Todo, con E2 para elegir la intensidad | Alto |

## Por decidir antes de empezar
- ¿Merece la pena la gamificación en esta app, y con qué intensidad (paquete o combinación)?
- Detección de viajes: ¿A2 solo, o también A3 y A4?
- Privacidad (F1): qué se guarda exactamente y si viene encendido o apagado.
- Recompensas: ¿desbloqueables (C1) o solo reconocimiento (C2)?
- Dónde se ve: sección propia con su acceso (D5), bloque en Inicio, detalles sueltos o solo en Mis datos.
- Tono y nombres (castellano, gallego o mezcla; mascota sí o no).

Cuando se decida algo: maqueta antes/después, pasar las tareas a `09-pendientes.md` y registrar la decisión en
`08-decisiones.md`.
