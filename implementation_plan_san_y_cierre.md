# Plan de Implementación — SAN Dominicano y Cierre Mensual
## Cierre del MVP completo según documento-maestro-diseno.md

**Estado:** Plan ejecutable. Decisiones tomadas. Sin opciones pendientes.
**Referencia:** §5.3 (SAN Dominicano), §5.19 (Históricos, auditoría y cierres), §5.11 (KPIs y Score).
**Prerequisito:** Leer las secciones referenciadas del documento maestro antes de escribir código.

---

## Contexto — por qué estos dos módulos cierran el MVP

**SAN Dominicano:** es el único método de ahorro del §5.3 sin interfaz. La migración `0009_san_dominicano.sql` ya existe. El problema que resuelve es concreto y frecuente en RD: el SAN genera movimientos de dinero que el sistema no puede clasificar correctamente si no existe el registro, produciendo el "descuadre clásico" que §5.3 identifica explícitamente. Sin este módulo, un usuario que participa en un SAN tiene su sistema en desorden desde el día uno.

**Cierre mensual:** es la pieza que hace inmutables los gráficos históricos (§5.19). Sin él, `/patrimonio` y `/flujo` muestran correctamente el estado del presente pero el banner "El historial aparecerá al completar el primer cierre mensual" nunca desaparece. También es el proceso que guarda el Score de Salud mensual en histórico (§5.11) y que genera la bitácora de auditoría. Es la pieza que convierte el sistema de "registro de datos" a "sistema de seguimiento financiero en el tiempo".

---

## MÓDULO 1 — SAN Dominicano

### 1.1 Qué es un SAN (resumen operativo para el agente)

Un SAN (ROSCA en inglés) funciona así:
- N participantes aportan una cuota fija cada período (semanal o quincenal es lo más común en RD).
- Cada período, uno de los participantes recibe el pozo completo (cuota × N personas).
- El orden de recepción se define al inicio (sorteo, acuerdo, u orden fijo).
- Al terminar todos los turnos, el SAN termina y cada persona recibió exactamente lo que aportó en total — no hay rendimiento financiero, solo disciplina de ahorro grupal.

**Desde el punto de vista contable del usuario en Koontar:**
- Cada cuota que paga → es una **transferencia interna** de su cuenta hacia el "activo SAN" (dinero que salió pero que le pertenece por cobrar).
- Cuando le toca el pozo → entra un **ingreso** de tipo "Cobro de SAN" a su cuenta.
- Si el usuario recibe el pozo antes de terminar de pagar todas las cuotas → el saldo neto del SAN puede ser positivo (recibió más de lo que pagó hasta ahora) o negativo (recibió todo pero aún debe cuotas — compromiso futuro).

**El sistema nunca registra las cuotas de los otros participantes** — solo las del usuario. El SAN es un compromiso del usuario, no un libro contable del grupo.

### 1.2 Modelo de datos — tabla `san_dominicano`

Verificar que `0009_san_dominicano.sql` contiene estos campos. Si faltan, agregarlos en una migración complementaria:

