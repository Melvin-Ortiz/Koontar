# Decisiones de arquitectura

Registro corto de las decisiones que dan forma a Koontar 2.0. Cada una dice qué se decidió,
por qué y qué cuesta. Una decisión nueva se añade al final; una que cambia se marca como
reemplazada y se enlaza con la que la sustituye.

## 1. Monorepo con npm workspaces

- **Decisión:** un solo repositorio con `apps/app`, `packages/core`, `packages/tokens` y
  `supabase/`, enlazados con npm workspaces.
- **Por qué:** la lógica de dinero (`core`) y los tokens de diseño (`tokens`) se prueban solos,
  sin la app, y la app los importa sin publicar paquetes. Un cambio en la base, la lógica y la
  pantalla entra en un solo pull request.
- **Costo:** un `package-lock.json` grande y una sola versión de cada dependencia para todo.

## 2. Expo universal (una app para teléfono, tablet y web)

- **Decisión:** Expo SDK 58 con Expo Router y react-native-web. La web se exporta como una sola
  página (`web.output: 'single'`).
- **Por qué:** el mismo código y los mismos componentes en Android, iOS y navegador; las
  personas usan Koontar en el teléfono y en la computadora.
- **Costo:** algunas piezas necesitan versión por plataforma (`*.native.ts`), y la web no tiene
  rutas prerenderizadas: todo se sirve desde `index.html`.

## 3. Supabase con RLS por espacio

- **Decisión:** todo dato del usuario cuelga de un **espacio** (personal o compartido). Las reglas
  de acceso (RLS) dejan ver solo los espacios de los que la sesión es miembro
  (`es_miembro`, `mis_espacios`, `exigir_miembro`).
- **Por qué:** compartir finanzas con la pareja o la familia es un espacio con dos miembros, no
  un caso especial. Las claves foráneas compuestas `(espacio_id, id)` impiden que una fila apunte
  a otra de un espacio distinto.
- **Costo:** cada tabla lleva `espacio_id` y cada referencia, dos columnas.

## 4. Escrituras por RPC idempotentes con `solicitud_id`

- **Decisión:** las tablas de dinero no tienen permiso de escritura para `authenticated`. Solo
  escriben funciones del servidor (`registrar_movimiento`, `editar_movimiento`,
  `crear_cuenta`, `mover_meta`, `pagar_cuota_san`, ...), en una transacción. Cada envío lleva un
  `solicitud_id` único; repetirlo devuelve lo ya creado (`unique (espacio_id, solicitud_id)`).
- **Por qué:** una regla de negocio vive en un solo lugar, la app no puede dejar el libro a medias
  y un doble toque o un reintento sin conexión nunca duplican un gasto.
- **Costo:** cada escritura nueva es una migración con su función y su prueba SQL.

## 5. Libro con partidas

- **Decisión:** cada movimiento tiene una o dos **partidas** (cuenta, importe con signo en la
  moneda de la cuenta e importe convertido a la moneda base). El saldo de una cuenta es la suma de
  sus partidas confirmadas; el saldo inicial es un movimiento de tipo `apertura`. La categoría
  vive aparte, en `movimiento_categorias`, para poder dividir un gasto o separar intereses.
- **Por qué:** no hay saldo guardado que pueda descuadrar; una transferencia o un pago de deuda
  son dos partidas del mismo movimiento.
- **Costo:** los saldos se calculan al leer; las lecturas (`saldos`, `inicio`, `resumen_periodo`)
  son funciones con índices pensados para eso.

## 6. Dinero exacto, nunca float

- **Decisión:** `numeric` en la base, texto decimal por la red y centavos en `bigint` en la app
  (`@koontar/core`). Solo se formatea al dibujar.
- **Por qué:** sumar `0.1 + 0.2` no puede dar un saldo raro.
- **Costo:** no se puede usar `Number()` sobre un monto; `npm run guardas` lo advierte.

## 7. Multimoneda con tasas del espacio

- **Decisión:** cada cuenta tiene su moneda; el espacio tiene una moneda base. La persona fija la
  tasa (`fijar_tasa`) y cada partida guarda la tasa con la que se convirtió. `tasa_vigente` usa la
  última tasa a esa fecha.
