# Design: Koontar 1.2 — lo que la auditoría destapó

> Fecha: 2026-09-05. Continuación de `DESIGN-produccion-v2.md`.
>
> Esta fase nace de una auditoría profunda que midió el repo y la base de
> producción en vez de leer los documentos. Encontró **tres fallos que ningún
> documento registraba**, una suite E2E que ya no está verde, y una desviación
> del documento maestro que nadie había anotado como decisión.
>
> El valor de esta fase no es el código: es que los tres fallos de P0 comparten
> una misma forma —**algo devuelve verde y no hace nada**— y ninguno era
> visible ni leyendo el código ni corriendo la verificación existente.

---

## 0. Cómo se encontró cada cosa (y por qué importa)

| Fallo | Cómo se destapó | Por qué no se veía antes |
|---|---|---|
| `assetlinks.json` → 307 | `curl` anónimo contra producción | Ninguna prueba pide una ruta pública **sin sesión** |
| Edge Function no desplegada | `POST` a su URL: mismo 404 que una función inventada | El cron reporta `succeeded` porque la función SQL sale por `raise notice` |
| Adjuntos que no se borran | Subir un PNG real y borrarlo como usuario | `qa:adjuntos` tiene 13 comprobaciones y **ninguna borra** |
| E2E 172/175 | Correr la suite | Se daba por buena la corrida del 24 ago |
| `reglas_alerta` sin lector | Consultar la tabla en producción: 0 filas | El evaluador funciona sin ella, así que nada falla |

**La lección transversal, y es la que hay que escribir antes que el código:**
las tres cosas rotas de P0 devuelven éxito. Un 307 es un HTTP válido. Un cron
que sale por `raise notice` es `succeeded`. Un `storage.remove()` denegado por
RLS devuelve `error: null` y `data: []`. Ninguna alarma podía sonar porque
nadie estaba preguntando la pregunta correcta.

De ahí sale el criterio de verificación de esta fase: **cada arreglo trae una
prueba que falla hoy**, y las pruebas nuevas comprueban el efecto observable
(el archivo ya no está, la ruta responde JSON), nunca el código de retorno.

---

## 1. Problema y Contexto

### Qué estamos construyendo

Tres bloques, en este orden:

1. **P0 — lo roto.** Tres fallos en producción, cada uno silencioso.
2. **P1 — la verificación.** Devolver la suite E2E a verde arreglando la causa
   real (un empate de `z-index`), no relajando las pruebas.
3. **P2 — desviaciones y features.** Alinear el motor de alertas con el
   documento maestro, matar los parámetros muertos, corregir el borde de dinero
   de los KPIs, y construir lo que §5.2.1, §5.12, §5.14 y §5.19 especifican y
   el producto no tiene: contador ZBB, proyección de flujo, los 10 reportes y
   la vista Kakeibo.

### Por qué ahora

`assetlinks.json` bloquea Play Store por sí solo, y Play Store es el paso que
ya estaba planificado. Los adjuntos que no se borran son un problema de
privacidad que empeora con cada usuario real: hoy son 3 archivos, con usuarios
son miles y **sobreviven al borrado de la cuenta**. Y una suite en rojo deja de
usarse; el coste de arreglarla crece cada día que se ignora.

### Para quién

- **Usuarios reales**, que todavía no existen: los tres fallos de P0 les
  afectan a todos por igual.
- **Play Store**, bloqueada por una línea de regex.
- **Quien retome el proyecto**, que hoy leería `DESIGN-produccion-v2.md` §4.2 y
  creería que faltan tres cosas por configurar cuando son cuatro.

### Scope

**Incluye:**
- `.well-known` accesible sin sesión, con prueba de regresión.
- Borrado real de adjuntos: policy de `DELETE`, limpieza al eliminar la cuenta,
  y purga de los bytes cuando la papelera purga su movimiento.
- Dejar la cadena de despacho **desplegable en un comando**, y documentar con
  precisión los cuatro eslabones (hoy se documentan tres).
- Escala de `z-index` explícita; suite E2E de vuelta en verde.
- Evaluador de alertas **dirigido por `reglas_alerta`**, con las 10 condiciones
  de §5.13 y los canales por regla.
- `kpi.ts` recibiendo dinero como string exacto.
- Contador ZBB "Por asignar" (§5.2.1), vista Kakeibo (§5.19), proyección de
  flujo (§5.12) y los 10 reportes de §5.14 con rango de fechas y exportación.
- `CLAUDE.md` reflejando el stack instalado.