```sql
CREATE TABLE IF NOT EXISTS san_dominicano (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id            UUID NOT NULL REFERENCES espacios(id),
  -- Identidad
  nombre                TEXT NOT NULL,                    -- "SAN del trabajo", "SAN de las primas"
  -- Configuración del grupo
  num_participantes     INTEGER NOT NULL,                 -- N personas
  cuota_monto           NUMERIC(14,2) NOT NULL,           -- Monto por período (Dinero.js en escritura)
  cuota_moneda          CHAR(3) NOT NULL DEFAULT 'DOP',
  frecuencia            TEXT NOT NULL,                    -- 'weekly' | 'biweekly' | 'monthly'
  -- Turno del usuario
  turno_numero          INTEGER NOT NULL,                 -- En qué posición le toca recibir el pozo
  monto_pozo            NUMERIC(14,2) NOT NULL,           -- cuota_monto × num_participantes (calculado, guardado)
  -- Fechas
  fecha_inicio          DATE NOT NULL,
  fecha_turno_cobro     DATE,                             -- Calculada al crear, editable
  fecha_fin_estimada    DATE,                             -- Calculada al crear
  -- Estado
  status                TEXT NOT NULL DEFAULT 'activo',   -- 'activo' | 'completado' | 'cancelado'
  pozo_cobrado          BOOLEAN NOT NULL DEFAULT FALSE,   -- TRUE cuando el usuario recibió su pozo
  pozo_cobrado_fecha    DATE,
  cuotas_pagadas        INTEGER NOT NULL DEFAULT 0,       -- Conteo actualizado al registrar cada cuota
  cuotas_totales        INTEGER NOT NULL,                 -- num_participantes (cuántos períodos dura el SAN)
  -- Cuenta vinculada (de dónde salen las cuotas)
  cuenta_origen_id      UUID REFERENCES cuentas(id),
  -- Soft delete y auditoría
  notas                 TEXT,
  created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at            TIMESTAMP WITH TIME ZONE
);

-- RLS estándar del proyecto
ALTER TABLE san_dominicano ENABLE ROW LEVEL SECURITY;
CREATE POLICY "san_espacio_isolation" ON san_dominicano
  FOR ALL USING (
    espacio_id IN (
      SELECT espacio_id FROM espacio_miembros WHERE user_id = auth.uid()
    )
  );
```

**Nota de cálculo:** `cuotas_totales = num_participantes` porque el SAN dura exactamente tantos períodos como personas hay en el grupo. `fecha_turno_cobro` = `fecha_inicio + (turno_numero - 1) × período`.

### 1.3 Relación con movimientos

Cuando el usuario registra una cuota de SAN o cobra el pozo, esos eventos se registran en la tabla `movimientos` existente. El SAN no tiene su propia tabla de movimientos — usa la universal:

| Evento | tipo en `movimientos` | Efecto contable |
|---|---|---|
| Pago de cuota | `transferencia_interna` | Sale de `cuenta_origen_id`. El "destino" es conceptual — el activo SAN. |
| Cobro del pozo | `ingreso` | Entra a la cuenta del usuario. Categoría: "Cobro de SAN". |

**Importante:** el pago de cuota es `transferencia_interna`, no `gasto`. Esto evita el error clásico de inflar los gastos con dinero que en realidad el usuario tiene por cobrar. Ver §5.1.2 del documento maestro.

La tabla `movimientos` debe tener una FK opcional `san_id` para vincular cada pago/cobro a su SAN. Verificar si existe; si no, agregar en la migración complementaria:

```sql
ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS san_id UUID REFERENCES san_dominicano(id);
```

### 1.4 Lógica de negocio — `src/lib/san.ts`

```typescript
// Funciones puras — sin efectos secundarios — testeables con Vitest

/**
 * Calcula la fecha en que le toca el pozo al usuario.
 * turnoNumero: 1-indexed (1 = primer turno = primera semana/quincena/mes)
 */
export function calcularFechaTurno(
  fechaInicio: Date,
  turnoNumero: number,
  frecuencia: 'weekly' | 'biweekly' | 'monthly'
): Date

/**
 * Calcula la fecha estimada de finalización del SAN.
 * Igual a calcularFechaTurno con turnoNumero = numParticipantes.
 */
export function calcularFechaFin(
  fechaInicio: Date,
  numParticipantes: number,
  frecuencia: 'weekly' | 'biweekly' | 'monthly'
): Date

/**
 * Calcula el monto del pozo.
 * Regla: cuotaMonto × numParticipantes (Dinero.js — sin float)
 */
export function calcularMonzoPozo(
  cuotaMonto: Dinero<number>,
  numParticipantes: number
): Dinero<number>

/**
 * Retorna el estado neto del SAN desde la perspectiva del usuario.
 * Positivo: el usuario ya cobró el pozo y aún no ha terminado de pagar cuotas.
 * Negativo: el usuario ha pagado más de lo que ha cobrado (no cobró aún).
 * Cero: SAN completado o en equilibrio exacto.
 */
export function calcularSaldoNeto(
  cuotasPagadas: number,
  cuotaMonto: Dinero<number>,
  pozoCobrado: boolean,
  montoPozo: Dinero<number>
): Dinero<number>
```

