# Notas de Fase 3 — Modelo de Datos

Complemento a `documento-maestro-diseno.md` y al plan aprobado. Registra lo que el
documento maestro no especificaba explícitamente y que hubo que decidir para
convertir la investigación en un esquema ejecutable, más el contrato de las
funciones puras de cálculo que Fase 5 debe implementar sobre este esquema.

## Cómo leer las migraciones

17 archivos en `supabase/migrations/`, uno por clúster, en orden. Varias tablas
declaran una columna `uuid` **sin** llave foránea cuando la tabla referenciada
se crea en una migración posterior (evita reordenar el plan aprobado); cada una
está marcada con un comentario `-- FK añadida en 00XX` y se cierra ahí con
`alter table ... add constraint`. Verificado por inspección cruzada: las 8
referencias adelantadas (`espacios.moneda_base_id`, `cuentas.objetivo_vinculado_id`,
`presupuesto_lineas.objetivo_ahorro_id`, `movimientos.deuda_id`,
`movimientos.tarjeta_id`, `deudas.activo_vinculado_id`,
`patrimonio_snapshots.cierre_mensual_id`, `kpi_valores_snapshot.cierre_mensual_id`)
tienen su cierre correspondiente.

**Verificado por ejecución real** (2026-07-13) contra el proyecto Supabase de
producción `Koontar` (`mecrhqjggybmwmmvrjkl`, Ohio) — conexión directa a
Postgres vía `pg` (Node), sin Supabase CLI/Docker (no disponibles en este
entorno). Las 17 migraciones + seed corren limpias de punta a punta. Además del
esquema, se corrió un smoke test funcional (dos usuarios simulados vía
`request.jwt.claims`, dentro de una transacción revertida al final — cero
rastro en la base real) que ejercitó: alta automática de espacio al crear un
usuario, aislamiento RLS entre espacios (lectura e inserción cruzada
bloqueadas), el trigger de saldo de cuentas en ingreso y gasto, y
`v_libro_movimientos` con el orden cronológico correcto.

### Bugs encontrados y corregidos durante la verificación

Ninguno de estos era detectable por inspección estática — todos aparecieron al
correr las migraciones y el smoke test contra Postgres real:

1. **RLS con función de conjunto** (`0002_nucleo_espacios.sql`): Postgres
   rechaza `set-returning functions` dentro de una expresión de política RLS.
   `fn_espacios_usuario_actual()` estaba declarada `returns setof uuid`; se
   cambió a `returns uuid[]` (`array_agg` en vez de una fila por espacio). El
   patrón `espacio_id = any (fn_espacios_usuario_actual())`, usado en todas
   las policies del esquema, no tuvo que tocarse.
2. **Los 3 triggers de saldo nunca se ejecutaban** (`0006_movimientos.sql`,
   `0010_deudas.sql`, `0011_tarjetas_credito.sql`): usaban `if old is not null`
   / `if new is not null` para distinguir INSERT de UPDATE. En SQL, para un
   tipo fila, `IS NOT NULL` es verdadero solo si **todas** sus columnas son no
   nulas — no "el registro está asignado". Como `movimientos` tiene muchas
   columnas nullable (`categoria_id`, `tarjeta_id`, `deuda_id`, etc.), esa
   condición nunca se cumplía y las tres funciones quedaban efectivamente
   inertes: `cuentas.saldo_actual` y `deudas.saldo_actual` nunca se
   actualizaban, sin ningún error visible. Corregido reemplazando el chequeo
   por `TG_OP = 'INSERT' | 'UPDATE'`, el patrón estándar y seguro para
   triggers `AFTER INSERT OR UPDATE`.
3. **Orden inestable en `v_libro_movimientos`** (`0006_movimientos.sql`):
   `movimientos.fecha` usaba `default now()`, y `now()` se congela al inicio
   de la transacción — dos movimientos insertados en la misma transacción
   (ej. un batch de Edge Function, o este mismo smoke test) quedaban con
   `fecha` idéntica, y la ventana (`over (... order by fecha, movimiento_id)`)
   desempataba por `movimiento_id` (uuid aleatorio), no por orden real de
   inserción — el saldo corriente podía mostrarse en un orden cronológicamente
   incorrecto aunque el total final siempre cuadraba. Corregido cambiando el
   default a `clock_timestamp()` (hora real de reloj por fila, no de
   transacción).
4. **Cast de enum perdido en `UNION ALL`** (`0017_seed_data.sql`): las tres
   plantillas porcentuales insertaban `macro_categoria` como literal de texto
   plano dentro de un `select ... union all select ...`; Postgres resuelve el
   tipo del `UNION` como `text` antes de que llegue a la columna enum de
   destino (a diferencia de un `INSERT ... VALUES` simple, donde el literal
   permanece "unknown" y se infiere del contexto). Corregido con cast
   explícito `'necesidad'::macro_categoria` en cada rama.