- **Por qué:** en RD se vive en pesos y en dólares, y la tasa que importa es la que la persona
  usó, no una de un servicio externo.
- **Costo:** sin tasa para una moneda, el servidor rechaza el movimiento (`tasa_requerida`) y la
  app tiene que pedirla.

## 8. El SAN es una cuenta

- **Decisión:** cada SAN vive en una cuenta de tipo `san`. Pagar una cuota es una transferencia
  hacia esa cuenta (ahorro); recibir el turno es una transferencia desde ella por el pozo completo (cuota por número de
  participantes); lo que queda por pagar deja la cuenta en negativo, como deuda.
- **Por qué:** el SAN es ahorro antes del turno y deuda después sin reglas especiales en los
  saldos ni en el patrimonio.
- **Costo:** los participantes y los pagos de otros se llevan aparte (`san_participantes`,
  `san_pagos`) y no mueven dinero propio.

## 9. Cierres de mes

- **Decisión:** `cerrar_mes` guarda un resumen y una reflexión del mes terminado en `cierres`.
  Con el mes cerrado, ninguna escritura acepta fechas de ese mes (`periodo_cerrado`); se puede
  reabrir con `reabrir_mes`, y queda en la bitácora.
- **Por qué:** los números de un mes revisado no cambian por accidente.
- **Costo:** corregir un mes cerrado pide reabrirlo primero.

## 10. Cola sin conexión

- **Decisión:** registrar un movimiento sin red lo guarda en una cola local
  (`apps/app/src/lib/cola.ts`, en `localStorage`; en el teléfono, respaldado por SQLite) con su
  `solicitud_id`, y se envía al volver la red. Si el servidor lo rechaza, queda marcado para que
  la persona lo revise o lo descarte.
- **Por qué:** registrar un gasto en el colmado no puede depender de la señal.
- **Costo:** solo los registros van a la cola; editar, borrar y el resto piden conexión.

## 11. Los estados de cuenta se leen en el equipo de la persona

- **Decisión:** el PDF, el Excel o la foto se abre en el navegador (pdf.js y las redes que
  leen letras, servidos por la propia app) y al servidor solo llegan los movimientos elegidos. Un solo lector
  sirve para todos los bancos: ubica las columnas por sus títulos y se comprueba con la
  aritmética del estado (cada balance sale del anterior, el final sale del inicial).
- **Por qué:** un estado de cuenta trae dirección, número de cuenta y toda la vida de una persona;
  no hace falta que salga de su equipo. Y un lector por banco se rompe cada vez que un banco
  cambia su papel: el que se apoya en la aritmética avisa cuando algo no cuadra.
- **Costo:** los PDF y las fotos solo se leen en la web; en la app instalada, por ahora, solo
  Excel, CSV, OFX y texto. Ver [importar-estados.md](importar-estados.md).

## 12. Traer historia no cambia el saldo de hoy

- **Decisión:** `importar_movimientos` corre hacia atrás el saldo inicial de la cuenta cuando los
  movimientos son de esa fecha o antes. Un pase entre cuentas propias que ya está en la otra
  cuenta se une en vez de crearse otra vez. Todo se deshace con `deshacer_importacion`.
- **Por qué:** quien abre su cuenta con el saldo de hoy ya contó todo lo anterior; sumarlo otra
  vez daría un saldo falso. Y pasar dinero de la nómina al ahorro no es ganar ni gastar.
- **Costo:** dos importaciones que comparten un pase se deshacen en orden, primero la más nueva.

## 13. Lo que se entiende solo nunca se guarda solo

- **Decisión:** "Anótalo por mí" (`features/anotar`) convierte una frase, un dictado, un aviso del
  banco, una factura o lo compartido desde otra app en borradores. La persona los ve y toca
  Guardar; hay Deshacer. Entender es lógica pura, sin servicio externo: la foto se lee en el
  equipo. De una factura electrónica se consulta su código QR en la DGII (decisión 37).
- **Por qué:** casi todo automático no puede costar un gasto inventado. Y así no se manda el
  dinero de nadie a un tercero para que lo lea.
- **Costo:** al dictar, la voz la convierte en texto el servicio del navegador; se dice en la
  pantalla.

## 14. Los avisos del banco entran por reenvío, no por acceso al correo

