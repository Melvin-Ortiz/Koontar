# Design: Koontar 1.1 — lo que faltaba, construido y verificado

> Fecha: 2026-08-24. Continuación de `DESIGN-produccion-v1.md`.
>
> Este documento describe la sesión que cerró la lista de pendientes que aquel
> dejó abierta. Todo lo que aquí se afirma está **medido contra la base de
> producción**, no inferido del código: la sesión anterior ya demostró que la
> diferencia importa (tres fallos de producción que no se veían leyendo).

---

## 0. Estado de partida y de llegada

| Señal | Antes | Después |
|---|---|---|
| Migraciones aplicadas | 38 | **47** |
| Tablas en `public` | 41 | **45** |
| Vistas | 6 | 6 (una ampliada) |
| Tablas sin RLS | 0 | **0** |
| Policies de `DELETE` | 0 | **0** |
| Tests unitarios | 135 | **155** |
| Pruebas E2E | 127, en SERIE | **175, en paralelo** (4,9 min) |
| Comprobaciones contra la base real | 71 | **116** |
| `eslint-disable` en el código | 2 | **0** |
| `<label>` sin asociar | 66 | **0** |
| Peso de los logos | 1,7 MB | **81 KB** |
| Trabajos programados | 0 | **4** |
| `demo-data.ts` | 568 líneas | **eliminado** |

Lint sigue en 0. Build limpio, 41 rutas (27 antes de la fase anterior).

---

## 1. Las tres decisiones que había que tomar

Lo demás fue construir. Estas tres eran preguntas abiertas, y la respuesta
importa más que el código que la implementa.

### 1.1 `mesesConDatos`: informa la confianza, no la puntuación

**El problema.** `calcularScoreSalud` recibía `mesesConDatos` y no lo usaba. La
tentación era restar puntos cuando el historial es corto: con un solo mes,
`promedioGastosMensual` es un único dato y no sostiene la dimensión de fondo de
emergencia.

**Por qué se descartó.** Puntuar con el historial rompe dos cosas ya
construidas:

1. **El delta mes contra mes mentiría.** `deltaVsMesAnterior` compara el score
   con el del último cierre. Si el score subiera porque el usuario acumuló un
   mes más de historial, el dashboard anunciaría una mejora financiera que no
   ocurrió. El usuario no hizo nada: pasó el tiempo.
2. **Los snapshots dejarían de ser comparables.** El score se archiva en
   `kpi_valores_snapshot` y es inmutable por diseño (§5.10.2). Una serie donde
   los primeros valores están penalizados por una razón ajena a las finanzas
   del usuario no se puede leer como tendencia — y la serie es justo lo que
   dibuja `ScoreCard`.

**La decisión.** El score responde "¿cómo está tu salud financiera?". Los meses
de historial responden otra pregunta: "¿cuánto me puedo fiar de esa respuesta?".
Son ejes distintos y mezclarlos pierde los dos.

El score queda **intacto** —ningún usuario ve cambiar su puntuación por este
trabajo— y la confianza se publica al lado. Que además es lo honesto: hasta hoy
un espacio de tres semanas mostraba su score con el mismo aplomo que uno de dos
años.

Umbrales en 3 y 6 meses, como parámetros y no como constantes cableadas. La
prueba `el historial NO altera la puntuación, solo su confianza` fija la
decisión: si alguien la revierte, se pone roja y le obliga a razonar sobre el
delta y los snapshots archivados antes de cambiar la puntuación de todos.

### 1.2 Dónde vive la aritmética de recurrencia: en SQL

**El problema.** Las transacciones programadas necesitan calcular "cuándo toca
la siguiente" en dos sitios: el generador (que corre sin que nadie abra la app,
vía `pg_cron`) y el calendario de la interfaz.

**La decisión.** SQL es la única fuente. `fn_sumar_periodo` calcula, y el
calendario consulta `fn_proximas_ocurrencias` en vez de reimplementar nada en
TypeScript.

Reimplementarlo habría creado exactamente la "lógica de cálculo paralela" que el
proyecto prohíbe: dos motores que empiezan de acuerdo y divergen en el primer
31 de enero. El coste de la decisión es que esa lógica no puede tener test de
Vitest; se verifica con `qa:recurrentes` contra Postgres, que es el mismo
criterio que el proyecto ya aplicó a los triggers de saldo.

