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

- **Decisión:** el PDF, el Excel o la foto se abre en el navegador (pdf.js y tesseract.js,
  servidos por la propia app) y al servidor solo llegan los movimientos elegidos. Un solo lector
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
  equipo y del código QR de la DGII se toman el RNC, el NCF y el total.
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
  (IndexedDB, 7 días, una persona a la vez) y se borra al cerrar sesión.
- **Por qué:** la señal falla justo donde se gasta: el colmado, la guagua, el parqueo.
- **Costo:** una versión nueva espera a que la persona toque «Actualizar» o cierre la app. Cada
  archivo nuevo de la app entra solo; los del lector de PDF se guardan al usarlos.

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

## 22. La web se muda a Cloudflare; el backend se queda en Supabase (29 de diciembre de 2026)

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