Estos 4 arreglos ya están aplicados tanto en los archivos de migración locales
como en la base de datos de producción (`mecrhqjggybmwmmvrjkl`) — se
aplicaron ahí primero, en caliente, vía `CREATE OR REPLACE FUNCTION`/`ALTER
COLUMN`, y luego se replicaron a los archivos `.sql` para que una migración
futura desde cero (`supabase db reset` en otro entorno) produzca exactamente
el mismo esquema sin necesitar los mismos parches manuales.

## Decisiones de modelado no especificadas por el documento

1. **`efecto_contable` es una vista derivada** (`v_libro_movimientos`, con
   `security_invoker = true`), no una columna — una transferencia o un pago de
   deuda tocan dos cuentas de forma asimétrica; una columna literal no puede
   representar dos patas de una misma fila.
2. **`monto` siempre positivo, salvo en `ajuste`** (puede ser negativo).
3. **`pago_deuda` es un solo movimiento**, no dos filas: `monto = monto_interes
   + monto_capital` vía CHECK — mantiene "una transacción = un movimiento" para
   el usuario mientras separa qué porción cuenta como gasto.
4. **Bolsillo virtual = fila autorreferenciada en `cuentas`** (`cuenta_padre_id`),
   no tabla aparte.
5. **`objetivos_ahorro` es una tabla ancha** con columnas nullable por tipo +
   CHECK, en vez de 4 tablas — obedece la conclusión #3 del documento.
6. **San dominicano queda fuera de `objetivos_ahorro`** — su forma (N turnos,
   una cuota fija, un cobro grande) no encaja sin gimnasia de CHECKs.
7. **`sistema_amortizacion` es columna discriminadora** en una sola tabla
   `deudas` — "es un if, no un módulo", literal.
8. **Tablas de amortización versionadas**, nunca sobrescritas al regenerarse
   por un abono a capital (`deuda_amortizacion_versiones` + `_cuotas`, con
   índice único parcial `where vigente = true`).
9. **`tarjetas_credito` es extensión 1:1 de `deudas`** (`deuda_id` único), no
   fusión — evita ~8 columnas NULL en cada deuda que no es tarjeta.
10. **`fórmula_mínimo` de tarjeta = 3 columnas estructuradas**
    (`pct_capital`, `cargo_fijo`, `incluye_interes`), no una expresión libre.
11. **Catálogos de referencia compartida sin `espacio_id`** (monedas, bancos,
    categoria_plantilla, clase_activo_riesgo, kpi_catalogo, parametros_catalogo);
    `tasas_cambio` sí lleva `espacio_id` porque el documento la describe como
    captura manual por flujo del usuario, no como dato de mercado compartido.
12. **`patrimonio_snapshots.detalle` es `jsonb`**, no tabla hija normalizada —
    un snapshot es inmutable por definición.
13. **Score de salud (Fase 2) no se construye** — solo se deja
    `kpi_catalogo.peso_default` listo (7.5, no sobre-ingeniería).
14. **`fijo`/`variable` es un enum excluyente; `hormiga`/`extraordinario` son
    dos booleanos independientes** — el documento las agrupa como "marca" en
    5.1.3, pero su propia prosa las trata con semántica distinta (clasificación
    vs. etiqueta no excluyente aplicable a cualquier gasto).
15. **`reglas_alerta` usa `jsonb` genérico** (`condicion`/`accion`/`parametros`)
    — normalizar el esquema de condiciones ahora sería diseño especulativo de
    un evaluador (Edge Function + Cron) que no existe todavía.
16. **`bitacora_cambios` es una tabla polimórfica única** vía trigger genérico
    (`fn_bitacora_registrar`), conectada por ahora a `movimientos`, `cuentas`,
    `deudas`, `objetivos_ahorro`, `presupuestos`, `presupuesto_lineas` y
    `tarjetas_credito` — las tablas donde una edición importa más. Sumar otra
    tabla es mecánico: una línea `create trigger ... execute function
    fn_bitacora_registrar()`, siempre que la tabla tenga `espacio_id`, `id`,
    `estado` y `motivo_estado`.
17. **`movimientos.tarjeta_id`**: para `tipo='gasto'`, CHECK exige exactamente
    una de (`cuenta_origen_id`, `tarjeta_id`) — la pieza estructural que
    implementa en columnas la advertencia de doble conteo de 5.5.5 (un gasto
    con tarjeta sube el pasivo, no baja una cuenta; el pago de tarjeta es un
    `pago_deuda`/transferencia aparte).
18. **Convención dual de precisión numérica**: tasas (TEA, tasa periódica)
    en fracción `NUMERIC(9,6)` (`0.240000`); porcentajes editables por el
    usuario (asignaciones, plantillas, ajustes) en escala 0–100
    `NUMERIC(5,2)`. Documentado aquí explícitamente para que el código de
    Fase 5 no confunda una unidad con la otra al leer/escribir estas columnas.
19. **`estado` queda reservado en todo el esquema para el soft-delete
    universal** (`estado_registro`: activo/anulado/archivado). Donde una tabla
    necesita además un estado de *workflow* distinto (presupuesto
    abierto/cerrado, periodo de cierre abierto/cerrado), se usa una columna
    con otro nombre (`presupuestos.cerrado`, `periodos_cierre.estado_cierre`)
    para no chocar semánticamente con el soft-delete.