**El caso que define el motor.** Una plantilla mensual anclada al 31 cae al 28
en febrero **y vuelve al 31 en marzo**. Guardar la fecha ajustada como base haría
que una domiciliación del 31 se desplazara al 28 para siempre tras el primer
febrero. El ancla no se degrada.

### 1.3 La `service_role`: este era el momento de evaluarlo

`DESIGN-fase5.md` decidió no guardar esa clave en ningún sitio y dejó escrito
que si una tarea futura necesitara saltarse RLS habría que "evaluarlo
explícitamente en ese momento, no reintroducirla por si acaso".

El despacho de notificaciones es ese momento: lee alertas de **todos** los
espacios y envía a dispositivos de usuarios sin sesión abierta. Ninguna sesión
puede hacer eso; por definición necesita saltarse RLS.

Las alternativas son peores. Un endpoint público que dispare el envío es una URL
que cualquiera puede golpear para bombardear a notificaciones. Un cliente que
dispare su propio envío al abrir la app no sirve: el sentido de una notificación
es llegar **con la app cerrada**.

**La decisión.** La clave vive en Supabase Vault, cifrada, y el trabajo la lee
por su nombre. El repositorio nunca la contiene. Mientras el secreto no exista,
el trabajo registra un `raise notice` y sale — el canal in-app funciona igual.

---

## 2. Lo construido

### 2.1 Transacciones programadas (§5.1.3)

`plantillas_recurrentes` + `movimientos.plantilla_recurrente_id`.

La recurrencia no es un booleano por movimiento —como avisaba `PENDIENTES.md`—
porque un booleano no sabe cuándo toca la próxima, ni cuándo termina, ni permite
cambiar el importe del alquiler sin reescribir el pasado.

**Dos modos de generación, y son casos honestamente distintos:**

- `automatica` — el movimiento se inserta solo. El alquiler que se paga
  religiosamente el 1.
- `sugerida` — se propone y espera confirmación. La factura de la luz, que varía
  cada mes: insertar un importe inventado descuadraría el saldo real de la
  cuenta, y un saldo equivocado es peor que un recordatorio.

**`pago_deuda` está excluido por CHECK.** El reparto entre interés y capital
cambia en cada cuota según el saldo pendiente; una plantilla no puede fijarlo de
antemano sin mentir. Se excluye en vez de generar cuotas con un reparto
incorrecto que descuadraría la amortización.

**Confirmar es atómico.** `fn_confirmar_ocurrencia` inserta el movimiento y
avanza `proxima_fecha` en una transacción, con `for update` sobre la plantilla.
Antes eran tres viajes desde TypeScript: un fallo a mitad dejaba el movimiento
insertado y la plantilla sin avanzar, la sugerencia seguía apareciendo como
pendiente, y el usuario la confirmaba otra vez — dos movimientos idénticos y el
saldo descuadrado.

Una plantilla parada tres meses recupera las tres ocurrencias que se perdió, no
una sola. Tope de 60 iteraciones por plantilla para que una diaria olvidada dos
años no intente crear 700 movimientos de golpe.

### 2.2 Adjuntos sobre Supabase Storage

Tabla `movimiento_adjuntos` + bucket **privado** `adjuntos`.

- **Nunca público.** Un bucket público convierte cada factura en una URL que
  funciona para cualquiera que la tenga, para siempre. Se sirven con URL firmada
  de 5 minutos, generada solo al pulsar el archivo.
- **La ruta es `{espacio_id}/{movimiento_id}/{uuid}-{nombre}`.** El espacio va
  primero porque las policies de `storage.objects` solo pueden razonar sobre el
  nombre del objeto: el primer segmento tiene que ser la llave de aislamiento.
  Poner ahí el `user_id` habría roto los espacios compartidos.
- **La ruta la decide el servidor**, no el cliente.
- **Sin SVG en la lista blanca.** Un SVG servido desde el dominio de Storage
  puede ejecutar JavaScript.
- **Los bytes suben del navegador directamente a Storage.** Una Server Action
  tiene un límite de cuerpo que una foto de 8 MB revienta, y hacer que el archivo
  viaje al servidor para que este lo reenvíe paga el ancho de banda dos veces —
  en móvil, con datos del usuario.

Es la única parte del proyecto donde se borran bytes de verdad: un archivo que el
usuario retiró y que sigue ocupando su cuota es una factura suya guardada sin su
permiso. El registro de que existió permanece.