**Tests obligatorios en `san.test.ts`:**

```typescript
// Ejemplo numérico para fixtures (usar estos números exactos):
// SAN: 10 personas, cuota RD$2,000 quincenal, turno 3, inicio 01/01/2027
// → Fecha turno: 01/01/2027 + 2 quincenas = 01/02/2027
// → Fecha fin: 01/01/2027 + 9 quincenas = aprox. 01/06/2027
// → Monto pozo: RD$2,000 × 10 = RD$20,000
// → Saldo neto antes de cobrar (pagó 2 cuotas): −RD$4,000 (tiene RD$4,000 por cobrar)
// → Saldo neto después de cobrar el pozo (pagó 2 cuotas, cobró RD$20,000): +RD$16,000 (debe RD$16,000 en cuotas restantes)
```

### 1.5 Server Actions — `src/lib/queries/san.ts`

```typescript
// Acciones necesarias:

crearSanAction(data: CrearSanInput): Promise<{id: string}>
// Crea el registro en san_dominicano con todas las fechas calculadas.
// Llama a calcularFechaTurno, calcularFechaFin, calcularMontoPozo.
// Nunca recibe montos como float — llegan como string, pasan por Dinero.js.

registrarCuotaSanAction(sanId: string, cuentaOrigenId: string, fecha: Date)
// Crea un movimiento tipo transferencia_interna vinculado al SAN.
// Incrementa cuotas_pagadas en san_dominicano.
// Revalida /metas, /san (cuando exista la ruta).

registrarCobrosPozo(sanId: string, cuentaDestinoId: string, fecha: Date)
// Crea un movimiento tipo ingreso (categoría: "Cobro de SAN") vinculado al SAN.
// Marca pozo_cobrado = true, guarda pozo_cobrado_fecha.
// Revalida correspondiente.

getSanesByEspacio(): Promise<SanConResumen[]>
// Lista todos los SANes activos del espacio con:
// - cuotas_pagadas / cuotas_totales
// - saldo neto (calcularSaldoNeto)
// - fecha_turno_cobro
// - días hasta el turno (o "Ya cobrado")
// - próxima cuota a pagar (fecha calculada)

archivarSanAction(sanId: string)
// Marca status = 'completado'. Soft delete si el usuario lo pide.
```

### 1.6 Interfaz — `/san` (ruta nueva)

**Ruta:** `src/app/(app)/san/page.tsx`

**Layout de la página (mobile-first):**

```
┌─────────────────────────────────────────────┐
│  Mis SANes                    [+ Nuevo SAN] │
├─────────────────────────────────────────────┤
│                                             │
│  ┌─────────────────────────────────────┐   │
│  │ SAN del trabajo                     │   │
│  │ 10 personas · RD$2,000 quincenal    │   │
│  │                                     │   │
│  │ Progreso: ████████░░  8/10 cuotas   │   │
│  │ Tu turno: 3 · Ya cobrado ✓          │   │
│  │ Próxima cuota: 15 de agosto         │   │
│  │                                     │   │
│  │ [Registrar cuota]  [Ver historial]  │   │
│  └─────────────────────────────────────┘   │
│                                             │
│  [Estado vacío si no hay SANes activos]     │
│  "Todavía no tienes SANes registrados.      │
│   Un SAN te ayuda a rastrear tus cuotas    │
│   y saber exactamente cuándo te toca."     │
└─────────────────────────────────────────────┘
```

**Modal de creación (campos en orden):**