**Explícitamente NO incluye:**
- **Todo el onboarding.** Se está rediseñando en paralelo en otra sesión. No se
  toca `src/app/onboarding/**`, `src/components/onboarding/**`,
  `src/lib/queries/onboarding.ts`, `src/lib/schemas/onboarding.ts` ni
  `e2e/onboarding.spec.ts`. Ver §7.
- **Generar las claves VAPID.** Implican una clave privada; se generan a mano.
- **Escribir los secretos de Vault y desplegar la Edge Function.** El CLI de
  esta máquina no tiene sesión (`supabase login`). Se deja el comando exacto y
  una comprobación que dice si está hecho o no.
- Comprar el dominio, Resend, cuentas de tienda.

---

## 2. Exploración de Alternativas

Solo se documentan las decisiones donde había una elección real. Lo demás fue
construir.

### 2.1 `.well-known` — dónde se hace público

**Opción A: añadirlo a `RUTAS_PUBLICAS`.**
El middleware corre igual y decide no redirigir.

- ✅ Un solo lugar donde se lee la lista de rutas públicas.
- ❌ Gasta un refresco de sesión de Supabase en cada petición de un robot de
  Google. `assetlinks.json` no tiene nada que ver con sesiones.
- ❌ No protege si mañana `updateSession` cambia su orden de guardas.

**Opción B (elegida): excluirlo en el `matcher` de `proxy.ts`.**
El middleware ni siquiera se ejecuta para ese prefijo.

- ✅ Es la misma familia que `sw.js` y `manifest.webmanifest`, que ya están
  exentos ahí por la misma razón: son recursos leídos por máquinas sin sesión.
- ✅ Cubre de una vez `apple-app-site-association`, que iOS pedirá para los
  universal links y **no tiene extensión** — el matcher actual tampoco lo
  dejaría pasar. Se excluye el prefijo `.well-known`, no el archivo.
- ❌ La regex del matcher es frágil y difícil de leer.
- ❓ **Mitigación:** una prueba E2E que pide la ruta **sin sesión** y exige 200
  + `application/json`. Es la prueba que no existía y por la que el fallo vivió
  desde que se escribió la ruta.

**Opción C: hacer las dos.** Descartada: dos mecanismos para una garantía
significa que dentro de un año nadie sabrá cuál es el que manda, y quitar el
"redundante" reintroducirá el fallo.

### 2.2 Purga de los bytes de un adjunto cuando la papelera purga su movimiento

El problema real: `fn_purgar_papelera` corre en `pg_cron`, y **SQL no puede
llamar a la API de Storage**. Borrar la fila de `storage.objects` a mano
elimina la metadata pero deja el objeto en el almacén — un huérfano invisible
que se sigue facturando.

**Opción A: una tabla-cola de rutas por purgar.**
- ❌ El documento maestro §7.5 prohíbe explícitamente las colas de mensajes.
  Y una cola con un solo consumidor no es una cola, es una tabla con un `for`.

**Opción B: que la app purgue al abrir la papelera.**
- ❌ La purga tiene que ocurrir sin que nadie abra la app; es el punto entero de
  que corra en `pg_cron`.

**Opción C (elegida): una segunda Edge Function `purgar-adjuntos`, invocada por
el mismo `pg_cron` y con el mismo mecanismo de Vault que el despacho.**
- ✅ Es exactamente el patrón que §7.3.3 del documento maestro prescribe
  (Edge Function + Cron), y ya hay uno construido: se copia la forma, no se
  inventa una.
- ✅ Comparte los secretos de Vault con el despacho: no añade configuración
  nueva, se engancha a la que ya hay que hacer.
- ❌ Es una segunda función que desplegar.
- ❓ **Mitigación:** degrada igual que el despacho — si los secretos no están,
  registra un aviso y sale; los movimientos se purgan igual y solo quedan los
  bytes, que es exactamente el estado de hoy. No empeora nada mientras no se
  configure.

**Sobre el orden de las operaciones:** primero se borran los bytes, después la
fila. Al revés, un fallo entre ambos pasos deja un archivo sin ninguna fila que
lo nombre — imposible de encontrar. Con este orden, un fallo deja la fila
apuntando a bytes ausentes, que la interfaz ya sabe manejar y la siguiente
corrida vuelve a intentar.

### 2.3 El evaluador de alertas: cableado en SQL vs. dirigido por tabla

`DESIGN-produccion-v2.md` §2.3 construyó un evaluador con 4 condiciones
cableadas y dejó `reglas_alerta` vacía. El documento maestro §7.3.3 dice lo
contrario, literalmente: *"cada fila de la tabla es una regla del catálogo, no
código nuevo"*.