- **Decisión:** cada espacio puede crear una dirección secreta y reenviar allí los avisos de su
  banco. Resend los recibe, la función `supabase/functions/correo` comprueba la firma y llama a
  `recibir_correo` con la llave del servidor. Los correos con códigos de seguridad se descartan
  sin guardarlos; los demás se borran al revisarlos o a los 30 días.
- **Por qué:** entrar al correo de alguien pide un permiso enorme y la verificación de Google.
- **Costo:** el aviso pasa por Resend y por el servidor de Koontar. La pantalla solo aparece con
  `EXPO_PUBLIC_BUZON_DOMINIO`. Ver [avisos-por-correo.md](avisos-por-correo.md).

## 15. La tasa del día viene del Banco Central

- **Decisión:** `api/tasa` pide la tasa de referencia del Banco Central (por Frankfurter) y la app
  la guarda en el espacio una vez al día, para las monedas que usa. Una tasa puesta a mano apaga
  la automática.
- **Por qué:** nadie se acuerda de cambiar la tasa, y con una vieja el patrimonio miente.
- **Costo:** es la de referencia, no la de cada banco. El Banco Central permite el uso informativo
  citando la fuente; un uso comercial pide su permiso.

## 16. Las notificaciones van cifradas y sin servicio de terceros

- **Decisión:** Web Push directo. Cada hora la base crea los avisos y llama a
  `supabase/functions/notificar`, que los cifra para cada navegador y se los entrega a Google,
  Apple, Mozilla o Microsoft. Las llaves se crean solas y viven en la base, donde la app no llega.
- **Por qué:** los avisos dicen qué debes y a quién. Con el cifrado del estándar, el servicio que
  los entrega no puede leerlos, y no hay otra empresa en el medio ni otra cuenta que pagar.
- **Costo:** en iPhone solo funciona con Koontar en la pantalla de inicio (iOS 16.4 o más). La
  versión de tienda necesitará además el envío nativo. Ver [lanzamiento.md](lanzamiento.md).

## 17. La app se abre sin internet

- **Decisión:** al exportar la web, `scripts/sin-red.mjs` arma `app-sw.js` con la lista de archivos
  de esa versión y el navegador los guarda. Lo último que vio cada persona queda en su equipo
  (IndexedDB, 30 días, una persona a la vez) y se borra al cerrar sesión.
- **Por qué:** la señal falla justo donde se gasta: el colmado, la guagua, el parqueo.
- **Costo:** los archivos del lector de PDF se guardan al usarlos. Las versiones nuevas entran como
  dice la decisión 22.

## 18. El bloqueo es del equipo, no de la cuenta

- **Decisión:** PIN de 6 a 8 números, y huella o rostro del propio equipo, comprobados sin
  servidor. Diez fallos seguidos cierran la sesión en ese equipo. El PIN no se guarda: se guarda
  una huella suya hecha con PBKDF2 (web) o dentro del llavero del sistema (teléfono).
- **Por qué:** el riesgo de todos los días es que alguien tome el teléfono abierto, no un ataque.
- **Costo:** no protege de quien tenga el equipo desbloqueado y herramientas para leerlo. Quien lo
  olvida entra otra vez con su cuenta.

## 19. Los fallos se cuentan sin decir a quién

- **Decisión:** cuando algo se rompe, la app anota versión, pantalla y mensaje técnico limpio en
  `fallos_app`, junto con los iguales. No hay persona, hora ni cifras, y no se usa un servicio de
  terceros.
- **Por qué:** sin esto, un fallo solo se conoce si alguien escribe a soporte.
- **Costo:** no se puede preguntar «¿a quién le pasó?». Se mira con
  `select * from public.fallos_app order by ultima desc, veces desc;`.

## 20. Revisión del stack (29 de diciembre de 2026)

Una pieza se cambia solo si la otra gana con diferencia en costo, seguridad o condiciones de uso.
Precios vistos ese día en la página de cada proveedor.