1. Nombre del SAN (texto libre, ej. "SAN del trabajo")
2. ¿Cuántas personas participan? (número entero ≥ 2)
3. ¿Cuánto aporta cada persona por período? (monto — Dinero.js)
4. ¿Con qué frecuencia? (Semanal / Quincenal / Mensual)
5. ¿En qué posición te toca recibir el pozo? (selector 1 a N — se genera dinámicamente según el campo anterior)
6. ¿Cuándo empieza el SAN? (date picker)
7. ¿De qué cuenta salen tus cuotas? (selector de cuentas del espacio)

**Resumen de transparencia antes de confirmar:**
```
Con estos datos:
✓ Tu cuota: RD$2,000 cada quincena
✓ El pozo que recibirás: RD$20,000
✓ Te toca el: 1 de febrero de 2027 (turno 3)
✓ El SAN termina: aprox. 1 de junio de 2027
✓ Total que aportarás: RD$20,000

[Crear SAN]  [Cancelar]
```

### 1.7 Integración en el Dashboard

Cuando el usuario tiene un SAN activo, el Dashboard muestra una tarjeta compacta:

```
┌─────────────────────────────────────────────┐
│  🔄  SAN del trabajo                        │
│  Próxima cuota: RD$2,000 · 15 de agosto    │
│  Tu turno: 1 de febrero (en 28 días)       │
│  [Registrar cuota]                          │
└─────────────────────────────────────────────┘
```

Si no hay SAN activo, la tarjeta no aparece — no hay empty state en el Dashboard para esto.

### 1.8 Archivos a crear/modificar

```
[NEW] src/app/(app)/san/page.tsx
[NEW] src/app/(app)/san/crear/page.tsx  (o modal desde la lista)
[NEW] src/components/san/san-card.tsx
[NEW] src/components/san/san-form.tsx
[NEW] src/components/dashboard/san-widget.tsx
[NEW] src/lib/san.ts                    (lógica pura + tests)
[NEW] src/lib/san.test.ts
[NEW] src/lib/queries/san.ts            (Server Actions)
[MODIFY] src/app/(app)/dashboard/page.tsx  (agregar san-widget.tsx si hay SANes activos)
[MODIFY] supabase/migrations/            (nueva migración si 0009 está incompleta)
[MODIFY] movimientos tabla              (agregar san_id si no existe)
```

---

## MÓDULO 2 — Cierre Mensual

### 2.1 Qué hace el cierre mensual (§5.19 completo)

El cierre mensual es un proceso **sugerido, no forzoso**. El sistema invita al usuario a cerrar el mes; si no lo hace, el sistema sigue funcionando. Pero hasta que no se ejecute el primer cierre, los gráficos históricos no se desbloquean.

El proceso hace exactamente cuatro cosas, en este orden:

1. **Verificar conciliación de cuentas** — ¿el saldo de cada cuenta en el sistema coincide con el saldo real del banco? Si no coincide, el sistema muestra las diferencias y el usuario decide si registrar un ajuste (movimiento tipo `ajuste`) o dejar la discrepancia anotada.

2. **Snapshot de patrimonio, KPIs y saldos** — guarda en `auditoria_cierres` los valores del mes que se cierra: patrimonio neto, score de salud, saldo por cuenta, ingresos totales, gastos totales, flujo neto. Estos valores son **inmutables** después del cierre — son los que alimentan los gráficos históricos.

3. **Marcar el período como cerrado** — el mes queda bloqueado. Editar un movimiento de un período cerrado requiere reabrirlo explícitamente. Reabrir queda registrado en la bitácora.

4. **Checklist Kakeibo (condicional)** — si el usuario tiene activo el método Kakeibo (§5.3), el cierre muestra las 4 preguntas de reflexión antes de confirmar. Si no, este paso no existe.

### 2.2 Modelo de datos — tabla `auditoria_cierres`

Verificar que `0015_auditoria_cierres.sql` contiene esta estructura. Si faltan campos, agregar en migración complementaria:

```sql
CREATE TABLE IF NOT EXISTS auditoria_cierres (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id            UUID NOT NULL REFERENCES espacios(id),
  -- Período cerrado
  anio                  INTEGER NOT NULL,
  mes                   INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
  -- Snapshots financieros (inmutables después del cierre)
  patrimonio_neto       NUMERIC(14,2) NOT NULL,     -- Activos − Pasivos al cierre
  activos_total         NUMERIC(14,2) NOT NULL,
  pasivos_total         NUMERIC(14,2) NOT NULL,
  ingresos_mes          NUMERIC(14,2) NOT NULL,     -- Σ ingresos del mes
  gastos_mes            NUMERIC(14,2) NOT NULL,     -- Σ gastos del mes
  flujo_neto_mes        NUMERIC(14,2) NOT NULL,     -- ingresos − gastos
  score_salud           NUMERIC(5,2),               -- 0-100 del §5.11
  -- Snapshot de saldos por cuenta (JSON para no crear tabla hija)
  saldos_cuentas        JSONB NOT NULL DEFAULT '{}',
  -- [{cuenta_id, nombre, saldo, moneda}]
  -- KPIs snapshot
  kpis_snapshot         JSONB NOT NULL DEFAULT '{}',
  -- {tasa_ahorro, fondo_emergencia_meses, dti, utilizacion_tc, ejecucion_presupuesto}
  -- Estado del período
  cerrado_en            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  reabierto_en          TIMESTAMP WITH TIME ZONE,
  reabierto_motivo      TEXT,
  reaberturas_count     INTEGER NOT NULL DEFAULT 0,
  -- Conciliación
  cuentas_conciliadas   INTEGER NOT NULL DEFAULT 0,
  cuentas_con_diff      INTEGER NOT NULL DEFAULT 0,
  ajustes_registrados   INTEGER NOT NULL DEFAULT 0,
  -- Metadata
  created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (espacio_id, anio, mes)   -- Solo un cierre por mes por espacio
);

-- RLS estándar
ALTER TABLE auditoria_cierres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cierres_espacio_isolation" ON auditoria_cierres
  FOR ALL USING (
    espacio_id IN (
      SELECT espacio_id FROM espacio_miembros WHERE user_id = auth.uid()
    )
  );
```

### 2.3 Flujo de UI — proceso de cierre en 4 pasos

El cierre se ejecuta desde una ruta nueva `/cierre` o desde un modal accesible desde el Dashboard y desde `/configuracion`. **No es una pantalla en la navegación principal** — es un flujo que el usuario inicia deliberadamente.

**Paso 1 — Selección del período a cerrar:**
```
¿Qué mes quieres cerrar?

[Selector de mes/año — por defecto: mes anterior]

Solo puedes cerrar meses que ya terminaron.
Los cierres son permanentes pero reversibles si es necesario.

[Continuar]
```

**Paso 2 — Conciliación de cuentas:**
```
Revisión de saldos — junio 2027

Para cada cuenta con movimientos en el mes:

┌─────────────────────────────────────────────────┐
│  Banco Popular — Cuenta Principal               │
│  Saldo en el sistema:     RD$ 45,320.00         │
│  ¿Cuál es el saldo real?  [___________]         │
│                                                 │
│  ○ Coincide con el sistema (RD$45,320.00)       │
│  ○ Es diferente → registrar ajuste automático   │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│  Efectivo en mano                               │
│  Saldo en el sistema:     RD$ 3,500.00          │
│  ¿Cuál es el saldo real?  [___________]         │
│  ...                                            │
└─────────────────────────────────────────────────┘

Si marcas diferencia, registraremos un movimiento de 
tipo "Ajuste" con la diferencia. Podrás agregar una nota.

[Continuar sin conciliar]  [Confirmar conciliación]
```

**Paso 3 — Resumen del mes (snapshot preview):**
```
Resumen de junio 2027

Este es el estado que quedará guardado como histórico:

  Ingresos del mes:       RD$ 85,000.00
  Gastos del mes:         RD$ 62,300.00
  Flujo neto:             RD$ 22,700.00  ↑

  Patrimonio neto:        RD$ 412,500.00  (↑ RD$18,400 vs mayo)
  Score de salud:         74 / 100  🟢

[Editar movimientos antes de cerrar]  [Continuar]
```