20. **Vistas con `security_invoker = true` explícito** en las 6 vistas del
    esquema (`v_libro_movimientos`, `v_presupuesto_lineas_ejecucion`,
    `v_presupuesto_resumen`, `v_objetivos_ahorro_progreso`,
    `v_tarjetas_utilizacion`, `v_inversion_posiciones`). Sin esto, una vista
    creada por el rol de migración se evalúa con los privilegios de su dueño
    y puede saltarse silenciosamente el RLS de las tablas que consulta — es
    el error de RLS-sobre-vistas más común en Supabase y no está mencionado
    en el documento maestro porque es un detalle de implementación de Postgres,
    no de diseño de negocio.
21. **Patrimonio "actual" en vivo no se modela como vista en esta fase** — solo
    los snapshots (5.10.2). Calcularlo requiere resolver conversión
    multimoneda por par de monedas al momento de la consulta, que es lógica de
    aplicación (Fase 5), no agregación SQL pura.
22. **Categorías semilla son un set plano**, sin árbol de subcategorías — punto
    de partida editable, no la taxonomía completa.
23. **70/20/10 y 80/20 se aproximan a los 3 macro-buckets del modelo**
    (necesidad/deseo/ahorro_deuda): "70% gastos totales" → necesidad=70/deseo=0;
    "20% ahorro + 10% deuda" → ahorro_deuda=30 combinado, porque el esquema
    (fiel a 5.2.7) no separa ahorro de deuda como macro-categorías distintas.

## Contrato de funciones puras de cálculo (para Fase 5, con fixtures de Vitest)

No implementadas en Fase 3 — son lógica de aplicación, no esquema. Todas deben
recibir/retornar valores compatibles con Dinero.js/decimal (nunca `number`
nativo de JS), y sus fixtures son los ejemplos numéricos exactos del documento.

| Función | Entradas | Salida | Fixture del documento |
|---|---|---|---|
| `calcularTEA` | `tna, capitalizacionesPorAno` | `tea` | TNA 24%, n=12 → TEA 26.82% (5.4.2) |
| `calcularCuotaFrancesa` | `principal, tasaPeriodica, n` | `cuota` | `Cuota = P×[i(1+i)^n]÷[(1+i)^n−1]` (5.4.3) |
| `generarTablaAmortizacionFrances/Aleman/Americano` | `principal, tasaPeriodica, n, fechaInicio` | `filas[]` | 5.4.3 |
| `aplicarAbonoCapital` | `tablaActual, monto, efecto, periodoAplicacion` | `nuevaTabla` | 5.4.3 |
| `simularEstrategiaPago` | `deudas[], extraMensual, estrategia, orden?` | `{fechaLibreDeudas, interesTotal, timeline}` | 5.4.4 |
| `calcularInteresSimple` | `P, i, t` | `interes` | `I = P×i×t` (5.4.2) |
| `calcularCuotaMeta` / `calcularPeriodosMeta` | `M, S, n` / `M, S, A` | `A` / `n` | `A=(M−S)÷n` (5.6.3) |
| `calcularObjetivoFondoEmergencia` | `baseMensual, mesesCobertura` | `objetivo` | `Objetivo = Base × Meses` (5.7.1) |
| `calcularUtilizacionTarjeta` + `clasificarSemaforo` | `saldo, limite` / `valor, umbrales` | `utilizacion` / `color` | verde<30%, amarillo 30-50%, rojo>50% (5.5.4) |
| `calcularPagoMinimoTarjeta` | `saldo, interesPeriodo, {pctCapital, cargoFijo, incluyeInteres}` | `minimo` | 5.5.2 |
| `generarBorradorIncremental` | `gastosHistoricos[], N, ajustePct` | `presupuestoPorCategoria` | `Promedio(N meses) × (1+ajuste%)` (5.2.2) |
| `calcularVarianzaPresupuesto` | `real, presupuestado` | `{varianza, varianzaPct}` | 5.2.8 |
| `calcularKpi_<codigo>` (×14) | inputs agregados por KPI | `valor` | 5.11 |
| `calcularCostoPromedioPonderado/ValorMercado/GPNoRealizada/GPRealizada` | `operaciones[], precioActual` | según función | 5.9.3 |
| `convertirMoneda` | `monto, tasa` | `montoConvertido` | 5.8.2 |
| `generarProgresionReto` | `tipo, montoBase, incremento, orden, numeroPeriodos` | `pasos[]` | 5.3 |

## Fuera de alcance de esta fase (confirmado, no olvidado)

Pantallas/componentes (Fase 4), wiring de Next.js/Supabase client y prototipo
funcional (Fase 5), implementación de las funciones puras de arriba y sus tests
Vitest, evaluador de `reglas_alerta`, analítica de inversiones (ROI/CAGR),
exportación PDF/CSV, score de salud compuesto. Todo documentado como contrato o
tabla lista para recibirlos, no como trabajo pendiente sin dueño.