| Pieza                       | Veredicto               | Por qué                                                                                                   |
| --------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Expo, React Native, Router  | Se queda                | Un solo código para web, Android e iPhone. Rehacerlo en Next o Flutter serían meses para lo mismo.        |
| Supabase (base y acceso)    | Se queda; Pro al abrir  | La seguridad vive en Postgres (RLS y funciones), con sus pruebas. Pro: US$25 al mes.                      |
| Vercel (alojamiento)        | Cambiar antes de crecer | El plan gratis es solo para uso personal o no comercial. Pro cuesta US$20 al mes por persona que publica. |
| TanStack Query              | Se queda                | Reintentos, caché y lo guardado sin conexión ya salen de ahí.                                             |
| Web Push propio             | Se queda                | Sin costo ni terceros que lean los avisos.                                                                |
| Lector de estados en equipo | Se queda                | El documento del banco nunca sale del equipo.                                                             |
| Resend (correo)             | Se queda                | Hace falta para los códigos: Supabase solo manda 2 correos por hora.                                      |

**Supabase frente a otros.** Neon da Postgres con acceso y reglas parecidas y cobra por uso, pero
habría que mudar las reglas, el acceso, las tareas de cada hora y las notificaciones para quedar
igual. Firebase cobra por lectura y no es relacional: el libro con partidas y sus sumas exactas
habría que hacerlos a mano. Ninguna gana con diferencia. Lo que sí falta es pasar a **Pro antes de
tener personas reales**: el plan gratis no guarda copias, se pausa tras una semana sin uso y no
revisa contraseñas filtradas.

**Vercel frente a otros.** La web de Koontar son archivos fijos y una función pequeña
(`api/tasa`). En **Cloudflare Workers** los archivos fijos son gratis y sin límite de visitas, y
esa función cabe en sus 100,000 pedidos diarios gratis. Antes de mudarla, confirmar en sus
condiciones el uso comercial del plan gratis. Mudarla son tres cosas: las cabeceras y reglas de
`vercel.json`, `api/tasa.mjs` y a dónde apunta el dominio. El dominio puede comprarse en
cualquiera de los dos y apuntarse al otro.

**Dependencias.** `npm audit` marca 7 avisos, todos en piezas que leen estilos o archivos nuestros
al compilar o al dibujar un icono; ninguno recibe algo que escriba una persona. Se arreglan con la
próxima versión de Expo, no antes: forzarlas baja Expo seis versiones.

## 21. Íconos propios en vez de una librería

- **Decisión:** los íconos se dibujan en `apps/app/src/ui/iconos/`, en dos familias, y se quita
  `phosphor-react-native`.
- **Por qué:** la librería la usan miles de apps y Koontar se veía como una más. Con dibujos propios, los
  dos tonos salen de los tokens y cambian con el tema.
- **Costo:** un ícono nuevo hay que dibujarlo. Los nombres guardados en las categorías siguen siendo los
  mismos, así que la base no cambió.

## 22. Instalada desde el navegador

- **Decisión:** la web se instala como app en cualquier equipo. `/instalar` muestra un botón donde el
  navegador lo permite (Chrome, Edge) y, si no, los pasos de ese equipo.
- **iPhone:** las notificaciones van en el formato declarativo de Apple (`web_push: 8030`), que el
  teléfono muestra y abre sin despertar a la app. En iOS 16.4 a 18.3 las muestra `avisos-sw.js`, y
  como ahí el toque se puede perder, deja la ruta guardada y la app la abre al volver. Aun así, iOS
  a veces solo trae la app al frente donde estaba (bug 268797 de WebKit, sin arreglar): al volver,
  la app ofrece el aviso que llegó mientras tanto.
- **Qué se ofrece al entrar** (`src/features/ofertas`): las notificaciones desde la primera visita y,
  desde la tercera, instalarla; nunca las dos a la vez. Primero pregunta Koontar y solo con un sí
  sale la del navegador, que casi no se puede repetir. «Ahora no» espera 1, 3, 7 y 30 días; entre
  tanto queda una línea en Inicio. Guía: web.dev, «Web permissions best practices».
- **Versión nueva:** entra sola al abrir la app o al volver a ella después de un minuto, si no hay nada
  a medio hacer. Con la app a la vista se mira cada dos minutos y se avisa arriba, con «Actualizar
  ahora»; dejarlo para luego la deja entrar la próxima vez. Nunca recarga encima de un formulario
  (`src/lib/version.logica.ts`). Solo se bajan los archivos que cambiaron.