**Paso 4 — Confirmación:**
```
¿Confirmas el cierre de junio 2027?

Al cerrar este mes:
✓ Los datos quedarán guardados como histórico permanente.
✓ El gráfico de evolución patrimonial se actualizará.
✓ Para editar movimientos de junio necesitarás reabrir el período.

[Cerrar el mes]  [Cancelar]
```

**Celebración al completar el primer cierre:**
```
✓ Primer cierre mensual completado.

Tu historial financiero ha comenzado.
Los gráficos de evolución ya están disponibles.

[Ver mi patrimonio histórico]
```

### 2.4 Server Actions — `src/lib/queries/cierre.ts`

```typescript
/**
 * Verifica si un período ya está cerrado.
 */
getEstadoCierre(anio: number, mes: number): Promise<'abierto' | 'cerrado'>

/**
 * Obtiene los datos del mes para preview del snapshot.
 * Calcula: ingresos, gastos, flujo, patrimonio neto, saldos por cuenta, KPIs.
 * Toda aritmética vía Dinero.js.
 */
getResumenParaCierre(anio: number, mes: number): Promise<ResumenCierre>

/**
 * Ejecuta el cierre completo en una transacción atómica (RPC de Supabase):
 * 1. Registra ajustes de conciliación si los hay (en movimientos).
 * 2. Guarda el snapshot en auditoria_cierres.
 * 3. Marca el período como cerrado.
 * Retorna el id del cierre creado.
 */
ejecutarCierreAction(
  anio: number,
  mes: number,
  ajustesConciliacion: AjusteConciliacion[],
  snapshotData: ResumenCierre
): Promise<{cierreId: string}>

/**
 * Reabre un período cerrado. Requiere motivo.
 * Incrementa reaberturas_count y guarda reabierto_en y reabierto_motivo.
 */
reabrirPeriodoAction(cierreId: string, motivo: string): Promise<void>

/**
 * Lista todos los cierres del espacio para el selector histórico.
 */
getCierresHistoricos(): Promise<CierreResumen[]>
```

**Importante:** `ejecutarCierreAction` debe implementarse como una función RPC de Supabase (como se hizo con `completar_onboarding_inicial`) para garantizar atomicidad. Si falla cualquier paso, no se guarda nada parcial.

### 2.5 Integración — desbloqueo de gráficos históricos en `/patrimonio` y `/flujo`

Cuando `getCierresHistoricos()` retorna al menos un cierre, las páginas `/patrimonio` y `/flujo` deben:

1. Ocultar el banner "El historial aparecerá al completar el primer cierre mensual."
2. Usar los datos de `auditoria_cierres` para construir la serie histórica del gráfico.
3. El punto del mes actual (no cerrado) se calcula en tiempo real desde los datos de las tablas.

```typescript
// Lógica para construir la serie del gráfico de patrimonio:
// 1. Leer todos los cierres de auditoria_cierres → puntos históricos inmutables
// 2. Calcular patrimonio neto actual en tiempo real (getPatrimonioReal())
// 3. Combinar: [...puntosCierres, puntoActual]
// 4. Si cierres = [] → solo mostrar el punto actual con el banner
```

### 2.6 Acceso al cierre desde el Dashboard

Cuando el mes anterior no está cerrado, el Dashboard muestra una tarjeta de recordatorio no bloqueante:

```
┌─────────────────────────────────────────────┐
│  📅  Junio todavía no está cerrado          │
│  Cierra el mes para guardar tu historial    │
│  financiero y desbloquear los gráficos.     │
│  [Cerrar junio]          [Recordarme luego] │
└─────────────────────────────────────────────┘
```

Esta tarjeta aparece a partir del día 5 del mes siguiente (parámetro editable). Antes del día 5, no aparece — el usuario puede tener movimientos pendientes de registrar.

### 2.7 Archivos a crear/modificar