### 2.3 Motor de alertas (§5.13)

`reglas_alerta` existía desde 0016 y estaba vacía: un catálogo sin evaluador, sin
bandeja y sin una línea de interfaz.

**Tres tablas, no una.** Si la alerta viviera dentro de la regla, cambiar el
umbral reescribiría el historial de avisos recibidos y no se podría saber si al
usuario se le avisó a tiempo.

| Tabla | Responde |
|---|---|
| `reglas_alerta` (ya existía) | qué vigilar y con qué umbral |
| `alertas_generadas` | qué se disparó, cuándo, si se leyó y si se envió |
| `suscripciones_push` | a qué dispositivos empujar |

**4 de las 8 condiciones del catálogo, a propósito.** Se implementan las que se
pueden evaluar con el esquema que hoy existe sin inventar datos: pago de préstamo
próximo, corte de tarjeta, utilización alta y presupuesto al límite. Las otras
cuatro (gasto inusual μ+kσ, suscripción por vencer, conciliación pendiente, meta
en riesgo) necesitan historial que todavía no hay. **Un motor que alerta de más
se silencia, y entonces tampoco avisa de lo que importa.**

**Idempotencia por `clave_ocurrencia`** con índice único parcial, no por
comprobación en la aplicación: el evaluador puede correr a la vez desde `pg_cron`
y desde la app, y dos comprobaciones concurrentes verían las dos "no existe".

**Sin policy de INSERT para `authenticated`.** Un cliente que pudiera insertar
podría fabricarse avisos, y una alerta de "tu tarjeta está al 90%" que el propio
cliente escribió no informa de nada.

**Push:** Web Push (RFC 8291) implementado a mano sobre WebCrypto en la Edge
Function, porque las librerías de Node no corren en Deno Deploy sin polyfills.
Funciona hoy, sin depender de ningún dominio.

**Correo:** Resend, con plantilla en hex y tablas —los clientes de correo no
soportan OKLCH ni CSS moderno de forma fiable—. Sin `RESEND_API_KEY` la función
**no falla**: se salta el canal y deja la alerta pendiente. Que falte el dominio
no puede impedir que lleguen las notificaciones al teléfono.

### 2.4 El resto

- **Tipos de cambio manuales.** `tasas_cambio` existía desde 0005 y estaba vacía
  porque ninguna interfaz escribía en ella. Koontar no consulta APIs de precios
  (§7.5): la tasa la fija el usuario, que es quien sabe a cuánto cambió de verdad
   — el dólar del banco y el de la casa de cambio no son el mismo número. Cada
  tasa es una fila con su fecha; las anteriores no se pisan, porque un movimiento
  de marzo debe seguir valorándose con la tasa de marzo cuando se consulte en
  diciembre.
- **CAGR por posición.** El motor y sus tests ya existían; faltaba el dato. La
  vista exponía la fecha del último *precio*, no la de la primera *compra*, así
  que el CAGR salía como guion en todas las posiciones.
- **Exportación completa** (portabilidad, Ley 172-13): movimientos, cuentas,
  deudas, metas y presupuesto, un CSV por entidad. Aplastarlos en una tabla común
  produciría un archivo con más celdas vacías que datos.
- **Purga de papelera.** Es la **única excepción** a "nunca DELETE" del proyecto,
  y es deliberada: una papelera que nunca se vacía no es una papelera. No es
  silenciosa —deja la fila completa en `bitacora_cambios` antes de borrar— y
  nunca alcanza a un periodo cerrado, cuyo snapshot se calculó contando con esas
  filas.

---

## 3. Ocho fallos que no se ven leyendo código

Todos aparecieron al **ejercitar** el sistema. Se documentan porque son la clase
de error que vuelve.

### 3.1 El aviso de "hay una versión nueva" bloqueaba la app

Flotaba a `+5.5rem` sobre la barra inferior, justo encima del botón redondo de
registrar, y solo ofrecía "Actualizar" — no había forma de cerrarlo. **Quien no
quisiera actualizar en ese momento se quedaba sin la acción principal de Koontar,
indefinidamente.**

Lo destapó Playwright reintentando un clic durante tres minutos contra un botón
que informaba "visible, enabled and stable" y que algo cubría.

### 3.2 El evaluador de alertas razonaba en UTC