- **Teclado:** Safari no achica la página cuando sale; `src/lib/teclado.web.ts` mide lo que queda a la
  vista y `public/index.html` lo usa para la app y para las hojas.
- **iPhone viejo:** una expresión con `(?<=` en cualquier archivo impide que Safari anterior a iOS 16.4
  lea la app entera. `npm run guardas` las rechaza.
- **Costo:** la app instalada en iPhone guarda su propia sesión, así que se entra otra vez. Es de Apple.

## 23. La foto del perfil va en su fila, no en un almacén de archivos

La foto se recorta y se achica a 256 por 256 en el equipo de la persona (unos 15 KB) y se guarda
como texto en `perfiles.avatar`. Al dibujarla de nuevo se van los datos de la cámara, como el lugar.

- **Por qué no un almacén:** harían falta enlaces que caducan, reglas aparte y una limpieza al
  borrar la cuenta. Así la lee solo su dueña, se ve sin internet y se borra con el perfil.
- **Avatares:** son dibujos hechos con código (`features/perfil/avatares.ts`). En la base va solo
  la clave. Sin foto ni avatar, las iniciales.
- **En la app de tiendas** se eligen avatares; subir una foto llega cuando se publique ahí.
- La base rechaza enlaces de fuera, SVG y todo lo que pase de 80,000 letras.

## 24. Las cifras de una tarjeta van en columnas iguales

`Reparto` pone las cifras una al lado de la otra llenando la tarjeta. Una cifra nunca se parte ni
se sale: si no caben juntas, la que sobra baja. Se prueba con cientos de millones en 320, 390 y
1280 puntos. En las filas de una lista, el monto baja antes que partir una palabra del nombre.

Si las cifras no caben enteras, las de 100,000 en adelante se acortan: K son miles y M millones. Los
miles de millones van como «3,400 M» y no como «MM», que aquí muchos leen como millones. Un toque
las muestra enteras y el lector de pantalla siempre dice el monto completo.

## 25. Cada campo sabe qué acepta

`ui/entrada.ts` tiene una regla por tipo de dato: dinero, tasa, porcentaje, entero, código, nombre
de persona, título y correo. Lo que no va no entra, y el campo dice por qué: quitarlo en silencio
confunde. Las comas las pone la app sin mover el cursor, y un monto pegado con su símbolo se
entiende.

## 26. La ronda de quien organiza un SAN

- **Decisión:** `sanes.ronda_extra` dice si quien organiza se queda la primera ronda o la última. Hay
  una ronda más que personas, y cada turno sigue recibiendo una cuota por persona.
- Para un participante, esa cuota es un **gasto**: no vuelve en su turno. Para quien organiza, lo que
  cobra es un **ingreso**, y si además tiene un turno, su propia ronda no se la paga.

## 27. La ruta para salir de deudas parte de una fecha y de lo que de verdad queda libre

- **Decisión:** se puede fijar una fecha y la app calcula el pago de cada mes, o fijar un extra y ver
  la fecha. En los dos casos se compara con lo que queda libre: ingresos menos gastos, pagos de
  deudas, metas con fecha y SAN, según los últimos meses terminados. Lo mismo para una meta.
- Si no alcanza, lo que falta sale en este orden: metas que pueden esperar (el fondo de emergencia de
  último, y solo con un mes de gastos ya guardado) y categorías, hasta su mes más bajo y nunca más de
  un 30 %. Si ni así, se dice y se da la fecha más pronta posible. Nada cambia sin tocar el botón, y se
  puede deshacer.
- **Orden de pago:** avalancha, porque ninguna otra paga menos intereses, o bola de nieve. Si las dos
  dan el mismo orden no se pregunta. Juntar deudas en un préstamo se compara con todo lo que cuesta.
- **Tarjeta sin tasa:** se usa 58 %, el promedio del Banco Central en 2026, y se avisa. Antes contaba
  como 0 % y quedaba de última. **Mínimo estimado:** interés del mes más 1/36 de la deuda.
- **Tabla de un préstamo:** es un calendario, así que va en orden de fecha y abre en la próxima cuota.

## 28. Se empieza desde como está todo hoy