```
[NEW] src/app/(app)/cierre/page.tsx             (hub de cierre — lista períodos y estado)
[NEW] src/app/(app)/cierre/[periodo]/page.tsx   (flujo de 4 pasos para un mes específico)
[NEW] src/components/cierre/paso-conciliacion.tsx
[NEW] src/components/cierre/paso-resumen.tsx
[NEW] src/components/cierre/paso-confirmacion.tsx
[NEW] src/components/cierre/celebracion-primer-cierre.tsx
[NEW] src/components/dashboard/cierre-recordatorio.tsx
[NEW] src/lib/queries/cierre.ts
[NEW] src/lib/cierre.ts                          (lógica pura de cálculo de snapshots)
[NEW] src/lib/cierre.test.ts                     (tests de cálculo de snapshot)
[MODIFY] src/app/(app)/patrimonio/page.tsx       (leer auditoria_cierres para gráfico histórico)
[MODIFY] src/app/(app)/flujo/page.tsx            (mismo cambio)
[MODIFY] src/app/(app)/dashboard/page.tsx        (agregar cierre-recordatorio.tsx)
[MODIFY] supabase/migrations/                    (migración complementaria si 0015 está incompleta)
```

---

## Tests adicionales requeridos

### `san.test.ts`
```
□ calcularFechaTurno — turno 1 (= fecha inicio), turno N (= fecha fin)
□ calcularFechaTurno — frecuencia semanal, quincenal y mensual
□ calcularMontoPozo — 10 personas × RD$2,000 = RD$20,000 (sin float)
□ calcularSaldoNeto — antes de cobrar (negativo), después de cobrar (positivo), al completar (cero)
□ calcularFechaFin — verificar contra el ejemplo numérico de §1.4
```

### `cierre.test.ts`
```
□ Cálculo de flujo neto mensual: ingresos − gastos (Dinero.js)
□ Cálculo de patrimonio neto para snapshot: Σcuentas − Σdeudas
□ Cálculo de score de salud al cierre (usar fixture de kpi.test.ts existente)
□ Construcción de serie histórica: [cierres pasados] + [punto actual]
□ Caso borde: mes sin movimientos (flujo neto = 0, no error)
□ Caso borde: mes con solo ingresos (gastos = 0)
```

---

## Orden de ejecución recomendado

Ejecutar en este orden porque el cierre mensual depende de tener datos reales en el sistema, y el SAN genera datos que el cierre debe poder incluir:

```
1. SAN: migración complementaria (si 0009 necesita campos)
2. SAN: san.ts (lógica pura) + san.test.ts
3. SAN: Server Actions (queries/san.ts)
4. SAN: UI completa (/san, componentes, dashboard widget)
5. SAN: Vitest — confirmar que pasan todos los tests nuevos

6. Cierre: migración complementaria (si 0015 necesita campos)
7. Cierre: cierre.ts (lógica pura) + cierre.test.ts
8. Cierre: Server Actions (queries/cierre.ts) — incluye RPC de Supabase
9. Cierre: UI completa (flujo de 4 pasos, recordatorio en dashboard)
10. Cierre: conectar /patrimonio y /flujo a auditoria_cierres
11. Vitest completo: todos los tests deben pasar
12. Build: npm run build — 23+ rutas sin errores
```

---

## Criterio de completitud del MVP

Al terminar estos dos módulos, el MVP está completo cuando:

1. Un usuario puede registrar un SAN, pagar cuotas y registrar el cobro del pozo — todo sin descuadres contables.
2. Un usuario puede cerrar un mes, ver el snapshot guardado, y ver los gráficos históricos de `/patrimonio` y `/flujo` con datos reales.
3. El banner "El historial aparecerá al completar el primer cierre mensual" desaparece después del primer cierre.
4. Todos los tests pasan (número mínimo esperado: 27 actuales + ~10 nuevos de SAN + ~6 de cierre = 43+).
5. Build limpio: todas las rutas compilan.

*Fin del plan.*