Supabase corre el servidor en UTC. Desde las 20:00 hora de RD (UTC−4) la base ya
cree que es el día siguiente, así que una cuota que vencía **hoy** no generaba su
aviso si el usuario abría la app por la noche — justo cuando la gente revisa sus
finanzas.

El trabajo nocturno nunca lo notó: corre a las 03:30 local, cuando ambas fechas
coinciden. **Era un fallo que solo existía en el camino que nadie estaba
probando.** Ahora cada condición usa `espacios.timezone`.

### 3.3 El menú "⋯" se cerraba con cualquier scroll

`DropdownMenu` escuchaba `scroll` para cerrarse "y no quedar desfasado". En una
pantalla pequeña, el menú de una fila baja abre parcialmente fuera de vista, el
usuario hace scroll para verlo — y desaparece. Ahora se **reancla**, que era lo
que se quería desde el principio.

### 3.4 `fn_evaluar_alertas` aceptaba cualquier espacio

Era `SECURITY DEFINER` (tenía que serlo) con `execute` para `authenticated` (lo
necesita la app). Juntas, las dos cosas permitían disparar la evaluación de un
espacio ajeno pasando su uuid. El daño era acotado —no se puede leer lo generado—
pero **que el impacto sea pequeño no lo vuelve aceptable**: la comprobación de
membresía cuesta una línea.

### 3.5 El simulador de deudas desbordaba a 320 px

Los items de un flex traen `min-width: auto`, así que la insignia "Menos interés"
aplastaba el título a 30 px sin dejarlo partir.

**Solo se vio al sembrar una deuda en los datos de prueba.** Hasta entonces el
simulador se auditaba vacío y no había nada que desbordara. La lección es sobre
los datos de prueba, no sobre el CSS: **un modal sin datos no prueba el modal.**

### 3.6 `create or replace view` no admite columnas en medio

Añadir `primera_compra_fecha` junto a `ultimo_precio_fecha` falla con "cannot
change name of view column". Va al final; recrear la vista habría tumbado
cualquier objeto que dependa de ella.

### 3.7 El `eslint-disable` olvidado tapaba una animación rota

`use-count-up.ts` silenciaba `react-hooks/exhaustive-deps` porque faltaba
`duracionMs` en las dependencias. Al mirar el efecto entero —cosa que la regla
silenciada llevaba tiempo impidiendo— apareció el motivo real por el que
molestaba: `inicio.current` nunca se reiniciaba, así que la segunda animación
del mismo componente calculaba un progreso ya mayor que 1 y **saltaba al valor
final sin animar**. Ocurre en cuanto el score cambia tras un `router.refresh()`.

Es el argumento contra los `eslint-disable` en una línea: no desactivan una
regla, desactivan la lectura del bloque.

### 3.8 `DATABASE_URL` es inalcanzable desde una red sin IPv6

`db.<ref>.supabase.co` solo resuelve a IPv6 en el plan free. Desde una red sin
IPv6 —la mayoría de las conexiones domésticas de RD— todos los scripts de QA
morían con un `ETIMEDOUT` de 30 segundos sin explicar por qué. `conectarPg()`
cae al pooler (IPv4, modo sesión) y explica el motivo si fallan los dos.

---

## 4. Operación

Lo nuevo tiene superficie operativa que antes no existía.

### 4.1 Trabajos programados (`pg_cron`)

| Trabajo | Hora UTC | Hora RD | Qué hace |
|---|---|---|---|
| `generar-recurrentes-koontar` | 03:05 | 23:05 | Inserta los movimientos vencidos de plantillas `automatica` |
| `purgar-papelera-koontar` | 03:15 | 23:15 | Borra definitivamente lo anulado fuera de plazo |
| `evaluar-alertas-koontar` | 07:30 | 03:30 | Evalúa §5.13 y llena la bandeja |
| `despachar-alertas-koontar` | 07:45 | 03:45 | Envía push y correo de lo pendiente |

El orden importa: generar antes que purgar, y evaluar antes que despachar.

```sql
select jobname, schedule, active from cron.job order by jobname;
select * from cron.job_run_details order by start_time desc limit 20;
```

### 4.2 Lo que falta configurar (y qué pasa mientras tanto)