**Opción A: retirar `reglas_alerta` y corregir el documento maestro.**
- ✅ Menos piezas. Un evaluador cableado no admite reglas mal formadas.
- ❌ Añadir una condición sigue siendo una migración de SQL, y el catálogo de
  §5.13 tiene 10. Peor: los umbrales por regla y los canales por regla no
  tienen dónde vivir, y por eso hoy hay tres parámetros de canal que **nadie
  lee**. La tabla vacía no era un descuido: era el síntoma.

**Opción B (elegida): evaluador dirigido por `reglas_alerta`.**
`CLAUDE.md` es explícito: si el documento maestro choca con una preferencia
genérica, gana el documento.

- ✅ Cada espacio decide qué vigilar, con qué umbral y por qué canal.
- ✅ Los tres parámetros de canal dejan de estar muertos: pasan a ser el
  **default con el que se siembra** cada regla nueva.
- ✅ Destraba la pantalla de reglas, que hoy no puede existir porque no hay nada
  que editar.
- ❌ Una regla mal formada podría hacer fallar la evaluación nocturna entera.
- ❓ **Mitigación:** el `codigo` de cada regla se valida contra un catálogo
  (`alerta_condiciones`), y el evaluador ignora en silencio —con aviso en la
  bitácora— cualquier regla cuyo código no reconozca. Una regla rota apaga su
  propia condición, nunca las otras nueve.

**Sobre fingir condiciones sin datos.** La fase anterior dejó 4 condiciones sin
implementar con un razonamiento correcto: *"un motor de alertas que alerta de
más se silencia"*. Ese razonamiento **no se descarta, se codifica**: cada
condición que depende de historial lleva su propio mínimo de muestra como
parámetro de la regla (`minimo_historial`), y por debajo de él la regla no
evalúa. Así la condición existe y no miente.

### 2.4 Dinero en `kpi.ts`

**Opción A: Dinero.js de extremo a extremo.** ❌ Dinero.js no divide de forma
natural; cada ratio exigiría un patrón artificioso, y un score 0-100 no gana
nada con centavos exactos en un paso intermedio.

**Opción B: aceptar `number` y escribirlo como excepción en `CLAUDE.md`.**
❌ La regla dura del proyecto vale precisamente porque no tiene excepciones. La
primera excepción es la que enseña a pedir la segunda.

**Opción C (elegida): el borde exacto, la aritmética en `number`.**
`KpiInputs` recibe los montos como el string `NUMERIC` que Postgres devuelve, y
`kpi.ts` los convierte **una sola vez** con `money.ts` al entrar. La aritmética
de ratios sigue en `number` dentro de la función, donde el error de coma
flotante no puede acumularse ni persistirse.
- ✅ Respeta la regla donde importa: en la frontera con la base.
- ✅ Elimina la conversión silenciosa que hoy hacen los llamadores.
- ❌ Toca los tests existentes de `kpi.test.ts`.
- ❓ **Mitigación:** los fixtures cambian de `1000` a `"1000.00"`; los valores
  esperados **no cambian**. Si alguno cambia, es un fallo que existía.

---

## 3. Arquitectura

### 3.1 La cadena de despacho, con sus cuatro eslabones

`DESIGN-produccion-v2.md` §4.2 documenta tres. Son cuatro, y el que falta es el
que hace que los otros tres no importen:

```
  fn_evaluar_alertas (pg_cron 07:30)        ← FUNCIONA
        │  escribe en alertas_generadas
        ▼
  alertas_generadas ──────────────────────► campana in-app   ← FUNCIONA
        │
        ▼
  fn_despachar_alertas (pg_cron 07:45)      ← sale por raise notice
        │  necesita: secretos de Vault           (Vault vacío)
        ▼
  Edge Function despachar-alertas           ← NO DESPLEGADA  ← el cuarto
        │  necesita: deploy + VAPID + Resend
        ├──► Web Push   (necesita VAPID)
        └──► Correo     (necesita dominio + Resend)
```

Los cuatro se documentan en una sola tabla en `PENDIENTES.md`, y
`scripts/qa/verificar-despacho.cjs` los comprueba **uno por uno** y dice cuál
falta. Hoy no existe ninguna comprobación de esto: por eso el cuarto eslabón se
perdió.

### 3.2 Escala de `z-index`

Hoy hay una escala implícita y con un empate. El empate es el fallo:

| Hoy | Capa | Problema |
|---|---|---|
| 20 | `top-bar` | — |
| 30 | `bottom-nav`, `sidebar` | — |
| **50** | **flotantes PWA** | **empata con el modal** |
| **50** | **overlay y panel de `Sheet`** | **empata con los flotantes** |
| 50 | `menu-perfil` | empata con el modal |
| 9999 | `dropdown-menu` | fuera de escala |

Con el empate decide el orden del DOM, y los flotantes de PWA ganan: quedan
**por encima de un modal abierto**, interceptando sus clics. Es el mismo fallo
que `DESIGN-produccion-v2.md` §3.1 ya corrigió en otro sitio — allí el aviso
tapaba el botón de registrar; aquí tapa el modal entero.

Escala nueva, declarada en un solo sitio y comentada:

```
  10  contenido elevado dentro de una tarjeta
  20  top-bar
  30  navegación fija (bottom-nav, sidebar)
  40  flotantes de PWA          ← por DEBAJO del modal, a propósito
  50  overlay y panel de modal
  60  menús que salen DE un modal (dropdown, menu-perfil)
```

**Por qué los flotantes bajan y el modal no sube:** un aviso de "instalar la
app" no debe poder tapar nada que el usuario haya abierto a propósito. La
prioridad la marca la intención, no la novedad.

### 3.3 Evaluador dirigido por tabla

```
  alerta_condiciones (catálogo global, 10 filas)
        │  define: codigo, etiqueta, parámetros que admite, si necesita historial
        ▼
  reglas_alerta (por espacio)
        │  codigo → una fila del catálogo
        │  parametros jsonb → {"dias": 3, "minimo_historial": 6}
        │  canal text[] → {in_app, push}
        ▼
  fn_evaluar_alertas(espacio)
        │  for regla in reglas activas del espacio:
        │      case regla.codigo → bloque de condición
        │      codigo desconocido → se ignora, se anota, sigue
        ▼
  alertas_generadas (canal copiado de la regla que la disparó)
        ▼
  fn_despachar_alertas → Edge Function → solo los canales de esa fila
```

**Límites de módulo:**
- `alerta_condiciones` — catálogo global, inmutable para el usuario. Es lo que
  el producto sabe vigilar.
- `reglas_alerta` — por espacio. Es lo que **este** usuario quiere vigilar.
- `fn_evaluar_alertas` — solo evalúa. No envía, no decide canales.
- Edge Function — solo envía. No decide qué es una alerta.

### 3.4 Reportes (§5.14)

Los 10 reportes comparten un contrato y no son 10 pantallas sueltas:

```
  ParametrosReporte { desde, hasta, cuentaId?, moneda }
        ▼
  src/lib/queries/reportes.ts   ← una función por reporte, todas devuelven
        │                          dinero como string exacto
        ▼
  src/lib/reportes.ts           ← motor puro: agregación, varianzas, medias
        │                          móviles. Testeable con Vitest.
        ▼
  /reportes/[slug]              ← una ruta, 10 slugs, un layout con el
                                   selector de rango y el botón de exportar
```

**Por qué una ruta con slug y no diez rutas:** la regla de §5.14 es que *todo*
reporte es exportable y filtrable por rango. Con diez rutas, esa regla se
implementa diez veces y se rompe en la undécima.

---

## 4. Contrato de Datos

### `alerta_condiciones` (catálogo nuevo, global)

```
codigo            text PK      'gasto_inusual'
etiqueta          text         'Gasto inusual'
descripcion       text         para la pantalla de reglas
severidad_default severidad_alerta
ruta              text         a dónde lleva la alerta
requiere_historial boolean     si necesita muestra mínima
parametros_schema jsonb        {"k": {"tipo":"numero","default":2}, ...}
```

**Invariante:** el catálogo es global y de solo lectura para `authenticated`.
Un usuario elige entre lo que el producto sabe vigilar; no inventa condiciones.

### `reglas_alerta` (ya existe, se le da contrato)

```
codigo      text      FK → alerta_condiciones.codigo   ← lo que faltaba
parametros  jsonb     solo claves declaradas en parametros_schema
canal       text[]    default del espacio al sembrarse
activa      boolean
```

**Transiciones válidas:** `activa true ↔ false` siempre. `codigo` es inmutable
una vez creada la regla: cambiarlo reescribiría el significado del historial de
avisos ya recibidos, que es justo lo que la separación en tres tablas de
`DESIGN-produccion-v2.md` §2.3 existe para evitar.

### `KpiInputs` (cambio de tipo)

```
antes:  ingresosMes: number
ahora:  ingresosMes: string   // NUMERIC exacto de Postgres, ej. "45000.00"
```