- **Decisión:** nadie tiene que copiar su pasado ni volver a empezar. La pantalla «Trae lo que ya
  llevas» (`/traer`) dice qué anotar y qué tener a mano, y cada formulario acepta algo empezado.
- **Préstamo:** con las cuotas pagadas y la próxima fecha sale la fecha de inicio; si no se sabe el
  balance, lo que se debe hoy sale del plan. Lo que escriba la persona manda.
- **SAN:** se dice cuántas rondas van, si se está al día y si ya se recibió. Las cuotas de antes
  quedan en el saldo inicial del SAN (`crear_san`: `van`, `pagadas`, `recibido`, `cobrada`): no
  salen de ninguna cuenta de hoy, y por eso tampoco se pueden devolver a una.
- **Meta:** «Cuánto llevas ya» va al principio. Ese dinero tiene que estar en una cuenta de la app; si
  no está, se ofrece agregarla.

## 29. Lo anotado sin internet sale solo, aunque la app esté cerrada

- **Decisión:** todo lo que se anota (movimientos, facturas, préstamos entre personas, aportes a metas
  y cuotas del SAN) pasa por la misma cola, con su número de solicitud: enviarlo dos veces no lo
  duplica. Lo demás, como crear una cuenta o cambiar un ajuste, dice en el acto que no hay internet.
- Mientras haya algo pendiente, la cola y la sesión se copian a IndexedDB, que es lo que ve un service
  worker (`lib/segundoPlano.ts`, `public/cola-sw.js`). Se borran al enviarse o al cerrar sesión.
- **Con la app cerrada:** Chrome, Edge y Samsung Internet despiertan al service worker cuando vuelve la
  red (Background Sync). Safari y Firefox no lo tienen: ahí sale al abrir la app o, en el iPhone, al
  llegar una notificación. La app dice cuál de las dos aplica.
- Si el service worker renueva la sesión, la app sigue con esa: la anterior ya no se puede renovar.

## 30. Solo se ofrece lo que el equipo puede hacer

- **Dictar:** tener `SpeechRecognition` no basta. Una app web instalada en el iPhone, Brave y las
  ventanas de otras apps lo traen o lo simulan y fallan. En el teléfono el botón lleva entonces al
  micrófono del teclado; en la computadora no sale. Un permiso negado dice dónde devolverlo.
- **Pegar movimientos:** al copiar se pierden las columnas. `lectura/pegado.ts` prueba varias formas y
  gana la que cuadra con los balances. Si no se sabe a qué fecha o moneda va un monto, no se adivina.

## 31. Anótalo entiende notas de voz, no comandos

- **Decisión:** a la app se le habla como a otra persona. `features/anotar/charla.ts` quita saludos,
  muletillas y despedidas, aplica las correcciones ("500, no, perdón, 600"), no cuenta dos veces un
  total con su desglose y separa varios movimientos dichos sin pausas. Nada se guarda sin confirmar.
- **Cómo se mide:** `charla.test.ts` lleva más de 160 notas inventadas, tal como las devuelve el
  reconocimiento: sin puntuación y con errores de quien habla. Una frase que falle se añade ahí.
- **Pausas:** en la computadora se oye corrido; en Android, por tandas hasta que una pase en silencio;
  en el iPhone, una sola vez, porque falla si se repite sin tocar. Seguir dictando suma a lo escrito.
  Si el iPhone enciende el micrófono y no entrega nada dos veces, se lleva al teclado.
- **Fotos:** antes de reconocer las letras, `lectura/foto.ts` empareja la luz, encuentra el papel, lo
  recorta y lo endereza, aunque esté acostado. Si el total se leyó con dudas, se pide compararlo. Una
  foto movida no se arregla: se dice antes de tomarla. Desde la decisión 37 esto es el respaldo.
- **Costo:** todo es local y sin inteligencia artificial de pago. Lo que no está en las reglas no se
  entiende. La voz la sigue convirtiendo el navegador.

## 32. Avanzada por dentro, sencilla de leer

- **Decisión:** cualquier persona debe entender cada pantalla sin saber de finanzas. Los cálculos no se
  simplifican; se simplifican las palabras. La pestaña Patrimonio pasa a llamarse Cuentas, que es lo que
  se busca ahí; la ruta `/patrimonio` no cambia.
