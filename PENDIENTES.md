# Pendientes antes de lanzar

Lista viva de todo lo que queda pendiente antes de que usuarios reales usen
Koontar. Se actualiza cada vez que aparece algo nuevo durante el desarrollo —
no es un plan de fases, es un checklist de "no lanzar sin esto" (o "sin
decidir conscientemente que no hace falta").

---

## Estado al 5 sep 2026 — leer esto antes que el resto

Una auditoría profunda midió el repo y la base de producción en vez de leer los
documentos, y encontró **cuatro fallos que ningún documento registraba**. Los
cuatro comparten forma: **devuelven verde y no hacen nada**. Esa es la lección de
esta fase, más que el código.

El porqué de cada decisión está en `DESIGN-produccion-v3.md`.

### Los cuatro fallos silenciosos (corregidos)

1. **`/.well-known/assetlinks.json` respondía 307 a /login en producción.**
   Termina en `.json`, que no estaba en la lista de extensiones exentas del
   matcher de `proxy.ts`. Android lo pide SIN sesión al instalar una TWA: la
   verificación de Digital Asset Links habría fallado y la app descargada de
   Play Store habría abierto con la barra de Chrome encima. **Play Store estaba
   bloqueada por una línea de regex.** Ninguna prueba pedía una ruta pública sin
   sesión; ahora `e2e/pwa.spec.ts` tiene un bloque entero que lo hace, con
   contraprueba de que la guarda de sesión sigue puesta.

2. **La Edge Function `despachar-alertas` nunca se desplegó.**
   `DESIGN-produccion-v2.md` §4.2 documentaba TRES cosas por configurar; son
   cuatro. Se descubrió pidiéndole un POST y viendo el mismo `NOT_FOUND` que
   devuelve una función inventada. Nadie lo notó porque `fn_despachar_alertas`
   sale por `raise notice` cuando faltan los secretos, y el trabajo de pg_cron
   lleva meses reportando `succeeded` por no hacer nada. Ahora
   `npm run qa:despacho` interroga los cinco eslabones uno por uno y dice cuál
   falta.

3. **"Quitar adjunto" nunca borraba los bytes.** No existía policy de `delete`
   sobre `storage.objects`; la RLS denegaba cada borrado y `storage.remove()` lo
   reportaba como éxito con `error: null` y `data: []`. La tasa de huérfanos era
   del **100%**, y ni "Eliminar mi cuenta" ni la purga tocaban Storage: los
   recibos sobrevivían al borrado de la cuenta. `qa:adjuntos` pasaba sus 13
   comprobaciones porque ninguna borraba nada.

4. **La purga nocturna reventaba con un adjunto.**
   `movimiento_adjuntos.movimiento_id` referencia `movimientos(id)` sin
   `on delete`, así que `fn_purgar_papelera` lanzaba `23503`. Como es UNA sola
   sentencia, **un movimiento con adjunto en un espacio cualquiera habría
   impedido purgar la papelera de todos los espacios, cada noche, para
   siempre.** Hoy reporta `succeeded` porque no hay nada que purgar; habría
   empezado a fallar 30 días después del primer usuario real que borrara un
   movimiento con la foto de un recibo.

### La suite E2E volvió a verde

Estaba en **172/175 con 3 fallos**, no en el 175/175 que afirmaba la fase
anterior. Los tres compartían causa: los flotantes de PWA usaban `z-50`, el
mismo que el overlay y el panel de `Sheet`. Con el empate decidía el orden del
DOM y el aviso de "instalar Koontar" quedaba **encima de un modal abierto**,
interceptando sus clics.

Bajarlos a `z-40` los puso donde debían, pero eso solo cambiaba el síntoma: el
aviso seguía visible tras el fondo oscurecido e imposible de pulsar. Ahora hay
una **escala de z-index declarada** en `globals.css` y los flotantes
desaparecen mientras haya un modal abierto (`data-modal-abierto` en el body).

### Desviaciones del documento maestro, corregidas

- **El motor de alertas vuelve a estar dirigido por `reglas_alerta`**, como
  exige §7.3.3 ("cada fila de la tabla es una regla del catálogo, no código
  nuevo"). Antes cableaba 4 condiciones en SQL y la tabla estaba **vacía**.
  Ahora hay un catálogo (`alerta_condiciones`) con **las 10 condiciones de
  §5.13 más `saldo_bajo`**, reglas por espacio con sus propios umbrales y
  canales, y una regla rota apaga su propia condición sin tumbar las otras diez.
- **Los parámetros muertos ya tienen lector.**
  `alertas.canal.{in_app,push,correo}` siembran los canales de cada regla, el
  canal viaja a `alertas_generadas` y el despachador lo respeta.
  `alertas.saldo_bajo.monto` pasó de umbral huérfano a condición de primera
  clase.
- **`kpi.ts` recibe dinero como string exacto.** `KpiInputs` pedía `number` y el
  dashboard hacía **once `Number(...)` seguidos** en el sitio de la llamada: el
  borde de dinero se cruzaba fuera de `money.ts` y de `kpi.ts`, donde nadie lo
  veía. Ninguna puntuación cambió — los valores esperados de los tests son los
  mismos.
- **`CLAUDE.md` declaraba Drizzle ORM y Tremor**, que no están instalados. Ahora
  dice lo que hay y por qué las dos se descartaron.

### Construido de §5.2, §5.12 y §5.14

- **Contador ZBB "Por asignar"** (§5.2.1) en /presupuesto, con validación suave.
- **Proyección de flujo de caja** (§5.12) en /flujo: recurrentes programados +
  promedio móvil de variables + eventos con fecha, y el primer mes en rojo. La
  aritmética de recurrencia sigue en SQL, no se duplicó en TypeScript.
- **Los 10 reportes de §5.14**, con rango de fechas en la URL y exportación CSV.
  Antes /reportes era un menú de cinco enlaces a otras secciones de la app.
- **Vista Kakeibo** (§5.2) bajo /presupuesto: los cuatro grupos, las cuatro
  preguntas y el mapeo de categorías editable.

### Pantalla de reglas de alerta y canales (§5.13) — 5 sep, tarde

`reglas_alerta` tenía contrato, catálogo (`alerta_condiciones`, 11 condiciones)
y datos sembrados por espacio, y **ni una línea de interfaz**: el usuario no
podía apagar un aviso molesto ni mover un umbral. Ya la tiene, en
`/configuracion/alertas`, enlazada desde Configuración → Personalización.

El formulario se construye entero desde `parametros_schema`, así que **añadir
una condición al catálogo la hace aparecer en la pantalla sin tocar la
interfaz** — que es el punto de que el evaluador esté dirigido por tabla.

Las **preferencias de notificación viven aquí y no en una pantalla aparte**: los
canales son por regla, no globales. `in_app` no es un interruptor porque la
campana lee `alertas_generadas` sin mirar el canal — está siempre encendido, y
ofrecer un control que no apaga nada sería peor que no ofrecerlo.

**Tres fallos que la prueba E2E destapó, los tres del patrón de esta fase —algo
devuelve verde y no hace nada—:**

| Qué | Por qué no se veía |
|---|---|
| El `update` de PostgREST filtrado por RLS a cero filas devuelve `error: null` | La acción respondía `{ok:true}` y la pantalla decía "Guardado" sobre un cambio inexistente. Ahora pide `.select("id")` y falla si no tocó nada |
| La interfaz era **optimista**: movía el interruptor antes de confirmar | Pulsar y recargar acto seguido aborta el POST en vuelo y la escritura se pierde. Un usuario hace eso constantemente. Ahora el interruptor refleja solo lo confirmado |
| Los controles se dejaban pulsar **antes de hidratar** | HTML estático sin manejadores: el interruptor se pulsa y no ocurre nada; un `<input>` acepta lo tecleado para que React lo descarte al hidratar. Deshabilitados hasta que monta |

Ninguno se veía leyendo el código. Los tres los encontró la prueba que comprueba
el efecto observable **después de recargar**, nunca el valor de retorno.

**Y tres más que encontró la revisión adversarial, ya con todo en verde:**

| Qué | Por qué importaba |
|---|---|
| La tarjeta se daba por guardada con **su borrador**, no con lo que el servidor escribió | El servidor TRANSFORMA lo que recibe. Vaciar el umbral de una tarjeta puesta al 90% lo dejaba en 50 —el default del catálogo— con el campo en blanco y "Guardado" en verde. Y como `<input type="number">` entrega `""` para cualquier texto ilegible, teclear "abc" hacía lo mismo. Ahora la acción devuelve la fila escrita y la pantalla se pinta con ella; un campo vacío es un **error**, no un respaldo mudo |
| `getReglasAlerta().catch(() => [])` | Convertía un embed roto, una sesión caducada o una migración sin aplicar en la MISMA pantalla que un espacio nuevo: "todavía no hay reglas, abre la bandeja de avisos". El consejo era imposible de seguir porque esa llamada ya se había hecho y descartado. Ahora llega a `(app)/error.tsx` |
| El interruptor arrastraba el borrador de parámetros | Un umbral inválido dejaba la regla **imposible de apagar** —el guardado fallaba por el campo— y sin forma de descartarlo. Ahora el interruptor y los canales mandan lo persistido; solo Guardar manda el borrador, y hay un botón de Descartar |

Además: el umbral de dinero de `saldo_bajo` viaja como **string exacto** hasta
el `numeric` de Postgres (la regla dura del proyecto, que no admite
excepciones); los parámetros que la pantalla no sabe editar se **preservan** en
vez de borrarse al guardar; la Server Action lleva `catch` por si la red se cae;
el error y el "Guardado" van en una región viva para los lectores de pantalla; y
la pantalla dice qué NO hace cada canal —el push necesita además activar el
dispositivo, el correo espera al dominio— en vez de prometer entregas que hoy no
ocurren.

Dos debilidades del propio QA, del mismo patrón:
`«cada alerta guarda el canal»` pasaba por el **DEFAULT de la columna** y habría
seguido en verde aunque el evaluador dejara de copiarlo; y el bloque nuevo
reventaba con un `TypeError` opaco justo en el caso que existe para
diagnosticar.

**Verificación:** 30 pruebas en Vitest sobre el motor puro (**245** en total),
8 comprobaciones nuevas en `qa:alertas` contra la base REAL —incluida la
contraprueba de §9.4: prohibido para el vecino, **permitido para el dueño**— y
`e2e/reglas-alerta.spec.ts`, **20/20** en los cuatro anchos.

### Dos agujeros de escritura cross-tenant alcanzables por `anon` — 6 sep

Los destapó la revisión adversarial de la pantalla de reglas, buscando otra
cosa. Los dos comparten forma con todo lo demás de esta fase: **la guarda
existe, y solo guarda a veces.**

```plpgsql
if auth.uid() is not null then
  ... comprobar membresía ...
end if;
```

`anon` no tiene `auth.uid()`, así que el bloque entero se salta. Y `anon` es
justo el rol que nunca ha demostrado ser nadie: la clave publicable va en el
bundle del navegador.

Medido con esa clave y **sin sesión**:

| Llamada | Antes | Impacto |
|---|---|---|
| `fn_evaluar_alertas {"p_espacio_id": "<de cualquiera>"}` | `200`, sin error | Escribe avisos en el espacio de otro |
| `fn_evaluar_alertas {}` | `200` | Evalúa **todos** los espacios de la base en una petición |
| `completar_onboarding_inicial {"p_espacio_id": "<de otro>", …}` | `200 {"ok":true,"cuenta_id":"…"}` | **Crea una cuenta con saldo inicial en el espacio de otra persona** |
| `sembrar_subcategorias_espacio {"p_espacio_id": "<de otro>"}` | `200` | Siembra categorías ajenas |

Arreglado en `20260906120000` y `20260906121000` revocando `anon` — **no** se
tocó el cuerpo de las funciones del onboarding: el wizard las llama con la
sesión del usuario, que es `authenticated` y sí pasa por la guarda.

**Dos lecciones que valen más que el arreglo:**

1. **`revoke ... from anon` no quita lo que `PUBLIC` concede.** La primera
   migración hizo exactamente eso, corrió sin error, y no cerró nada: `PUBLIC`
   no es un rol al que `anon` pertenezca, es un privilegio implícito que se
   resta aparte. Como `create function` concede `execute` a `PUBLIC` por
   defecto, revocarle a `anon` algo que nunca tuvo a su nombre es una operación
   válida, silenciosa e inútil. Hizo falta una segunda migración con
   `revoke from public, anon` + `grant to authenticated`. Otra vez: la sentencia
   devuelve éxito y no cambia nada.
2. **Por qué la guardia de `20260905006000` no lo cazó.** Inventariaba funciones
   `SECURITY DEFINER` que **no mencionan** `espacio_miembros` en su cuerpo.
   Éstas sí lo mencionan — dentro del `if`. El heurístico no distingue
   "comprueba membresía" de "comprueba membresía a veces".

`qa:rls` gana una regla que no admite matices: **ninguna función `SECURITY
DEFINER` invocable puede ser ejecutable por `anon`** (las de trigger se excluyen
porque no son invocables como RPC; `fn_espacios_usuario_actual` está en una
lista blanca con su motivo escrito: las políticas de RLS la necesitan para todo
rol y para `anon` devuelve `[]`). Con sus contrapruebas: `anon` no puede, y el
dueño del espacio **sí**.

### Checklist Kakeibo en el cierre mensual (§5.19 paso 2) — 6 sep

§5.19 define el cierre como cuatro pasos, y el 2 —*"correr el checklist Kakeibo
si está activo"*— se omitía. El motivo era correcto cuando se escribió y dejó de
serlo el 5 sep: la previsualización del cierre traía literalmente la advertencia
*"El checklist Kakeibo se omite: esa vista todavía no existe en el producto"*,
puesta en julio, cuando `/presupuesto/kakeibo` existe desde septiembre. Una
advertencia caducada es peor que ninguna: afirma algo falso con toda seguridad.

Las cuatro preguntas aparecen ahora en el diálogo de cerrar mes, como cuatro
campos de texto libre y **todos opcionales** — el cierre es "sugerido, no
forzoso" y el checklist también. Se pueden releer después en el histórico de
`/patrimonio`, que es lo que hace que sirvan: Kakeibo funciona por comparación
con lo que uno se dijo el mes pasado, y un formulario que se rellena y nunca se
vuelve a ver no es un método, es un trámite.

**Tres decisiones que parecen detalles y no lo son:**

- **Una columna `jsonb` en `periodos_cierre`, no una tabla de snapshot.**
  La tentación era imitar a `patrimonio_snapshots`. Sería un error doble: esas
  son inmutables por diseño porque son la foto de un cálculo, y una reflexión
  son las palabras del usuario —quien reabre un periodo tiene derecho a
  matizarlas—; y además arrastran el caso sin resolver de que recerrar no genera
  fila nueva por sus índices `unique`. Copiar la forma habría sido copiar el
  defecto.
- **Claves estables (`tengo`, `ahorrar`, `gastando`, `mejorar`), no índices.**
  Guardar por posición haría que reordenar `PREGUNTAS_KAKEIBO` reescribiera en
  silencio lo ya contestado: el mes en que alguien respondió "cómo mejorar"
  pasaría a leerse como su respuesta a "cuánto tengo".
- **Recerrar sin tocar el formulario NO borra lo escrito.** Los snapshots se
  anulan y se reemplazan porque son un cálculo; esto no.

El "si está activo" es el parámetro `cierre.kakeibo.checklist` del catálogo, no
un booleano cableado. Nace encendido: son cuatro campos opcionales en un diálogo
que el usuario abrió a propósito, así que el coste de verlo es un vistazo y el
de esconderlo es que nadie sepa que existe.

**Y una comprobación mía que siempre pasaba.** Tres de los cuatro chequeos
nuevos de `qa:crud` llevaban los argumentos invertidos —`ok(condicion,
etiqueta)` en vez de `ok(etiqueta, condicion)`—, así que evaluaban la
veracidad de una cadena de texto. Verdes pasara lo que pasara. Los delató
leer la salida en vez del código de retorno; es el patrón de toda esta fase,
esta vez en el propio arnés.

**Verificación:** 11 pruebas nuevas en Vitest (**256** en total), 4
comprobaciones en `qa:crud` contra la base REAL —incluida la relectura de la
fila, porque un jsonb que no se puede releer es otra forma de guardar en verde
sin guardar nada— y `e2e/cierre-kakeibo.spec.ts`, 4/4 en los cuatro anchos.

### Corregido: reabrir y volver a cerrar SÍ funciona — 6 sep

Este documento daba el caso por roto: *"`patrimonio_snapshots` y
`kpi_valores_snapshot` son inmutables por diseño y sus columnas `unique`
bloquean la segunda fila"*. **Medido contra la base, es falso.** Las dos tablas
no tienen `unique` de tabla: tienen índices únicos **parciales**
(`uq_patrimonio_snapshots_activo` y `uq_kpi_valores_snapshot_activo`, los dos
`where estado = 'activo'`), así que anular el snapshot viejo libera el hueco —
que es justo lo que `ejecutarCierreAction` ya hacía.

El ciclo completo, recorrido contra la base real: cerrar → reabrir → anular →
insertar deja un solo snapshot activo con el valor nuevo y el anterior en
`anulado`, consultable. Funciona, y funcionaba.

Lo que faltaba no era el arreglo: era la prueba. Nadie había recorrido el ciclo
entero, así que el estado real se documentó de memoria y salió al revés. Ahora
`qa:crud` lo recorre y se pondrá en rojo si alguien convierte cualquiera de esos
dos índices parciales en un `unique` de tabla — que es exactamente lo que haría
alguien reescribiéndolos sin leer esto.

**La lección, que es la misma de toda la fase con el signo cambiado:** un
documento que afirma que algo está roto sin haberlo medido cuesta lo mismo que
uno que afirma que funciona. Aquí el coste habría sido rehacer un arreglo que ya
estaba hecho.

### El cierre guarda el catálogo de §5.11, no seis de catorce — 6 sep

`calcularKpisCierre` guardaba 6 KPIs. El motivo escrito era *"los no-★ no tienen
función pura reutilizable"*, y era cierto solo a medias: `liquidez`,
`endeudamiento_patrimonial`, `variacion_gasto`, `promedio_movil`,
`progreso_metas` e `intereses_pagados_acumulados` **ya tenían** función pura en
`kpi.ts` desde hacía fases; simplemente nadie las conectó al cierre.

Los dos que de verdad faltaban son los dos **★** que el propio documento marca
como de MVP:

- **#4★ Utilización de crédito** — no existía.
- **#7★ Ejecución de presupuesto** — el ratio vivía **cableado dentro de
  `calcularScoreSalud`**, su único lector. Por eso no había nada reutilizable
  que llamar: la fórmula existía, pero enterrada en otra función.

Ahora el cierre guarda hasta 11 códigos, con dos decisiones que importan:

- **Un KPI sin insumo NO se guarda**, en vez de guardarse en `0.00`. El gráfico
  histórico no puede distinguir "cero" de "no se midió", y
  `kpi_valores_snapshot` es inmutable: esa mentira se quedaría para siempre
  dibujando una caída a cero donde solo hubo una consulta que no se hizo.
- **Sin tarjetas no hay `semaforo: verde`, hay `null`.** Un espacio sin crédito
  no mantiene ejemplarmente baja su utilización: no tiene utilización. Igual con
  el presupuesto: sin plan no se puede medir disciplina. Un verde ahí sería
  indistinguible del de quien sí la ejerce.

**De paso, dos cosas que estaban mal y no se veían:**

- El presupuesto del mes que se cierra **no se le pasaba al score**, así que su
  dimensión de presupuesto se quedaba siempre en el valor neutro (5 de 10): el
  score guardado en el cierre no era el que el usuario veía en el dashboard.
  Y se busca el presupuesto **por las fechas del periodo**, no
  `getPresupuestoActual()`: cerrar agosto en septiembre habría medido la
  disciplina de agosto contra el plan de septiembre — el mismo error de
  "instante contra fecha de calendario" que este proyecto ya se comió tres
  veces, con otro disfraz.
- **Un código de KPI mal escrito.** Se escribió `gasto_hormiga` y el catálogo
  dice `gasto_hormiga_mensual`. `kpi_valores_snapshot.kpi_codigo` tiene FK a
  `kpi_catalogo`, así que eso no degrada: revienta el cierre entero, y solo el
  mes que alguien intente cerrarlo. Ni el build, ni los tipos, ni Vitest podían
  verlo — el código es una cadena y el catálogo vive en la base. Ahora `qa:crud`
  comprueba los 11 contra `kpi_catalogo`, con la contraprueba de que la FK de
  verdad rechaza uno inventado.

### Capturas de tienda rehechas — 6 sep

Las de `public/screenshots/` se tomaron con `crear-sesion.cjs`, y se notaba: el
dashboard saludaba con **"¡Buenos días, QA!"** —el nombre sale de
`user_metadata.nombre`— sobre un espacio de tres movimientos de un solo mes.
Servían para la tarjeta de instalación de Chrome, donde las imágenes son
pequeñas; no para una ficha a pantalla completa, donde se lee todo.

Ahora las genera `scripts/qa/sembrar-demo.cjs`: una persona ficticia con nombre
humano, **seis meses** de historial con fechas relativas a hoy (una siembra con
fechas fijas envejece: dentro de un año el gráfico se queda plano a la derecha),
presupuesto en marcha, tres metas en tres estados de progreso, una tarjeta al
26% de su límite y un perfil que da **81/100, "Excelente"** — una ficha de
tienda no debería enseñar el producto con los semáforos en rojo, porque no es
representativo de para qué sirve.

**Cuatro cosas que solo se vieron MIRANDO las imágenes**, ninguna detectable
leyendo código:

| Qué se veía | Causa |
|---|---|
| La tarjeta **"PRIMERA MISIÓN — Registra tu primer gasto"** coronando un espacio con seis meses de movimientos | `espacios.first_action_completed` seguía en `false` |
| El banner **"¿Tienes algún objetivo financiero?"** ocupando un tercio de la pantalla | Las tres metas **no se habían creado**: el progreso no es una columna, sale del saldo de un "bolsillo" enlazado, y `monto_acumulado` no existe. Mi sembrador **se tragaba el error del insert** |
| Barras de progreso **vacías** con "12%" y "44%" escritos al lado | `meta-card.tsx` pinta `var(--${meta.color})` y se sembró un hex: `var(--#2867e4)` no es un nombre válido. La app guarda **tokens** (`chart-6`), no hex. El mismo error estaba en `crear-sesion.cjs` |
| El correo `demo+1788676818857445@…` bajo el nombre, en la barra lateral | La etiqueta acaba siendo la parte local del correo, y el correo se ve |

Y una carrera que sí tiene nombre: el script iniciaba sesión **una vez por
vista**, seis veces seguidas con el mismo usuario. A partir de la quinta, Auth
devolvía la sesión sin validar y la página rebotaba a `/login`; la corrida moría
con un `waitForURL: Timeout` que apuntaba a la navegación, no a la causa.
**Es la misma firma que los 51 fallos transitorios que este documento daba por
irreproducibles** ("redirige a /login"), y aquí sí se reprodujo: seis intentos
bastan. Ahora entra una vez y reutiliza el `storageState`, con una guarda que
falla si la sesión no viaja — seis capturas de un formulario de acceso pasarían
por buenas hasta que alguien las mirase.

La identidad usa `@koontar.test` y `qa:limpiar` se la lleva: las capturas son
PNG que viven en el repositorio, y dejar datos financieros inventados para
siempre en la base de producción no le hace ningún favor a nadie. Verificado
después: **0 identidades de prueba, 2 espacios reales.**

**Lo que queda, y es de producto, no de las capturas:** el minigráfico de salud
financiera del dashboard enseña **un solo punto** por muchos meses de historial
que haya. `ScoreCard` acepta `seriePuntos` y `dashboard/page.tsx` lo llama sin
ese prop, así que siempre pinta el punto de hoy. Conectarlo al histórico de
`kpi_valores_snapshot` es un cambio de producto, no de siembra.

### El despliegue estaba en verde y recibía 401 — 6 sep, noche

Las dos Edge Functions se desplegaron y `qa:despacho` pasó de 4 de 7 a 6 de 7.
**Y la cadena seguía rota.** Cada invocación de `pg_cron` recibía
**`401 No autorizado`**, con el cron reportando `succeeded` como siempre.

**La causa.** El runtime de Edge Functions inyecta `SUPABASE_SERVICE_ROLE_KEY`
con la clave **nueva** del proyecto (`sb_secret_…`, 41 caracteres). En Vault
estaba guardada la **JWT legacy** (`eyJ…`, 219). Las dos funciones comparan
literalmente:

```ts
if (autorizacion !== `Bearer ${servicio}`) return new Response("No autorizado", { status: 401 });
```

Dos formatos distintos de la misma credencial, y ninguna alarma.

**Por qué el QA no lo vio, y es lo más importante de todo esto.** El comentario
de `verificar-despacho.cjs` lo decía en voz alta sin que nadie lo leyera como un
problema:

```js
// 404 = no existe. Cualquier otra cosa (401, 200, 500) significa que sí.
return r.status !== 404;
```

La comprobación respondía **"¿existe?"** y el eslabón se presentaba como
**"¿funciona?"**. Un 401 contaba como éxito. Es exactamente el patrón que este
documento lleva tres fases persiguiendo, esta vez dentro de la herramienta
escrita para detectarlo.

**Lo que hay ahora.** Dos eslabones nuevos, `3c` y `3d`, que invocan
`fn_despachar_alertas()` y `fn_purgar_adjuntos()` **por el mismo camino que el
cron** y leen el código real en `net._http_response`. `net.http_post` es
asíncrono, así que se anota el último id antes de invocar y se espera al nuevo —
sin esa espera se leería la respuesta de la corrida anterior y volvería a mentir,
esta vez al revés. El script pasa de 7 comprobaciones a 9: **8 listas, 1
pendiente** (el correo, que espera al dominio).

Verificado: `3c` y `3d` devuelven **200** con cuerpo real
(`{"alertas":0,"pushEnviados":0,…}`), y en `net._http_response` conviven el
**401 de las 16:32** y los **200 de las 16:40**.

### La mina que quedaba armada

`scripts/secretos-a-vault.cjs` lee de `.env.local` y escribe en Vault. En
`.env.local` la clave sigue siendo la JWT legacy —la usan los scripts de QA
contra PostgREST, y ahí funciona—, así que **volver a correr ese script habría
reescrito Vault con el valor equivocado y devuelto todo a 401**. Y es justo lo
que `CLAUDE.md` manda hacer cuando llegue la clave de Resend.

Ahora el script compara la **forma** del secreto que hay con la del que va a
escribir y **se planta** si no coinciden, nombrando el 401 y el comando que saca
la clave buena (`npx supabase projects api-keys --reveal`). Cambiar la forma de
un secreto que funciona es una decisión, no un efecto secundario de ejecutar un
script. Con `--forzar` se puede, avisando.

Comprobado en vivo: correrlo tal cual **falla**, y Vault queda intacto.

### El push no habría salido nunca, aunque el usuario diera permiso — 6 sep

Preguntado desde producto: *"¿no podemos dejar las notificaciones activadas por
defecto?"*. La respuesta es **no y sí**, y la parte del "sí" era un fallo.

**El permiso del navegador NO se puede conceder por código, y no se debe
intentar.** `Notification.requestPermission()` exige un gesto del usuario, y
pedirlo al entrar es la forma más rápida de que pulse "Bloquear" — un bloqueo
**permanente**: el navegador no vuelve a preguntar y recuperarlo exige entrar en
la configuración del sitio. Eso ya estaba decidido y escrito en
`activar-push.tsx`; no se toca.

**Pero el canal, que sí controlamos, estaba apagado.** `alertas.canal.push`
tenía `valor_default = false`, así que `fn_sembrar_reglas_alerta` creaba todas
las reglas con `canal = {in_app}`. Medido antes del arreglo: **22 reglas, 2
espacios, ninguna con push.** Y el despachador es literal:

```ts
if (canales.includes("push")) { /* ...buscar dispositivos y enviar... */ }
```

O sea: un usuario podía instalar la PWA, pulsar el interruptor, conceder el
permiso, registrar su dispositivo **correctamente**… y no recibir nada nunca.
Para arreglarlo tendría que entrar en `/configuracion/alertas` y encender
"Notificación al teléfono" **regla por regla, once veces**. Nadie hace eso, y
nada se lo decía.

El mismo patrón de siempre con otro traje: **cada pieza reportaba éxito por
separado** —permiso concedido, suscripción guardada, despacho devolviendo 200— y
el conjunto no hacía nada.

**Por qué activarlo por defecto es seguro.** El canal no es la puerta del
consentimiento; la puerta es el permiso del navegador. Con `push` en el canal y
sin dispositivos suscritos, el despachador consulta `suscripciones_push`, no
encuentra ninguna y el bucle no se ejecuta: ni error ni envío. Para quien nunca
conceda el permiso, idéntico a antes. Para quien lo conceda, **funciona sin
configurar nada**.

**El correo no se activa igual, a propósito.** Falta el dominio remitente, y
`alertas_generadas.canal` es histórico —se copia al generar el aviso y no se
recalcula—, así que encenderlo ahora dejaría filas afirmando que debieron salir
por un canal que no existía.

`qa:alertas` gana dos comprobaciones: que cada regla nace con `push`, y que
**no** nace con `correo`. La primera falla antes de la migración (`["in_app"]`) y
pasa después (`["in_app","push"]`). Relleno verificado en la base real: las 22
reglas de los 2 espacios pasaron a `{in_app,push}`.

### Un "0" fantasma en el saldo inicial del onboarding — 6 sep, tarde

Encontrado probando el registro de una cuenta nueva **desde cero, tecleando de
verdad**, no llamando al RPC directamente como hace el arnés de QA. Es el mismo
motivo por el que `e2e/onboarding.spec.ts` existe, y aun así no lo veía: usa
`.fill()`, que escribe el valor final de golpe y nunca pasa por el estado
intermedio donde vivía el fallo.

**El síntoma, tal cual lo vería un usuario real:** llega a "¿Cuánto dinero
tienes actualmente?", el campo se ve vacío con el placeholder `0.00`, empieza a
teclear su saldo y el número que termina guardado no es el que tecleó.

**La causa, confirmada carácter a carácter en producción:**
`onboarding-wizard.tsx` inicializaba `balanceInitial: "0"` en el estado del
wizard. Ese string llega a `PantallaSaldo` como `initialBalance`, y el
componente lo usa como valor **inicial de un `<input>` controlado**. Un `"0"`
ahí no es un placeholder: es texto real, del mismo color que cualquier valor,
ya escrito en el campo desde antes de que el usuario toque nada — la captura de
pantalla lo muestra en negro y en negrita, indistinguible a simple vista de un
cero que alguien hubiera tecleado.

Y el cursor, tras el clic, queda al **principio** del campo. Cada dígito que el
usuario teclea se inserta **antes** de ese `"0"` fantasma:

| Usuario teclea | Cree que escribe | Campo termina en |
|---|---|---|
| `7`, `9` | `79` | `790` |
| `5`,`0`,`0`,`0`,`0` | `50000` | `500000` (×10) |

Confirmado con instrumentación a nivel de DOM (no de React): un único evento
`input` nativo, `isTrusted: true`, con el navegador ya reportando `value: "70"`
tras teclear una sola vez `"7"`. Descartado como artefacto de la herramienta de
prueba: un `<input>` HTML puro sin nada de Koontar, y un segundo `<input>`
inyectado a mano en esa misma página real, **no** reproducen el fallo — solo el
campo del wizard, porque solo él arranca con `value="0"` en vez de `value=""`.

**El arreglo es una línea:** `balanceInitial: ""` en vez de `"0"`. Es seguro
porque los otros dos consumidores de ese valor ya contemplaban la cadena vacía
como equivalente a cero: `VaultPassCard3D` la trata igual que `"0"`
(`!saldo || saldo === "0"`), y `PantallaSaldo.handleSubmit`/`handleOmitir` ya
caen a `"0"` cuando el campo está vacío. El default vacío no cambia ningún
comportamiento de "Guardar" ni de "Omitir" — solo deja de escribir un carácter
donde el usuario todavía no ha escrito nada.

**Verificado, en este orden:** el fallo reproducido en producción antes del
arreglo (con capturas); el arreglo aplicado y `npm run build` local en verde;
la misma prueba de tecleo carácter a carácter contra el build local, ahora en
`""` → `"79"` (no `"790"`); el flujo completo tecleando `32500.75` de verdad y
comprobando que `/cuentas` muestra exactamente **RD$ 32,500.75**, no una cifra
multiplicada; y `e2e/onboarding.spec.ts` completo, **8/8** en los cuatro anchos,
incluida "salir a mitad del wizard no pierde lo ya escrito" — la prueba de que
el arreglo no afecta al caso legítimo de recuperar un valor ya tecleado.

**La lección, otra vez la misma de toda esta fase:** una prueba automatizada
que usa `.fill()` para ir rápido no prueba lo que un usuario hace. Nadie teclea
un monto de golpe; lo teclea dígito a dígito, y ese fue exactamente el estado
que la prueba nunca visitó.

### Verificación de esta fase

    npm run build          # limpio, 35 rutas
    npm run lint           # 0 propios (los 10 avisos son del onboarding en curso)
    npm test               # 204 unitarios (eran 155)
    npm run test:e2e       # sin fallos (excluyendo onboarding, en rediseño)
    npm run qa:despacho    # los 5 eslabones de la cadena de notificaciones
    npm run qa:todo        # + 18 de adjuntos y 31 de alertas contra la base REAL

### Lo que sigue pendiente de verdad

1. **SMTP propio** — sigue siendo el bloqueante nº1. Un dominio desbloquea tres
   cosas: correo transaccional, Play Store y la ficha de Apple.
2. **Claves VAPID** (`node scripts/generar-vapid.mjs`) y **secretos de Vault**.
   Implican claves privadas: se hacen a mano, no se delegan a un agente.
   ✅ **La pública ya está en Vercel** (Production y Preview, 6 sep). Ojo: las
   variables `NEXT_PUBLIC_*` se incrustan en el bundle **en tiempo de build**,
   así que no hace efecto hasta el siguiente despliegue.
3. **Desplegar las dos Edge Functions**: `npx supabase functions deploy
   despachar-alertas --use-api` y lo mismo con `purgar-adjuntos`. Sin la
   segunda, los movimientos con adjunto se quedan en la papelera en vez de
   purgarse — degradación documentada, nada falla.

   **No hace falta `supabase login` ni Docker**, y eso ahorra la tarde que
   costó averiguarlo: `--use-api` empaqueta en el servidor, y el CLI acepta un
   **Personal Access Token** por `SUPABASE_ACCESS_TOKEN` en lugar del login por
   navegador (https://supabase.com/dashboard/account/tokens). El token es **de
   cuenta, no de proyecto** —no se puede acotar a Koontar—, así que lo sensato
   es generarlo, desplegar y revocarlo.

   Comprobado el 6 sep: el CLI de esta máquina **no** tiene sesión
   (`supabase projects list` → `LegacyPlatformAuthRequiredError`), pero el de
   **Vercel sí** (`vercel whoami` → `melvin-ortiz`). Preguntarle a cada CLI vale
   más que mirar si hay un token en `.env.local`.
4. **`pantalla-bienvenida.tsx` es inalcanzable por el fallback `?? "nombre"`**
   de `src/app/onboarding/page.tsx:53`, **no** por el valor por defecto de
   `onboarding_progress` (que es `'welcome'`). Lo que este documento dice más
   abajo sobre eso es incorrecto. Queda para la sesión que rediseña el
   onboarding.
5. **Tiendas de aplicaciones** — ver `TIENDAS.md`. Con `assetlinks.json`
   arreglado, Android ya solo espera el dominio y la cuenta de Play Console.
6. **El minigráfico de salud financiera del dashboard enseña un solo punto.**
   `ScoreCard` acepta `seriePuntos` y `dashboard/page.tsx` lo llama sin ese
   prop. Hay que alimentarlo del histórico de `kpi_valores_snapshot`.
7. **Los tres KPIs del catálogo que siguen fuera del cierre**:
   `variacion_gasto`, `promedio_movil_ingreso_gasto` y `progreso_metas` tienen
   función pura desde hace fases, pero necesitan insumos que el cierre todavía
   no lee (el gasto del mes anterior, la serie histórica y las metas del
   espacio). `intereses_pagados_acumulados` necesita recorrer los pagos de
   deuda del periodo.

---

## Estado al 23 ago 2026 — leer esto antes que el resto

Este documento estaba DESACTUALIZADO: daba por pendientes la papelera, la
reapertura de periodo y la conciliación, que ya existían. Lo de abajo se
conserva por su valor histórico, pero **no es un inventario fiable**. Lo que
sigue sí está medido.

### Resuelto en la sesión del 23 ago (ver `DESIGN-produccion-v1.md`)

- **PWA completa.** No existía nada: ni manifest, ni service worker, ni iconos.
  El SW no cachea NADA autenticado por diseño explícito.
- **Tres fallos de producción**, ninguno visible leyendo código:
  `/auth/recuperar-password` respondía 307 a /login (recuperar contraseña era
  inalcanzable); "Eliminar mi cuenta" fallaba con un 500 opaco y nunca borraba;
  se podían insertar movimientos dentro de un periodo cerrado, invalidando en
  silencio el snapshot de patrimonio y KPIs.
- **Base de datos:** 39 claves foráneas indexadas, 2 funciones SECURITY DEFINER
  con `search_path` fijo, estadísticas del planificador reconstruidas.
- **Exportar datos (CSV)** construido, con protección contra CSV injection.
- **ROI y concentración de cartera** construidos (25 tests).
- **Todos los "Próximamente" retirados o construidos.** Ninguno sobrevive.
- **Lint de 3172 reportados a 0.**

### Verificación disponible

    npm run build     # producción (webpack; Serwist no soporta Turbopack aún)
    npm test          # 135 tests unitarios
    npm run test:e2e  # 127 pruebas en 320/375/768/1280, WebKit real en iOS
    npm run qa:crud   # 71 comprobaciones CRUD contra la base REAL
    npm run qa:limpiar# barre identidades de prueba (@koontar.test)

### Resuelto en la sesión del 24 ago

> El **porqué** de cada decisión y de cada hallazgo está en
> `DESIGN-produccion-v2.md`. Aquí solo el inventario.

Los puntos 2 a 6 de la lista anterior ya no están pendientes:

- **Los `<label>` sin `htmlFor`.** Medidos con el parser de TypeScript, no con
  grep: 62 eran hermanos de su control (rotos de verdad) y se convirtieron en
  asociación implícita envolviéndolo; 3 etiquetaban grupos de botones, donde
  `<label>` no aplica, y usan `role="group"` + `aria-labelledby`
  (`components/ui/grupo-campo.tsx`); 1 usa `htmlFor`. Los 2 restantes ya eran
  correctos.
- **`registrar-sheet.tsx`** ya no tiene `eslint-disable`. El formulario se
  extrajo a `FormularioMovimiento`, montado con `key`, y el `useEffect` con 18
  `setState` desapareció. Respaldado por `e2e/movimientos.spec.ts`, que cubre
  los cinco tipos, el modo edición y —lo importante— que el panel no arrastre
  datos entre aperturas.
- **Transacciones programadas** (`plantillas_recurrentes`, migración
  20260823153000) y **adjuntos** (`movimiento_adjuntos` + bucket privado,
  20260823152000). Sus botones vuelven a anunciarse.
- **`mesesConDatos`**: decidido. Informa la CONFIANZA del score, no la
  puntuación. Razonamiento completo en `calcularConfianzaScore` — resumido:
  puntuar con el historial haría que el score subiera por el mero paso del
  tiempo, mintiendo en `deltaVsMesAnterior` y volviendo incomparables los
  snapshots ya archivados. Ningún usuario ve cambiar su puntuación.
- **Motor de alertas**: evaluador SQL (4 de las 8 condiciones de §5.13 — las
  otras 4 necesitan historial que todavía no existe y fingirlas produciría
  avisos falsos), bandeja `alertas_generadas`, pantalla `/alertas`, push web
  funcionando y correo listo a falta del dominio.

Además: CAGR por posición, exportación CSV de las cinco entidades, pantalla de
tipos de cambio, purga automática de la papelera, logos de 1,7 MB a 81 KB,
`demo-data.ts` eliminado, un usuario QA por proyecto de Playwright (los modales
vuelven a correr en paralelo) y el E2E del wizard de onboarding que faltaba.

### Hallazgos de la verificación contra la base real (24 ago)

Tres cosas que **no se ven leyendo el código** y que aparecieron al ejercitar
el esquema recién aplicado. Las tres están corregidas; se dejan escritas porque
son la clase de error que vuelve.

1. **El evaluador de alertas razonaba en UTC.** Supabase corre el servidor en
   UTC, así que desde las 20:00 hora de RD la base ya cree que es el día
   siguiente: una cuota que vencía HOY no generaba su aviso si el usuario abría
   la app por la noche. Ahora cada condición usa `espacios.timezone`
   (`20260824000000`). El trabajo nocturno de pg_cron nunca lo notó porque
   corre a las 03:30 local, cuando ambas fechas coinciden — un fallo que solo
   existía en el camino que nadie estaba probando.

2. **`create or replace view` no admite columnas en medio.** Añadir
   `primera_compra_fecha` junto a `ultimo_precio_fecha` fallaba con "cannot
   change name of view column". Va al final; recrear la vista habría tumbado lo
   que dependiera de ella.

3. **`DATABASE_URL` es inalcanzable desde una red sin IPv6.** El host directo
   `db.<ref>.supabase.co` solo resuelve a IPv6 en el plan free, y todos los
   scripts de QA morían con un `ETIMEDOUT` de 30 segundos sin explicar por qué.
   `conectarPg()` ahora cae al pooler (IPv4, modo sesión) y explica el motivo si
   fallan los dos.

4. **`pantalla-bienvenida.tsx` es inalcanzable.** El trigger
   `on_auth_user_created` crea el espacio al registrarse, así que al llegar a
   `/onboarding` ya existe uno y la página reanuda desde `onboarding_progress`,
   cuyo valor por defecto es `'nombre'` (índice 2). Ningún usuario ve nunca la
   pantalla 1. Se deja anotado y NO se toca: si esa pantalla debe verse, la
   decisión es de producto (¿arrancar en índice 1 cuando no hay progreso
   guardado?, ¿retirarla?), no una corrección técnica.

5. **El simulador de deudas desbordaba a 320 px.** La tarjeta del comparador
   aplastaba su título a 30 px sin dejarlo partir, porque los items de un flex
   traen `min-width: auto` y la insignia "Menos interés" no encogía. Solo se vio
   al sembrar una deuda en los datos de prueba: hasta entonces el simulador se
   auditaba vacío y no había nada que desbordara. La lección es sobre los datos
   de prueba, no sobre el CSS — un modal sin datos no prueba el modal.

6. **El aviso de "hay una versión nueva" bloqueaba la app.** Flota sobre la
   barra inferior a `+5.5rem`, justo encima del botón redondo de registrar, y
   solo ofrecía "Actualizar" — no había forma de cerrarlo. Quien no quisiera
   actualizar en ese momento se quedaba sin la acción principal de Koontar,
   indefinidamente. Ahora se puede descartar y los dos flotantes de PWA suben a
   `+8.5rem`. Lo destapó Playwright reintentando un clic durante tres minutos
   contra un botón "visible, enabled and stable" que algo tapaba.

7. **El menú "⋯" se cerraba con cualquier scroll.** `DropdownMenu` escuchaba
   `scroll` para cerrarse "y no quedar desfasado". En una pantalla pequeña el
   menú de una fila baja abre parcialmente fuera de vista, el usuario hace
   scroll para verlo — y desaparece. Ahora se REANCLA en scroll y resize
   (`recalcularPosicion`), que era lo que se quería desde el principio. De paso,
   el disparador ganó `aria-label`: era un `role="button"` con solo un icono, y
   un lector de pantalla anunciaba "botón" una vez por fila, todos iguales.

También se endureció `fn_evaluar_alertas`: era SECURITY DEFINER con `execute`
para `authenticated`, así que cualquiera podía disparar la evaluación de un
espacio ajeno pasando su uuid. Ahora exige membresía (`20260823160000`).

### Verificación disponible

    npm run build          # producción — limpio
    npm test               # 155 tests unitarios — 155 pasan
    npm run test:e2e       # 175 pruebas en 4 anchos EN PARALELO — 175 pasan, 4,9 min
    npm run qa:migraciones # valida las pendientes en una transacción revertida
    npm run qa:alertas     # 14 comprobaciones del motor de alertas
    npm run qa:recurrentes # 18 de la recurrencia, la generación y el confirmado atómico
    npm run qa:adjuntos    # 13 del bucket privado y sus policies
    npm run qa:todo        # smoke + 71 CRUD + las tres de arriba, contra la base REAL
    npm run qa:limpiar     # barre identidades de prueba (@koontar.test)

Última corrida completa (24 ago): build limpio, lint 0, 155 unitarios, 175 E2E,
27+44 CRUD y 45 comprobaciones de los módulos nuevos. Todo en verde.

### Lo que sigue pendiente de verdad

1. **SMTP propio** — sigue siendo el bloqueante nº1 para usuarios reales. Ver
   la sección de correo transaccional más abajo; ese contenido sí está vigente.
2. **Claves VAPID** — `node scripts/generar-vapid.mjs`. Sin ellas el push no
   funciona (el correo tampoco, pero ese depende del dominio).
3. **Secretos de Vault** para el despacho automático de notificaciones. Ver la
   cabecera de `20260823155000_despacho_alertas_programado.sql`: ahí queda
   escrito por qué esta es la excepción que justifica usar `service_role`.
4. **Capturas del manifest** — `node scripts/capturar-screenshots.mjs` contra
   `npm start`. Las rutas ya están declaradas; faltan los archivos.
5. **Las 4 condiciones de alerta restantes** de §5.13 (gasto inusual μ+kσ,
   suscripción por vencer, conciliación pendiente, meta en riesgo).
6. **Tiendas de aplicaciones** — ver `TIENDAS.md`.

---

## Correo transaccional (bloqueante para producción)

**Estado actual:** el mailer por defecto de Supabase (`noreply@mail.app.supabase.io`)
está enviando los correos de confirmación. Es **solo para desarrollo/pruebas**
— Supabase lo documenta así explícitamente, con un límite de tasa muy bajo
(pocos correos por hora). Con más de un puñado de registros reales por hora,
empezará a fallar silenciosamente.

**Encontrado en esta sesión:** el enlace de confirmación por defecto (formato
PKCE, `?code=...`) además expiró antes de poder usarse en al menos un intento
-- muy probablemente porque el escáner de seguridad de Gmail pre-visita los
enlaces de correos entrantes y consume tokens de un solo uso antes de que el
usuario haga clic. Esto es un problema conocido de los flujos de confirmación
por link, no un bug de Koontar, pero afecta a cualquier usuario real que use
Gmail/Outlook.

**Qué hace falta:**
1. Dominio propio (ej. `koontar.com`) -- **no puede ser un Gmail** (`info.koontar@gmail.com`
   no funcionará como remitente: Gmail rechaza que terceros envíen "en su
   nombre" por SPF/DKIM/DMARC, es anti-suplantación, no una limitación de
   Supabase).
2. Cuenta en un proveedor de correo transaccional -- **Resend** ya fue la
   decisión tomada (14 jul 2026). Alternativas si cambia: Postmark, AWS SES,
   Mailgun.
3. Verificar el dominio contra Resend (registros DNS: SPF, DKIM).
4. Conectar Resend como SMTP personalizado en Supabase: Authentication →
   Emails → SMTP Settings.
5. **Recién con SMTP propio configurado, Supabase desbloquea editar el
   cuerpo/HTML de las plantillas** (antes de eso, el editor de plantillas del
   dashboard está bloqueado -- confirmado en esta sesión, no es un permiso,
   es una restricción del producto). Con el editor desbloqueado:
   - Cambiar el link de confirmación de `{{ .ConfirmationURL }}` (PKCE) a
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
     -- este formato no depende de una cookie de navegador y es más
     resistente a escáneres de correo que pre-visitan links.
   - Aplicar el diseño de marca (borrador ya escrito, ver abajo).

**Plantilla "Confirm signup" ya redactada, lista para pegar cuando haya SMTP:**

```html
<!DOCTYPE html>
<html>
  <body style="margin:0; padding:0; background-color:#F4F6FB; font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6FB; padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px; background-color:#FFFFFF; border-radius:16px; overflow:hidden;">
            <tr>
              <td style="padding:32px 32px 8px 32px; text-align:center;">
                <span style="font-size:22px; font-weight:800; color:#0F1E3D; letter-spacing:-0.3px;">Koontar</span>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 32px 0 32px; text-align:center;">
                <h1 style="margin:0; font-size:20px; font-weight:700; color:#0F1E3D;">Confirma tu correo</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 32px 24px 32px; text-align:center;">
                <p style="margin:0; font-size:14px; line-height:1.6; color:#5B6479;">
                  Falta un paso para activar tu cuenta y empezar a controlar tus finanzas.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px; text-align:center;">
                <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email"
                   style="display:inline-block; background-color:#2554EB; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none; padding:13px 32px; border-radius:999px;">
                  Confirmar correo
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 32px 32px; text-align:center;">
                <p style="margin:0; font-size:12px; line-height:1.6; color:#9AA2B4;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
                  <span style="color:#2554EB; word-break:break-all;">{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email</span>
                </p>
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;">
            <tr>
              <td style="padding:20px 32px; text-align:center;">
                <p style="margin:0; font-size:11px; color:#9AA2B4;">
                  Si no creaste esta cuenta, puedes ignorar este correo.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
```

Colores en hex (no OKLCH) a propósito: los clientes de correo no soportan de
forma confiable `oklch()`/CSS moderno. `#2554EB`/`#0F1E3D` aproximan el azul
de acción y el navy del sistema de diseño de la app.

**Mismo cambio de plantilla aplica a:** Magic Link, Reset password, Change
email address -- todas usan por defecto el mismo formato PKCE/`ConfirmationURL`
y se benefician del mismo cambio a `token_hash`.

---

## Seguridad / credenciales

- **`service_role` key**: deliberadamente no se guardó en ningún archivo
  durante Fase 5 (ver `DESIGN-fase5.md`, sección de riesgos). Si una tarea
  futura necesita saltarse RLS (ej. una Edge Function admin), evaluarlo
  explícitamente en ese momento -- no reintroducirla "por si acaso".
- **`DATABASE_URL` en `.env.local`**: contiene la contraseña de Postgres en
  texto plano. El archivo está gitignorado (verificado), pero antes de
  producción vale la pena confirmar que esa contraseña nunca se compartió por
  un canal no seguro (chat, captura de pantalla, etc.) y rotarla si hay duda.

---

## Motor financiero

- **Tests Vitest de fórmulas** (regla del proyecto en `CLAUDE.md`: "Toda
  fórmula financiera lleva test en Vitest con los ejemplos numéricos del
  documento como fixture"): Vitest todavía no está instalado. Ninguna fórmula
  de amortización, KPI o meta tiene test todavía -- pendiente antes de confiar
  en esos cálculos con datos reales.
- **Motor de KPIs / score de salud financiera**: hoy el dashboard sigue
  mostrando el score (82, "Excelente") desde `demo-data.ts`, no calculado.
  Pendiente de una tarea propia (fuera del alcance de Fase 5, ver
  `DESIGN-fase5.md`).

---

## Fase 5 -- resto del trabajo (ver `DESIGN-fase5.md`)

- [x] Entorno (Supabase remoto, `.env.local` real)
- [x] Borde de dinero (`src/lib/money.ts`, Dinero.js)
- [x] Auth real (`/login`, `/registro`, `/auth/confirm`, logout, middleware)
- [x] Configuración inicial del espacio: `sembrarCategoriasIniciales()` clona
      `categoria_plantilla` → `categorias` editables (verificado en vivo: 19
      categorías). **Hallazgo:** un espacio recién creado nace VACÍO (0
      categorías, 0 cuentas, 0 movimientos) — no hay trigger de clonado. El
      onboarding inicial debe llamar esta acción y guiar la creación de la
      primera cuenta antes de que Dashboard/Transacciones tengan algo que leer.
- [x] Registrar-movimiento como Server Action (`registrarMovimiento` +
      validación Zod discriminada por tipo + borde `money.ts`). Verificado en
      vivo: ingreso + gasto insertados, CHECK OK, trigger de saldo dejó 54,150
      (55,000 − 850). Nota: `cuentas` usa `moneda_id` (FK), la moneda del
      movimiento se hereda de la cuenta.
- [x] Capa de lectura (`src/lib/queries/*`): `getEspacioId`, `getCategorias`,
      `getCuentas`, `getMovimientos`, `getResumenMes`, `getGastoPorCategoria`
      — datos reales, dinero como string exacto, agregaciones con Dinero.js.
      Verificadas en vivo. Simplificaciones documentadas en el resumen: (a)
      asume moneda base DOP (multi-moneda con conversión = refinamiento, doc
      5.8.2); (b) no incluye aún la porción de interés de `pago_deuda` como
      gasto (doc 5.1.2) — solo `tipo='gasto'`.
- [x] Server Action `crearCuenta` (el espacio nace sin cuentas; onboarding/
      pantalla de Cuentas crean la primera). Respeta el CHECK de bolsillo↔padre.
- **Contrato de lectura de dinero:** PostgREST serializa `NUMERIC` como número
  JS (float) por defecto — prohibido para dinero. Los helpers castean las
  columnas de dinero a texto en el `select` (`monto::text`, `saldo_actual::text`)
  para que lleguen como string exacto a `money.ts`. Verificado en vivo. A futuro,
  centralizar esto en vistas de lectura (junto a `v_libro_movimientos`) para no
  repetir el cast en cada query.
- [x] Dashboard + Transacciones leyendo datos reales del espacio autenticado
      (verificado en build 21 jul 2026: 21 rutas compiladas sin errores)
- [x] Resto de pantallas (Presupuesto, Metas, Deudas) migradas de mocks a
      queries reales. Patrimonio, Flujo e Inversiones quedan pendientes de diseño
      (aún no tienen esquema de BD definido).

---

## Notas de sesión (14 jul 2026)

- Docker/WSL quedó a medias en la máquina de desarrollo (kernel instalado,
  sin distro, Docker sin poder arrancar sin reiniciar Windows). Se optó por
  trabajar contra Supabase remoto en vez de local -- documentado como decisión
  consciente, no como pendiente technical debt.
- `middleware.ts` en Next.js 16.2.10 debe llamarse `proxy.ts` (convención
  renombrada) y vivir en `src/` (no en la raíz) porque el proyecto usa
  directorio `src/`. Causa un fallo silencioso (parece compilar bien, pero el
  archivo nunca se ejecuta) si se coloca mal -- ya corregido, dejar esta nota
  para no repetir el error si se crea otro archivo de convención especial.

## Edición y anulación de movimientos (23 jul 2026)

**Construido:** `anularMovimientoAction` y `editarMovimientoAction` en
`src/lib/queries/movimientos.ts`, menú "⋯" en cada fila de Transacciones
(editar reutiliza el mismo `RegistrarSheet` global vía `useRegistrar()`,
precargado y con el campo Tipo bloqueado).

**Hallazgo de la investigación previa (Paso 0) que cambió el alcance real del
trabajo:** los tres triggers de saldo (`fn_movimientos_actualizar_saldo_cuentas`,
`fn_movimientos_actualizar_saldo_deudas_pago`,
`fn_movimientos_actualizar_saldo_deudas_tarjeta`) YA reaccionaban a `UPDATE`
simétricamente desde que se escribieron por primera vez (0006/0010/0011) —
revierten el efecto de `old` si estaba activo y aplican el de `new` si queda
activo. Igual con la bitácora: `trg_bitacora_movimientos` ya dispara en cada
`UPDATE` de `movimientos`. No hizo falta ninguna migración nueva para que
editar/anular revirtiera saldos o quedara auditado — un simple `UPDATE` desde
la aplicación ya lo dispara todo correctamente. Vale la pena que quien lea el
código en el futuro sepa que esto se confirmó leyendo el trigger, no se asumió.

**Pendiente explícito, no resuelto en esta sesión:**

- **`pago_deuda` no se puede editar**, solo anular (decisión de alcance,
  `puedeEditarseTipo` en `src/lib/movimiento-edicion.ts`). Editar un pago ya
  hecho implicaría recalcular la tabla de amortización de una forma más
  delicada que los otros cuatro tipos. El camino es anular + registrar uno
  nuevo.
- **Periodo cerrado = bloqueo total, no parcial.** Como la UI de reapertura de
  periodo (pendiente desde la sesión de cierre mensual) todavía no existe, un
  movimiento dentro de un periodo cerrado no se puede editar ni anular, sin
  excepción. Cuando exista la reapertura, esta regla se puede relajar en su
  propia sesión — no antes.
- **Cambiar el `tipo` de un movimiento existente sigue sin ser posible** (por
  diseño): el camino es anular + crear uno nuevo del tipo correcto.
- La cobertura de Vitest de esta sesión cubre la lógica de aplicación pura
  (`estaEnPeriodoCerrado`, `puedeEditarseTipo`, `construirCuentasPorTipo`) —
  deliberadamente NO reimplementa en TypeScript la aritmética de reversión de
  saldo, porque esa lógica ya vive (correctamente) en los triggers SQL
  mencionados arriba; duplicarla en un test sería exactamente la "lógica de
  cálculo paralela" que el proyecto prohíbe. Esa correctitud se verificó vía
  E2E real contra producción (ver commit), no vía Vitest.

---

## Deuda Técnica: Fase de Transacciones y Formulario de Registro (14 jul 2026)

### 1. Reconciliación del modelo `Movimiento` (demo) vs esquema real
> Corregido el 15 jul 2026 tras auditar el rediseño de Transacciones contra
> `0006_movimientos.sql` y `0004_categorias`. La versión anterior de esta
> entrada pedía crear varias columnas que **no deben existir** (datos que el
> esquema ya deriva, que viven en otra tabla, o sin base). Clasificación campo
> por campo del type `Movimiento` de `demo-data.ts`:

**A. Mapean directo a columnas reales (sin trabajo de esquema):**
`tipo`, `fecha`, `descripcion`, `monto` (vía `money.ts` → `numeric(14,2)`),
`esHormiga` → `es_hormiga`, `esExtraordinario` → `es_extraordinario`,
`conciliado` → `conciliado`. Cuenta/tarjeta → `cuenta_origen_id` /
`cuenta_destino_id` / `tarjeta_id` (estructural, no un string).

**B. `subcategoria` NO es columna nueva:** `categorias` ya es un árbol
(`categoria_padre_id`). Una subcategoría es otra fila de `categorias` con
padre; el movimiento solo guarda `categoria_id` (apuntando al hijo). El padre
se deriva.

**C. Derivar, NO almacenar:**
- **`metodoPago` / "Efecto" (Débito/Crédito):** ya lo calcula la vista
  `v_libro_movimientos` a partir de origen vs destino/tarjeta. Almacenarlo
  duplica y puede desincronizarse. **No crear columna.**
- **`etiqueta` (Fijo/Semanal/Ocio/Movilidad):** NO es texto libre por
  movimiento — es **derivada y configurable**. Modelo confirmado por el usuario
  (15 jul 2026):
  1. Las **categorías son configurables**, y **cada categoría tiene su propia
     lista de subcategorías** (subcategoría = fila de `categorias` con
     `categoria_padre_id` apuntando a la categoría padre — el árbol ya existe).
  2. La etiqueta se asigna a partir de la relación **Categoría → Subcategoría**,
     vía un **mapeo configurable por espacio** (una tabla, ej.
     `etiqueta_por_categoria(espacio_id, categoria_id → etiqueta)`), editable
     por el usuario en Configuración y en el onboarding.
  3. El movimiento guarda `categoria_id` = la subcategoría elegida (la hoja más
     específica); la etiqueta se **deriva** de esa categoría + el mapeo. No se
     almacena la etiqueta en el movimiento.
  El helper estático `obtenerEtiqueta` (Cat+Subcat cableado en código) es el
  placeholder temporal de ese mapeo dinámico.
  **Pendiente de datos:** el seed actual (`sembrarCategoriasIniciales`) clona
  solo las 19 categorías PADRE (la plantilla global es plana). Falta: (a)
  subcategorías por defecto por categoría, (b) la tabla de mapeo
  Cat+Subcat→Etiqueta, ambas editables. Diseñar junto al onboarding/config, no a
  medias.

**D. Relocar (no va en `movimientos`):**
- **`cuentaMascara`:** los últimos 4 dígitos pertenecen a la CUENTA. `cuentas`
  hoy **no** tiene esa columna — si se quiere, agregar `mascara` a `cuentas`
  una sola vez y hacer JOIN. Nunca duplicar por movimiento.

**E. Sin base — descartar (el usuario mismo los cuestionó):**
- **`centroCosto`, `proyecto`:** conceptos de contabilidad empresarial, sin
  lugar en finanzas personales. Ya no se recolectan como inputs activos.
  Quitar del type `Movimiento` de `demo-data.ts` en la próxima limpieza.

**F. Funcionalidad real pero diferida (necesita su propio diseño):**
- **`recurrente`:** la recurrencia NO es un booleano por movimiento; es una
  "plantilla recurrente" (doc 5.1.3, gastos fijos). No existe tabla aún.
- **`adjunto`:** legítimo, pero requiere Supabase Storage (bucket + enlace
  firmado) + columna de ruta o tabla `movimiento_adjuntos`, no un `text` suelto.
- **`notas`:** el esquema solo tiene `descripcion`. Decidir: fusionar en
  `descripcion` o agregar columna `notas` (menor).

### 2. Lógica del Formulario de Registro (`registrar-sheet.tsx`)
- **Acción de guardar**: El botón "Guardar Movimiento" llama a la función mock `guardar()`. Se debe migrar a un Server Action real que inserte registros en la base de datos Supabase usando RLS para el usuario autenticado.
- **Parametrización dinámica del mapeo Categoría + Subcategoría -> Etiqueta**: El helper `obtenerEtiqueta` está cableado en código. Se debe mover a una tabla de base de datos o almacenamiento local de configuración del usuario una vez se desarrolle la pantalla de parametrización, para permitir la edición personalizada por el usuario.

### 3. Pantallas e Integraciones de Acciones Rápidas
- **Conciliador Bancario**: El botón rápido "Conciliar banco" es un enlace/placeholder. Se debe desarrollar la pantalla del conciliador donde solo se muestren movimientos de cuentas/tarjetas de crédito, y excluir transacciones de efectivo (ya que no tienen flujo bancario).
- **Transacciones Programadas**: El botón "Programadas" necesita la vista/calendario de programación mensual para gestionar, modificar y aprobar recurrencias automáticas.
- **Pantalla de Categorías**: Requiere la interfaz para que el usuario edite y cree sus propias categorías y subcategorías vinculadas a etiquetas del sistema.
- **Papelera de Reciclaje**: El botón "Papelera" debe conectar con una papelera real que contenga registros de transacciones eliminadas, con una política de borrado definitivo automático (ej. 30 días) y opción de restauración rápida.

### 4. Archivos Adjuntos (Pólizas / Recibos)
- **Almacenamiento (Supabase Storage)**: El botón de arrastrar/cargar archivos en el formulario debe subir los documentos a un bucket seguro de Supabase, generar el enlace firmado y guardar el nombre/ruta del archivo en la columna `adjunto` de la transacción.
- **Descarga/Visualización**: El enlace del archivo en `FilaTransaccion` debe resolver la URL firmada de descarga de forma segura y temporal.

## Cierre mensual y snapshots de Patrimonio (23 jul 2026)

**Reparado:** `ejecutarCierreAction` apuntaba a `auditoria_cierres`, una tabla
que nunca existió (la migración `0015_auditoria_cierres.sql`, pese a su
nombre, creó `periodos_cierre` y `bitacora_cambios`). Además no estaba
conectada a ningún componente -- código muerto e inalcanzable. Ahora inserta
en `patrimonio_snapshots` y `kpi_valores_snapshot` (las tablas reales, ya
existentes desde 0013/0014) y marca `periodos_cierre.estado_cierre`. Botón
"Cerrar mes" conectado en `/patrimonio` (`cerrar-mes-dialog.tsx`).

**Pendiente explícito, no resuelto en esta sesión:**

- **UI de reabrir un periodo cerrado:** el modelo ya tiene los campos
  (`periodos_cierre.reabierto`, `motivo_reapertura`) desde 0015, pero no existe
  ninguna acción ni pantalla que los use. Sin reabrir, un periodo cerrado con
  un error queda así permanentemente. Nota de coordinación (ver punto
  siguiente): la edición/anulación de movimientos deberá revisar
  `periodos_cierre.estado_cierre` antes de permitir editar un movimiento
  dentro de un periodo cerrado -- exigir reabrir el periodo primero. Ninguna
  de las dos cosas existe todavía; que quien construya "editar movimiento" no
  lo pase por alto.
- **Reejecutar un cierre reabierto falla, a propósito, sin arreglo automático:**
  `patrimonio_snapshots` y `kpi_valores_snapshot` no tienen policy de UPDATE
  (snapshot inmutable por diseño, §5.10.2) y sus columnas `unique` bloquean
  una segunda fila para el mismo periodo. Si se reabre un periodo y se intenta
  cerrar de nuevo, `ejecutarCierreAction` devuelve un error claro en vez de
  fallar en silencio o duplicar -- pero no genera un snapshot nuevo. Resolver
  esto es parte del trabajo pendiente de "reabrir periodo".
- **Checklist Kakeibo (paso 2 del cierre, §5.19):** se omite siempre --  la
  vista Kakeibo no existe en el producto todavía. El cierre lo declara como
  advertencia visible en la previsualización, no lo finge.
- **Automatización vía Supabase Cron/Edge Function (§7.3.3):** fuera de
  alcance de esta sesión. El cierre es 100% disparo manual (botón).
- **KPIs no-★ en el snapshot:** solo se guardan los KPIs que ya tienen función
  pura reutilizable en `lib/kpi.ts` (`balance_mes`, `tasa_ahorro`,
  `cobertura_fondo_emergencia`, `dti`, `patrimonio_neto`, `score_salud`).
  `ejecucion_presupuesto`, `utilizacion_credito` y el resto del catálogo de 14
  KPIs (§5.11) no se calculan todavía como función pura reutilizable fuera del
  dashboard -- pendiente de extraerlos antes de incluirlos en el cierre.
- **El snapshot de patrimonio refleja el momento en que se ejecuta el cierre,
  no necesariamente el último día exacto del mes:** si el usuario cierra
  julio varios días después de que terminó, el patrimonio guardado es el de
  HOY (saldos actuales de cuentas/deudas/inversiones), no una reconstrucción
  histórica de cómo estaban esos saldos el 31 de julio. Es honesto para el
  caso común (cerrar el mes apenas termina) pero impreciso para cierres
  atrasados. Documentado, no resuelto -- reconstruir saldos históricos
  requeriría un libro mayor con fecha de corte, fuera de alcance.

### 5. Métricas y KPIs de la Página de Transacciones (`page.tsx`)
- **Cruce de Saldos**: Las métricas de "Saldo disponible" se calculan sumando el saldo de las cuentas en mock. Deben obtenerse de las sumas de saldos reales de la tabla `cuentas`.
- **Cálculo de Promedio Diario y Variaciones**: `promDiario` y `totalesMes.variacion...` están cableados. Requieren consultas SQL de agregación para comparar el mes corriente contra el anterior de forma dinámica según el periodo seleccionado.
- **"Efecto" (Débito/Crédito) es derivado, no una columna**: la UI detallada muestra el efecto contable (*Crédito (C)*, *Débito (D)*), pero eso NO viene de un `metodo_pago` almacenado — lo deriva `v_libro_movimientos` de la estructura del movimiento (ver reconciliación #1.C). Al conectar la lectura, tomar el efecto de la vista, no de una columna de texto.