**Invariante:** ningún monto entra a `kpi.ts` como `number`. La conversión
ocurre una vez, al entrar, con `money.ts`.

### `ParametrosReporte`

```
desde     string   ISO date, inclusive
hasta     string   ISO date, inclusive, >= desde
cuentaId  uuid?    ausente = todas
moneda    CodigoMoneda
```

**Invariante:** todo reporte devuelve dinero como string exacto. Ninguno
redondea antes de la capa de presentación.

---

## 5. Riesgos

| Riesgo | Prob. | Impacto | Mitigación | Plan B |
|---|---|---|---|---|
| Migrar el evaluador a tabla deja espacios sin reglas y **apaga las alertas en silencio** | Alta | Crítico | La migración siembra reglas para todos los espacios existentes en la misma transacción, y `qa:alertas` comprueba que un espacio recién creado nace con reglas | La condición cableada se conserva como fallback si el espacio no tiene ninguna regla |
| Colisión con el rediseño de onboarding en curso | Alta | Mayor | Ningún archivo de onboarding se toca (§7); el arreglo de `pantalla-bienvenida` se cede | Si algo choca, gana la otra sesión: este trabajo se rebasa encima |
| Borrar bytes de Storage es irreversible | Media | Crítico | Solo alcanza a adjuntos ya anulados cuyo movimiento superó la retención; se deja constancia en `bitacora_cambios` antes, igual que la purga de movimientos | La retención es un parámetro por espacio: ponerlo alto desactiva la purga |
| `fn_evaluar_alertas` recorre reglas × entidades y degrada a escala | Baja | Mayor | El bucle exterior son reglas (≤10 por espacio), el interior ya estaba indexado | Evaluar por espacio en vez de todos de una |
| Cambiar `KpiInputs` a string rompe llamadores silenciosamente | Media | Mayor | TypeScript lo hace un error de compilación, no un fallo en runtime | — |
| Los 10 reportes sin datos reales se "verifican" vacíos | Alta | Mayor | Los E2E siembran datos antes de auditar. Es la lección de §3.5 de la fase anterior: *un modal sin datos no prueba el modal* | — |

---

## 6. Plan de Verificación

Cada arreglo trae **una prueba que falla hoy**. Sin eso, no es un arreglo, es
una afirmación.

| Qué | Prueba que falla hoy |
|---|---|
| `.well-known` | E2E: petición **sin sesión** → 200 + `application/json` |
| Borrado de adjuntos | `qa:adjuntos`: subir, borrar, **listar y no encontrarlo** |
| Purga de bytes | `qa:adjuntos`: purgar un movimiento anulado y comprobar el bucket |
| Cadena de despacho | `qa:despacho`: los 4 eslabones, uno por uno, diciendo cuál falta |
| z-index | La suite E2E completa, en verde y sin `addLocatorHandler` agotándose |
| Evaluador por tabla | `qa:alertas`: desactivar una regla y comprobar que su aviso **no** aparece |
| Canales | `qa:alertas`: una regla solo `in_app` no marca la alerta para push |
| `kpi.ts` | `kpi.test.ts` con fixtures string y **los mismos valores esperados** |
| Reportes | Vitest del motor puro + E2E con datos sembrados |

### Antes de código
- [x] Alternativas evaluadas (§2)
- [x] Problema definido sin ambigüedad
- [x] Riesgos identificados (§5)
- [x] Contrato de datos claro (§4)

### Después
- [ ] `npm run build` limpio · `npm run lint` 0
- [ ] `npm test` verde
- [ ] `npm run test:e2e` **175/175**, sin fallos
- [ ] `npm run qa:todo` verde, incluidas las comprobaciones nuevas
- [ ] `PENDIENTES.md` refleja el inventario medido, no el recordado

---

## 7. Lo que esta fase NO toca, y para quién queda

**El onboarding se está rediseñando en paralelo.** Nada de
`src/app/onboarding/**`, `src/components/onboarding/**`,
`src/lib/queries/onboarding.ts`, `src/lib/schemas/onboarding.ts` ni
`e2e/onboarding.spec.ts` se modifica aquí.

Un hallazgo de la auditoría cae dentro de ese territorio y se cede íntegro:

> **`pantalla-bienvenida.tsx` es inalcanzable por una línea, no por diseño.**
>
> `PENDIENTES.md` y `DESIGN-produccion-v2.md` §6.4 lo atribuyen al valor por
> defecto de `onboarding_progress`. **Es incorrecto.** La columna tiene
> `DEFAULT 'welcome'` desde la migración `20260721200000`. Lo que la anula es
> el fallback de `src/app/onboarding/page.tsx:53`:
>
> ```ts
> const currentScreen = SCREEN_INDEX[progress?.current_screen ?? "nombre"] ?? 2;
> ```
>
> Un usuario nuevo **no tiene fila** en `onboarding_progress` —el trigger
> `on_auth_user_created` crea el espacio, no el progreso—, así que `progress`
> es `null` y el `?? "nombre"` lo manda a la pantalla 2. La rama
> "Nuevo usuario — arrancar desde pantalla 1" del final de ese archivo es
> **código muerto**: `getEspacioId()` nunca devuelve `null` porque el trigger ya
> creó el espacio.
>
> No es una decisión de producto pendiente. Es un `?? "nombre"` donde la base ya
> decía `'welcome'`.

Tampoco se generan claves VAPID ni se escriben secretos en Vault (implican
claves privadas), ni se despliegan las Edge Functions: el CLI de esta máquina
no tiene sesión. Se deja el comando exacto y una comprobación que dice si está
hecho.

---

## Notas y Pendientes

- Si el rediseño de onboarding cambia `onboarding_progress`, la comprobación de
  `qa:despacho` y las de alertas no se ven afectadas: no dependen de esa tabla.
- `alertas.saldo_bajo.monto` lleva sembrado desde la fase anterior sin
  evaluador. Con el catálogo de condiciones pasa a ser una condición de primera
  clase (`saldo_bajo`), no un parámetro huérfano.
- La escala de `z-index` deja `dropdown-menu` bajando de 9999 a 60. Si algo
  dependía de que fuera absurdamente alto, saldrá en la suite E2E de modales,
  que audita los cuatro anchos.

---

## 8. Lo que las revisiones destaparon (y por qué merecía la pena hacerlas)

Esta fase pasó por tres revisiones después de estar "terminada" y en verde:
seguridad, adversarial (tres personas hostiles) y correctitud. Las tres
encontraron cosas reales. Eso es el dato: **la verificación estaba completa y
verde, y aun así quedaban seis defectos**, tres de ellos con impacto en datos.

### 8.1 Tres funciones `SECURITY DEFINER` publicadas sin querer

La revisión de seguridad encontró el mismo defecto en tres sitios recién
escritos: `fn_sembrar_reglas_alerta`, `fn_sembrar_kakeibo` y
`fn_parametro_booleano`. Todas `SECURITY DEFINER`, todas recibiendo un
`espacio_id` por parámetro, ninguna comprobando nada.

**La causa raíz no es descuido, es un default del lenguaje.** En Postgres,
`create function` concede `execute` a `PUBLIC`. Una función nueva queda
publicada como RPC de PostgREST para `anon` y `authenticated` **sin que nadie
lo escriba en ningún sitio**. Hay que revocarlo activamente, y es exactamente el
tipo de cosa que no se ve leyendo el diff: lo que falta no aparece.

El agujero era real: un usuario cualquiera podía sembrar reglas de alerta en el
espacio de otro (reactivando avisos que la víctima había apagado) y `anon` podía
leer parámetros de cualquier espacio con la clave pública.

Los arreglos son de tres formas distintas, y la forma importa:

| Función | Arreglo | Por qué esa y no otra |
|---|---|---|
| `fn_sembrar_reglas_alerta` | `revoke execute` | Solo la llaman un trigger y `fn_evaluar_alertas`, que ya exige membresía. **No** se le añadió guarda de membresía en el cuerpo: el trigger corre `after insert on espacios`, cuando la fila de `espacio_miembros` puede no existir todavía, y una guarda ahí habría roto el registro de usuarios nuevos |
| `fn_sembrar_kakeibo` | pasar a `security invoker` | La llama la aplicación, así que revocarla no valía. Con `invoker`, un `espacio_id` ajeno hace que la RLS devuelva cero categorías: no escribe, no filtra cuántas tiene el otro, y no hace falta ninguna excepción |
| `fn_parametro_booleano` y `fn_parametro_numero` | `revoke execute` | Solo las llaman otras funciones SQL. La segunda arrastraba el defecto desde `20260823154000`: se revocaron las dos a la vez para no dejar media puerta abierta |

**La guardia que quedó es más valiosa que los tres arreglos.**
`scripts/qa/verificar-rls.cjs` no tiene una lista de nombres: interroga
`pg_proc` por TODA función `SECURITY DEFINER` de `public` que acepte un `uuid`,
siga ejecutable por `authenticated` y no mencione `espacio_miembros` en su
cuerpo. Una función nueva con este defecto pone la comprobación en rojo sola.