| Falta | Efecto hoy | Cómo se resuelve |
|---|---|---|
| Claves VAPID | El botón de activar push avisa de que faltan; no revienta | `node scripts/generar-vapid.mjs` → pública a Vercel y a Supabase, privada **solo** a Supabase |
| Secretos de Vault | `fn_despachar_alertas` sale por `raise notice`; el canal in-app funciona | `select vault.create_secret('<key>', 'service_role_key');` y `'url_proyecto'` |
| Dominio + Resend | El correo se salta y la alerta queda pendiente de envío | Comprar dominio, verificar en Resend, `RESEND_API_KEY` y `CORREO_REMITENTE` |

Ninguna de las tres impide que la app funcione. Están diseñadas para degradar en
silencio hacia el canal que sí existe.

### 4.3 Parámetros configurables añadidos

Cero números mágicos: todos admiten override por espacio en `parametros_espacio`.

`papelera.dias_retencion` (30) · `alertas.canal.in_app` · `alertas.canal.push` ·
`alertas.canal.correo` · `alertas.presupuesto_al_limite.pct` (90) ·
`alertas.saldo_bajo.monto` (1000)

---

## 5. Verificación

```
npm run build          # producción — limpio
npm test               # 155 unitarios
npm run test:e2e       # 175 en 4 anchos EN PARALELO — 4,9 min
npm run qa:migraciones # valida las pendientes en una transacción revertida
npm run qa:todo        # smoke + 71 CRUD + 45 de los módulos nuevos, base REAL
npm run qa:limpiar     # barre identidades de prueba (@koontar.test)
```

### 5.1 `qa:migraciones` — el arnés que pagó su coste el primer día

Corre las migraciones pendientes dentro de `BEGIN … ROLLBACK` contra la base
real: valida que compilan contra el esquema **actual** sin cambiar nada. Encontró
el fallo 3.6 antes de que tocara producción, y convierte la posición del error de
Postgres en un número de línea.

### 5.2 Aislamiento de Playwright

Antes, los cuatro anchos compartían una identidad. Como abrir modales pulsa
botones que **mutan datos reales**, se pisaban: 10/10 en verde en solitario, 29
rojos al paralelizar. La solución de entonces fue serializar, a costa de ~8
minutos.

Con un espacio por proyecto, la RLS hace el aislamiento y vuelve el paralelo
real: **4,9 minutos**.

### 5.3 Tres trampas de las pruebas mismas

- **`reuseExistingServer` corría la suíte contra otra aplicación** que ocupaba el
  3000. Ahora `global-setup` comprueba el `short_name` del manifest y falla
  explícitamente.
- **Los flotantes de PWA interceptaban clics.** Se descartan con
  `addLocatorHandler` — que además destapó el fallo 3.1.
- **El presupuesto por cantidad de modales no bastaba**: lo que tarda cada uno
  depende del ancho emulado, así que 12 cabían a 320 px y desbordaban el timeout
  a 768 px. Ahora hay presupuesto de **tiempo** y la prueba declara cuánto
  alcanzó a auditar en vez de morir.

### 5.4 Lo que se verifica contra Postgres y no con Vitest

Porque son garantías de la base, no fórmulas puras: `SECURITY DEFINER`, RLS,
policies de bucket, aritmética de calendario en SQL, atomicidad.

`qa:alertas` (14) · `qa:recurrentes` (18) · `qa:adjuntos` (13)

---

## 6. Lo que queda, y por qué

1. **SMTP propio** — bloqueante nº1 para usuarios reales. Un solo dominio
   desbloquea tres cosas: correo transaccional, Play Store y la ficha de Apple.
2. **Claves VAPID y secretos de Vault** — dos comandos, ninguno delegable a un
   agente: implican claves privadas.
3. **Las 4 condiciones de alerta restantes** — necesitan historial que todavía no
   existe.
4. **`pantalla-bienvenida.tsx` es inalcanzable.** El trigger crea el espacio al
   registrarse, así que `/onboarding` siempre reanuda desde `'nombre'` (índice 2)
   y ningún usuario ve la pantalla 1. Se deja **anotado y sin tocar**: si debe
   verse, la decisión es de producto, no una corrección técnica.
5. **Tiendas** — ver `TIENDAS.md`. Play Store es empaquetar; App Store exige una
   capacidad nativa real porque Apple rechaza envoltorios web (guideline 4.2), y
   la más natural es APNs, cuyo lado servidor ya está hecho.
6. **Las capturas sirven para la tarjeta de instalación, no para la ficha de
   tienda**: se toman con una identidad de prueba y el saludo dice
   "¡Buenos días, QA!".