- **Nombres:** el límite sube de 40 a 60 letras (`20270124000000_nombres_largos.sql`), porque un nombre
  dominicano completo no cabía. La migración va antes que la app: la versión anterior sigue funcionando.

## 33. Lo último usado, primero

- **Decisión:** las listas para elegir se ordenan por la última vez que se usó cada cosa, no por cuántas
  veces ni por la hora del día. Reemplaza el conteo que cada equipo guardaba por su cuenta.
- **Por qué:** se entiende sin explicarlo y es igual en el celular y en la computadora.
- **Cómo:** una lectura de los últimos 200 movimientos anotados a mano (`features/historia/recientes.ts`),
  guardada en el equipo para que sin internet salga igual. No hay tabla nueva.

## 34. Igual de clara vacía que llena

- **Decisión:** cada pantalla se prueba en tres estados (recién creada, con un dato de cada cosa y con
  muchísimos) en teléfono, tableta y escritorio. Nada crece con los datos: se pasa de página o se busca.
- **Por qué:** el primer día no hay nada que enseñar, y a los años hay demasiado. Son los dos momentos en
  que una persona deja una app de finanzas.
- **Medida:** con 131 cuentas, 45 metas y 15,000 movimientos ninguna pantalla falla ni tarda.

## 35. Cada compra de todos los días tiene su categoría

- **Decisión:** un espacio nace con 31 categorías de gasto y 9 de ingreso. Se suman Comer fuera, Vehículo,
  Cuidado personal, Tecnología, Niños y bebé, Iglesia y donaciones, Gimnasio y deporte y Viajes; la ropa
  va aparte. En ingresos, Trabajos extra, Alquiler que cobras y Regalos y ayuda.
- **Por qué:** unas camisas o unos tacos quedaban «Sin categoría». Son las que traen las apps más usadas,
  con los nombres de aquí. No estorban: al elegir salen primero las que se usan.
- **Cómo:** `features/anotar/cotidiano.ts` tiene las palabras de cada una. Gana la más concreta de la
  frase, y lo que se compró pesa más que la tienda. Una palabra que falte se agrega ahí, con su caso en
  `cotidiano.test.ts`.
- **Los espacios de antes** reciben las que no tienen (`20270125000000_categorias_principales.sql`). «Ropa
  y cuidado personal» se parte en dos solo si nunca se usó, para no cambiar la historia. Si la app llega
  antes que la migración, usa la categoría más parecida.

## 36. En un formulario, un campo por dato

- **Decisión:** los formularios laterales y las hojas del teléfono eligen con listas desplegables con
  buscador, no con una ficha por opción.
- **Por qué:** con 31 categorías y varias cuentas, las fichas empujaban el resto fuera de la vista.
- **Cómo:** `ui/desplegable.tsx`. Con teclado: flechas, Enter y escribir para buscar; Escape cierra solo la
  lista (`ui/escape.ts`) y el cursor vuelve al campo. Con el dedo no se abre el teclado hasta tocar Buscar.

## 37. Cualquier papel de dinero, leído en el equipo

- **Decisión:** la foto de una factura, un recibo, una cotización, una cuenta por pagar, un volante de
  nómina, una nota de crédito, la captura de una transferencia o una lista escrita a mano se convierte en
  movimientos. Las letras las leen dos redes pequeñas (PP-OCRv6, licencia Apache 2.0) que corren en el
  equipo; `apps/app/lector/LEEME.md` cuenta de dónde salen y cómo se rehacen.
- **Por qué:** tesseract solo leía derecho, con buena luz y letra impresa. Con 55 facturas difíciles
  inventadas acertaba el total en 51; las redes, en las 55. Y la foto sigue sin salir del equipo.
- **Cómo:** `lectura/letras.ts` encuentra y lee los renglones, aunque estén torcidos, en abanico o al
  revés. `anotar/papel.ts` no confía en una etiqueta: junta todas las cifras y manda el total que cuadra
  con las demás. Una cifra poco clara se marca para compararla. Lo que quizás no se ha pagado, se pregunta.
- **Factura electrónica:** el QR trae el monto y el comprobante. La función `dgii` abre la página pública
  de la DGII de ese código y devuelve el nombre, las fechas, el ITBIS y si está aceptada. Solo acepta esa
  página, pide sesión y no guarda ni registra nada. Si no responde, vale lo que trae el código.