En su primera ejecución encontró **tres más**, preexistentes. Una
(`fn_dias_retencion_papelera`) se revocó. Las otras dos
—`completar_onboarding_inicial` y `sembrar_subcategorias_espacio`— son escritura
cross-tenant real y **quedan sin arreglar a propósito**: son territorio del
rediseño de onboarding que corre en paralelo, y las llama el cliente, así que
necesitan una guarda de membresía en el cuerpo en vez de una revocación. Están
en `DEUDA_CONOCIDA` dentro del script, que las imprime en voz alta en cada
corrida.

### 8.2 La zona horaria, por tercera vez

La revisión adversarial encontró lo más grave, y lo encontró **el Saboteador y
el Nuevo Empleado a la vez** — señal de problema sistémico, no de bug puntual.

`movimientos.fecha` es `timestamptz`: un instante. Un rango de reporte son dos
fechas de calendario, que solo significan algo dentro de una zona horaria. La
capa de reportes las mezclaba:

```ts
.lte("fecha", `${rango.hasta}T23:59:59.999Z`)   // medianoche UTC
```

En República Dominicana (UTC−4) eso son las 19:59 del día 31. **Un gasto anotado
esa misma noche a las 21:00 desaparecía del reporte de su mes.** Lo mismo en
`fn_proyeccion_recurrentes`, `fn_gasto_variable_promedio`, `fn_kakeibo_por_grupo`
(las tres con `current_date` o `::date` en la zona del servidor) y en
`rangoDesdePreset` / `mesesFuturos`, que leían `getUTCMonth()`.

**Este proyecto ya se comió esta lección entera.** `fn_evaluar_alertas` tuvo el
mismo fallo y `DESIGN-produccion-v2.md` §3.2 le dedicó media página: *"desde las
20:00 hora de RD la base ya cree que es el día siguiente"*. Las funciones nuevas
se escribieron el mismo día que se leyó esa nota y repitieron el patrón.

Por eso el arreglo no es un parche en seis sitios sino un módulo:
`src/lib/zona-horaria.ts`, con `limitesUtcDelRango()` y `hoyEnZona()`. Y por eso
`rangoDesdePreset` y `mesesFuturos` cambiaron de firma para recibir un
`YYYY-MM-DD` en vez de un `Date`: **un string de fecha no tiene zona horaria que
interpretar mal**. El tipo hace imposible volver a equivocarse; un comentario no.

Se usa `Intl` y no una constante de −4 horas porque el espacio guarda su
`timezone` desde el onboarding y puede ser cualquiera. Un usuario en Madrid
tiene horario de verano y una constante daría una hora de error medio año.

Verificado contra la base con el contraste que importa: el mismo gasto
(1 abril 01:00 UTC) cae en **marzo** con el espacio en `America/Santo_Domingo` y
en **abril** con el espacio en `UTC`. Sin ese segundo caso, la prueba solo
demostraría que el número sale bien por casualidad.

### 8.3 Los tres hallazgos menores, y por qué se arreglaron igual

- **`rangoValido` validaba la forma, no la fecha.** La regex acepta
  `2026-13-45`, que llegaba tal cual a PostgREST: una URL escrita a mano tumbaba
  la página. Ahora se comprueba con el viaje de ida y vuelta por `Date`.
- **`metas` e `inversiones` ignoran el rango** —son fotos del estado actual, no
  agregados de un periodo— pero la pantalla mostraba el selector igual. El
  usuario cambiaba a "mes pasado", veía los mismos números y concluía que el
  filtro estaba roto. Ahora lo dicen.
- **Los precios de las equivalencias del gasto hormiga estaban cableados** en
  TypeScript, contra la regla de cero números mágicos. Pasaron a
  `parametros_catalogo` con la precedencia del sistema; el valor en código queda
  como último respaldo para que el motor puro siga siendo testeable sin base de
  datos.
- **`mediaMovil` dividía dinero en coma flotante** y el resultado se muestra
  como importe. Ahora usa `repartirMonto`, que divide en centavos enteros y
  reparte el resto — lo que hace un banco al prorratear.

### 8.4 Lo que esto dice del proceso

Las tres revisiones corrieron sobre código que ya tenía build limpio, 204 tests
unitarios en verde, 203 pruebas E2E en verde y toda la verificación contra la
base real pasando. **Ninguna de esas señales podía encontrar lo que encontraron
las revisiones**, y por el mismo motivo que los cuatro fallos de §0: las pruebas
comprueban lo que alguien pensó en comprobar.

- Ninguna prueba llamaba a una función con el espacio de OTRO usuario.
- Ninguna prueba anotaba un movimiento a las 21:00 del último día del mes.

Las dos guardias que quedan de esta fase —el inventario de `pg_proc` y el
contraste de zona horaria— existen para que la próxima vez no haga falta una
revisión para encontrarlo.

---

## 9. Coordinación con el rediseño de onboarding

Esta fase corrió en paralelo con otra sesión que rediseñaba el onboarding. Las
dos tocaron el mismo repositorio a la vez, y eso dejó tres lecciones que valen
más que el código.

### 9.1 Lo que la separación de territorios sí evitó

Ningún archivo se pisó. El commit del onboarding (`b3b39d3`) toca 21 archivos y
todos son suyos; el de seguridad (`05f8290`), dos. El resto del árbol quedó
intacto. Declarar la frontera por adelantado —"no toco `src/app/onboarding/**`
ni `e2e/onboarding.spec.ts`"— funcionó.

### 9.2 Lo que no evitó: el acoplamiento por la interfaz

Cuatro pruebas del wizard fallaban tras el rediseño, y **la causa era mía**: el
flotante de "Instalar Koontar" aparecía durante el onboarding y en 375 px se
posa justo encima del botón principal. El aviso llevaba ahí desde antes; lo que
cambió fue que el onboarding pasó a tener un botón grande en esa misma zona.

Dos sesiones pueden respetar la frontera de archivos y colisionar igualmente en
la pantalla. El arreglo no es de pruebas sino de producto: los flotantes de PWA
ya no aparecen en `/onboarding`, `/login` ni `/registro`. Pedirle a alguien que
instale la app antes de que haya terminado de crear su cuenta es pedirle que se
comprometa con algo que todavía no ha visto.

### 9.3 Dos defectos del rediseño que la verificación cruzada encontró

El reporte de la otra sesión declaraba tipos, tests, lint y build en verde, y
lo estaban. Lo que no corrió fue la **suite E2E completa** ni `qa:todo`. Al
correrlas aparecieron dos cosas:

**Ningún componente nuevo respetaba `prefers-reduced-motion`.** El fondo con
orbes que laten, la tarjeta 3D que se inclina siguiendo el cursor y la explosión
de confeti son exactamente lo que esa preferencia existe para apagar: quien la
activa suele tener trastornos vestibulares y el movimiento continuo le produce
mareo real. El repositorio ya tenía el patrón en `celebracion-check.tsx`, así
que era una inconsistencia con su propio código.

Se arregla en dos sitios y no en diez componentes: `MotionConfig
reducedMotion="user"` en el layout raíz cubre todo lo de Framer Motion, y un
bloque `@media (prefers-reduced-motion: reduce)` en `globals.css` cubre lo de
CSS puro. La próxima animación nace respetándolo sin que nadie se acuerde.

> Detalle que parece menor y no lo es: el bloque CSS pone las duraciones en
> `0.01ms`, no en `none`. Una animación con duración cero sigue disparando
> `animationend`; con `none` no lo dispara, y cualquier componente que espere
> ese evento para desmontarse se queda colgado en pantalla para siempre. El
> remedio sería peor que la enfermedad.

**El motor de sonido creaba un `AudioContext` por cada sonido.** Los navegadores
limitan cuántos puede tener una página —Chrome unos seis— y a partir de ahí el
constructor lanza. Como cada función envolvía todo en un `catch` vacío, el
síntoma no era un error: era que el sonido dejaba de funcionar tras media docena
de clics, en silencio. En un wizard de siete pantallas con sonido en cada
selección, eso se alcanza antes de terminar. Ahora hay un contexto compartido y
perezoso.

Los dos comparten forma con los cuatro fallos de §0: **algo devuelve verde y no
hace nada**.

### 9.4 La contraprueba que faltaba en el arreglo de seguridad

Las guardas de membresía que la otra sesión añadió a
`completar_onboarding_inicial` y `sembrar_subcategorias_espacio` son correctas,
y su prueba —el usuario A no puede actuar sobre el espacio de B— también.

Pero esa aserción **también pasaría si alguien revocara las funciones** en vez
de guardarlas, y eso rompería el registro de todos los usuarios nuevos: el
wizard las llama con la sesión del propio usuario. Una prueba de seguridad que
solo comprueba que algo está prohibido no distingue "bien cerrado" de "cerrado a
todos".

Se añadió la contraprueba: *"pero SÍ en el suyo"*. Es el mismo par que ya tenían
las comprobaciones de Kakeibo, y por el mismo motivo.