- **Costo:** unos 20 MB que se bajan la primera vez que se lee una foto y quedan en el equipo. Donde las
  redes no corren (iPhone con iOS 16.3 o anterior) se usa tesseract.

## 38. La web se muda a Cloudflare; el backend se queda en Supabase (29 de diciembre de 2026)

Lo que faltaba confirmar en la 20: las condiciones de Cloudflare no limitan su plan gratis a uso
personal; las de Vercel, sí. Precios vistos ese día en la página de cada proveedor.

|                         | Vercel                               | Cloudflare                                                     |
| ----------------------- | ------------------------------------ | -------------------------------------------------------------- |
| Uso comercial gratis    | No                                   | Sí                                                             |
| Costo con uso comercial | US$20 al mes por persona que publica | US$0; US$5 al mes si la función pasa de 100,000 pedidos al día |
| Visitas y descarga      | Se cobran aparte según el uso        | Los archivos, sin tope ni cobro                                |
| Centro de datos en RD   | Su página no lo dice                 | Santo Domingo                                                  |
| Dominio                 | US$11.90 al año                      | Al costo del registro, sin recargo: unos US$11.17              |

El precio de los .com lo pone Verisign y puede subir hasta 7 % en cuatro de cada seis años; subió
el 1 de noviembre de 2026. Cloudflare no le suma nada, pero esa subida sí llega.

Un límite de sus condiciones: en el plan gratis no se pueden recibir datos de tarjetas. Koontar no
los pide. Si algún día cobra una suscripción, el pago va en la página del procesador.

**Por qué no se muda también la base.** La de Cloudflare (D1) es SQLite, sin permisos por fila ni
las funciones de Postgres donde vive la contabilidad de Koontar. Habría que rehacer la seguridad,
el libro y el acceso, y volver a probarlo todo. Los datos están en Postgres normal: si un día hay
que irse de Supabase, se llevan con una copia.

**Cuánta gente a la vez.** Medido el 29 de diciembre de 2026 en una máquina de prueba de 4 núcleos,
con las mismas consultas que hace la app: 680 aperturas de Inicio por segundo con la cuenta de
muestra, 1,000 gastos anotados por segundo, y 41 milésimas para abrir una cuenta con 20,000
movimientos. No es el servidor de Supabase: el más pequeño de Pro es bastante menor, y conviene
repetir la medida ahí antes de una campaña grande.

| Etapa       | Personas al mes  | Qué se usa                                            | Costo mensual                                               |
| ----------- | ---------------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| Lanzamiento | Hasta unos miles | Supabase Pro con su servidor incluido                 | US$25                                                       |
| Crecimiento | Hasta 100,000    | El mismo Pro con un servidor mayor (de Small a Large) | US$30 a US$125                                              |
| Muy grande  | Más de 100,000   | Servidor con núcleos propios y copias de solo lectura | Desde unos US$225, más US$3.25 por cada mil personas de más |

Subir de tamaño es cambiar una opción en el panel, con un reinicio corto: no se reescribe nada.

## 39. A tu medida: terminar la configuración sin que lo parezca (2 de enero de 2027)

- **Qué:** después de los primeros pasos, Inicio ofrece una sola cosa más que Koontar puede hacer por la
  persona, con lo que gana y un «Ahora no». La pantalla «A tu medida» las reúne todas junto a las que ya
  hace. `features/medida/logica.ts` decide cuáles aplican y en qué orden.
- **Por qué:** las guías de hoy coinciden: pedir cada dato cuando sirve y decir para qué, listas cortas
  con una segunda después de la primera, y dar por hecho lo que los datos ya dicen. Una lista de lo que
  falta cansa; una de lo que se gana invita.
- **Cómo no agobia:** «Ahora no» descansa 3, 7, 21 y 60 días, no pone otra en su lugar y esa no vuelve
  sola. Nada sale en rojo ni dice «pendiente». Solo aparece lo que a esa persona le aplica.
- **Pagos fijos:** se marcan de una lista con iconos y se guardan juntos. Los que ya se repiten en sus
  movimientos salen marcados, con su monto y su fecha.
