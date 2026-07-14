# Design: Fase 5 — Integración Backend (cliente ↔ Supabase real)

> Documento vivo. Es el contrato de la Fase 5. Si la implementación se desvía de
> aquí, se actualiza este archivo primero.
>
> **Decisiones tomadas (sesión 14 jul 2026):** Supabase **local (Docker)** para
> construir · **rebanada vertical** (auth → registrar → leer) · **Drizzle diferido**.

---

## 1. Problema y Contexto

### Qué estamos construyendo
La Fase 4 dejó 11 pantallas mobile-first completas, pero alimentadas por
`src/lib/demo-data.ts` (mocks con la forma del esquema). La Fase 5 reemplaza esa
fuente por la base **Supabase real ya migrada** (17 migraciones, RLS por
`espacio_id`), agrega **autenticación real**, y cablea el **camino de escritura**
(formulario registrar-movimiento) de punta a punta. El dinero cruza el borde de
escritura vía **Dinero.js**, nunca por `float`.

### Por qué ahora
Las pantallas ya están calibradas y el esquema ya está probado con smoke tests
reales (ver notas en `0006_movimientos.sql`). El único eslabón faltante para un
prototipo usable es conectar ambos. No hay valor en seguir puliendo UI sobre
datos falsos.

### Para quién
- **Usuario final** (Melvin y futuros): primer prototipo con datos propios y
  persistentes.
- **El propio proyecto**: valida que el esquema, la RLS y los triggers se
  comportan como se diseñó bajo un cliente real, no solo bajo `psql`.

### Scope

**Incluye (esta fase):**
- Configuración de entorno local (`npx supabase start`) y llaves en `.env.local`.
- Instalar **Dinero.js v2** + helpers de borde de dinero (`src/lib/money.ts`).
- **Autenticación**: rutas `/login` y `/registro`, `middleware.ts` (refresco de
  sesión + protección de `(app)`), acción de cerrar sesión.
- **Camino de escritura**: registrar-movimiento como **Server Action** validada
  con Zod, respetando los CHECK del esquema y el borde Dinero.js.
- **Rebanada vertical de lectura**: Dashboard + Transacciones leyendo datos
  reales del espacio autenticado (reemplazo de mocks solo en estas dos).

**Explícitamente NO incluye (queda para después):**
- Migrar las 9 pantallas restantes a datos reales (se hará tras validar la
  rebanada vertical, misma receta).
- **Drizzle ORM** (diferido: supabase-js + vistas/RPC cubren el MVP).
- **Edge Functions** de Deno (cron, FX externo, notificaciones → Fase 2+).
- Motor de KPIs / score de salud calculado (hoy el score vendrá de snapshot o
  se deja placeholder hasta su propia tarea).
- Realtime, PWA/offline, tests (los tests de fórmulas Vitest son su propio track).

---

## 2. Exploración de Alternativas

### 2.A — Entorno de desarrollo

**Opción A: Supabase local (Docker) — ELEGIDA**
`npx supabase db reset` reconstruye Postgres local con las 17 migraciones + seed.
Iteración segura, sin tocar producción; llaves generadas por el CLI.
- ✅ Reset libre, aislamiento de prod, reproducible.
- ❌ **Requiere Docker Desktop (hoy NO instalado — ver Riesgo R1).**

**Opción B: Remoto Koontar directo**
- ✅ Sin Docker.
- ❌ Sin red de seguridad; llenar `.env.local` a mano; ensuciar prod con datos de prueba.

📊 *Se eligió A por seguridad de iteración. El único costo es instalar Docker
(prerequisito bloqueante), aceptado conscientemente.*

### 2.B — Secuencia de trabajo

**Opción A: Rebanada vertical (auth → registrar → leer) — ELEGIDA**
- ✅ Prueba el stack completo (RLS, escritura, trigger de saldo, lectura) en un
  flujo antes de expandir. Como el seed **no crea espacios** (los crea el trigger
  de Auth al registrarse), no hay datos que leer hasta que auth+escritura existan
  — la vertical es la única secuencia que no depende de sembrar a mano.
- ❌ Cobertura visual real más lenta al inicio.

**Opción B: Horizontal (lecturas primero, espacio sembrado a mano)**
- ❌ Requiere inventar un espacio/usuario semilla que el diseño de Auth
  deliberadamente no crea; difiere el flujo que valida el sistema.

📊 *Vertical elegida; encaja con el diseño de bootstrap por trigger.*

### 2.C — ORM / capa de acceso

**Opción A: Diferir Drizzle, usar supabase-js + vistas/RPC — ELEGIDA**
- ✅ Menos superficie; no duplica el modelo (ya vive en SQL). `v_libro_movimientos`
  y PostgREST cubren las consultas del MVP.
- ❌ Sin tipos generados desde el esquema (se mitiga con tipos manuales mínimos
  por pantalla o `supabase gen types`).

**Opción B: Introducir Drizzle ahora**
- ❌ Setup + modelo en dos lugares (SQL y TS) sin necesidad demostrada aún.

📊 *Diferido. Se reevalúa cuando aparezca una query demasiado compleja para PostgREST.*

### 2.D — Representación del dinero en el borde

**Opción A: Dinero.js solo para ARITMÉTICA; `format.ts` sigue mostrando — ELEGIDA**
La columna es `numeric(14,2)`; supabase-js devuelve NUMERIC como **string**
(`"8450.00"`). `format.ts` ya acepta string y formatea con `Intl` (solo display,
sin cálculo). Dinero.js entra donde se **suma/divide/reparte** y en el **borde de
escritura** (parseo del input del usuario → string decimal para el INSERT).
- ✅ Cumple "el dinero nunca se calcula con float"; mínimo cambio en UI.
- ❌ Hay que ser disciplinado: cualquier lugar que sume montos usa Dinero, no `+`.

**Opción B: Dinero.js en todos los componentes (incl. display)**
- ❌ Reescribe todas las pantallas sin ganancia (el display no calcula).

**Opción C: Enteros de centavos en la columna**
- ❌ Contradice el esquema ya migrado (`numeric(14,2)`); descartado.

### 2.E — Dónde viven los cálculos multi-fila (pago de deuda, transferencia FX)

**Opción A: RPC de Postgres (plpgsql) vía `.rpc()` — ELEGIDA para escrituras compuestas**
- ✅ Atómico en una transacción; corre junto a los triggers/constraints; sin
  runtime extra. El saldo ya lo mantiene `fn_movimientos_actualizar_saldo_cuentas`.
- ❌ Lógica en SQL (se mitiga: es poca y ya hay precedente en el esquema).

**Opción B: Edge Functions de Deno**
- ❌ Innecesario para el MVP; la base ya recalcula saldos. Se reserva para
  cron/FX/notificaciones en Fase 2+.

---

## 3. Arquitectura

### Diagrama (flujo de escritura y lectura)

```
  ┌────────────────────────────────────────────────────────────┐
  │  Navegador (Client Components)                              │
  │  registrar-sheet.tsx  ──(form state)──►  Server Action     │
  │  pantallas de lectura ◄──(props: datos ya resueltos)──┐    │
  └───────────────────────────────────────────────────────┼────┘
                    │ (Server Action / RSC)                │
        ┌───────────▼───────────┐              ┌───────────┴──────────┐
        │  Validación (Zod)      │              │  Server Component     │
        │  + borde Dinero.js     │              │  (lee en el servidor) │
        │  src/lib/money.ts      │              └───────────┬──────────┘
        └───────────┬───────────┘                          │
                    │ supabase.server client (cookies+RLS) │
        ┌───────────▼──────────────────────────────────────▼────────┐
        │  Supabase / Postgres                                       │
        │   • RLS: espacio_id = any(fn_espacios_usuario_actual())    │
        │   • INSERT movimientos ─► trigger actualiza cuentas.saldo  │
        │   • RPC plpgsql para escrituras compuestas (pago_deuda)    │
        │   • v_libro_movimientos (security_invoker) para lecturas   │
        └────────────────────────────────────────────────────────────┘

  Auth:  /registro ─► supabase.auth.signUp ─► trigger fn_handle_new_user
                       crea espacio + espacio_miembros(propietario)
         /login    ─► signInWithPassword ─► cookie de sesión
         middleware.ts refresca sesión y protege el grupo (app)
```

### Límites de módulo

- **`src/lib/supabase/{client,server}.ts`** (ya existen): fábricas de cliente.
  No se tocan salvo el `middleware` que falta.
- **`src/lib/money.ts`** (nuevo): único lugar que traduce entre input de usuario /
  string NUMERIC / Dinero. Nadie más parsea montos.
- **`src/lib/queries/*.ts`** (nuevo): funciones de lectura por dominio
  (`getDashboard(espacioId)`, `getTransacciones(...)`), llamadas desde Server
  Components. Devuelven la **misma forma** que hoy exporta `demo-data.ts` para no
  rediseñar componentes.
- **Server Actions** (`src/app/(app)/**/actions.ts`): escrituras. Validan (Zod),
  cruzan el borde Dinero, arman la fila respetando los CHECK, insertan.
- **`middleware.ts`** (nuevo, raíz): refresco de sesión + redirección a `/login`.

### Contratos de comunicación
- UI → Server Action: objeto plano del formulario (montos como **string**, nunca
  float). La acción responde `{ ok: true } | { ok: false, error }`.
- Server Component → UI: props ya resueltas con la forma de `demo-data.ts`.
- Cliente → Postgres: siempre a través de un cliente Supabase con sesión; RLS
  filtra por espacio. Nunca se envía `espacio_id` desde el cliente como
  autoridad — se deriva de `fn_espacios_usuario_actual()` en la policy.

### Dependencias externas (nuevas)
- `dinero.js@^2` (+ `@dinero.js/currencies` para DOP/USD/EUR, exponente 2).
- (ya presentes) `@supabase/ssr`, `@supabase/supabase-js`, `zod`,
  `react-hook-form`.

---

## 4. Contrato de Datos

### Inputs (formulario registrar-movimiento → Server Action)
```
tipo:            "ingreso"|"gasto"|"transferencia_interna"|"pago_deuda"|"ajuste"
monto:           string  (input del usuario, ej "1,250.50" → normalizado)
moneda:          "DOP"|"USD"|"EUR"
cuenta_origen:   uuid?   (según tipo)
cuenta_destino:  uuid?   (según tipo)
tarjeta_id:      uuid?   (solo gasto con tarjeta)
categoria_id:    uuid?
clasificacion:   "fijo"|"variable"|... ?
es_hormiga:      boolean
es_extraordinario: boolean
fecha:           ISO date (default: hoy, resuelto en cliente vía useEffect)
descripcion:     string?
```

### Reglas de armado (deben satisfacer los CHECK de `0006_movimientos.sql`)
- `gasto` → **exactamente uno** de (`cuenta_origen_id`, `tarjeta_id`).
- `ingreso` → `cuenta_destino_id` presente, `cuenta_origen_id` nulo.
- `transferencia_interna` → origen y destino presentes y distintos.
- `pago_deuda` → `cuenta_origen_id` + `deuda_id`; `monto = monto_interes + monto_capital`.
- `ajuste` → solo `cuenta_origen_id`; único tipo que permite `monto ≤ 0`.

### Borde de dinero (`src/lib/money.ts`)
```
parseMontoInput(str, moneda)      → Dinero        (input usuario → Dinero)
numericStringToDinero(str, moneda)→ Dinero        (lectura NUMERIC → Dinero)
dineroToNumericString(dinero)     → string        (Dinero → valor para INSERT)
sumarMontos(Dinero[])             → Dinero        (aritmética; nunca `+` sobre floats)
```
Regla dura: **ningún `parseFloat`/`Number(...)` de un monto que luego se sume o
se persista.** `Number(...)` solo se tolera dentro de `format.ts` (display final).

### Outputs de lectura
Cada `getX()` devuelve exactamente la forma que `demo-data.ts` exporta hoy
(`Cuenta[]`, `Transaccion[]`, `saludFinanciera`, etc.), para sustitución sin
rediseño de componentes.

### Invariantes
- Un movimiento nunca se borra: `estado` con soft delete (5.19).
- `cuentas.saldo_actual` es **caché** mantenido por trigger — el cliente nunca lo
  escribe directamente.
- El `espacio_id` de una fila nunca lo decide el cliente: lo impone la RLS.
- Los montos persistidos son strings decimales de ≤2 decimales, jamás floats.

### Transiciones de estado (auth)
```
anónimo → registrado (signUp → trigger crea espacio) : OK
registrado → sesión activa (login) : OK
sesión activa → anónimo (logout) : OK
```

---

## 5. Riesgos

| # | Riesgo | Prob. | Impacto | Mitigación | Plan B |
|---|--------|-------|---------|-----------|--------|
| R1 | **Docker no instalado** — bloquea `npx supabase start` (camino local elegido) | Alta (hoy) | Crítico | Instalar Docker Desktop y arrancarlo antes de tocar código | Cambiar a remoto Koontar llenando `.env.local` |
| R2 | Montos persistidos vía float (doble redondeo, centavos perdidos) | Media | Crítico | Todo monto cruza `src/lib/money.ts`; lint/revisión prohíbe `parseFloat` de montos | Auditoría de la columna con query de verificación |
| R3 | Violar un CHECK de `movimientos` desde el cliente (armado incompleto por tipo) | Alta | Mayor | Zod discriminado por `tipo` que exige los campos correctos ANTES del INSERT | Capturar el error de Postgres y mapearlo a mensaje de UI |
| R4 | RLS deja pantallas vacías si la sesión no se propaga a Server Components | Media | Mayor | `middleware.ts` refresca cookies; usar `supabase/server.ts` en RSC | Log del `auth.uid()` en una query de diagnóstico |
| R5 | Pago de deuda no atómico (inserta movimiento pero no actualiza deuda) | Media | Mayor | RPC plpgsql en una sola transacción | Envolver en función; si falla, no se hace commit parcial |
| R6 | La forma real de una query no calza con `demo-data.ts` | Media | Menor | Adaptar en la capa `queries/`, no en los componentes | Ajustar el tipo compartido en un solo lugar |
| R7 | Score de salud sin fuente calculada real | Baja | Menor | Placeholder desde snapshot/constante hasta su tarea propia | Documentar que es pendiente, no romper la UI |

---

## 6. Plan de Verificación

### Antes de código
- [x] Alternativas evaluadas (entorno, secuencia, ORM, dinero, cálculos).
- [x] Problema definido sin ambigüedad.
- [x] Riesgos identificados (R1 es prerequisito bloqueante).
- [x] Contrato de datos claro (borde Dinero + reglas de CHECK).
- [ ] **R1 resuelto**: Docker corriendo (o decisión de ir a remoto).

### Durante la implementación (orden de la rebanada vertical)
1. [ ] Entorno: Docker + `npx supabase start` + `.env.local` poblado; app levanta.
2. [ ] `src/lib/money.ts` + Dinero.js instalado; helpers con un smoke test manual.
3. [ ] Auth: `/registro`, `/login`, `middleware.ts`, logout. Registrarse crea
       espacio (verificar fila en `espacios` + `espacio_miembros`).
4. [ ] Registrar-movimiento como Server Action: insertar un gasto y un ingreso;
       verificar que `cuentas.saldo_actual` cambió por el trigger.
5. [ ] Dashboard + Transacciones leen ese dato real (mocks fuera solo aquí).
- [ ] Respeta límites de módulo (dinero solo en `money.ts`, lecturas en `queries/`).
- [ ] Las mutaciones satisfacen los CHECK (ningún INSERT rechazado por Postgres).

### Después (pre-cierre de fase)
- [ ] Invariantes vigentes: soft delete respetado, saldo solo por trigger,
      `espacio_id` impuesto por RLS.
- [ ] `npm run build` limpio (TypeScript).
- [ ] Un movimiento registrado por el usuario aparece en Transacciones y mueve el
      saldo del Dashboard — extremo a extremo, sin mocks en esas pantallas.

---

## Notas y Pendientes
- **R1 es lo primero.** Docker no está instalado; sin él el camino local no
  arranca. Alternativa inmediata: remoto llenando `.env.local`.
- `supabase gen types typescript` puede generar tipos del esquema sin adoptar
  Drizzle — evaluar como punto medio para tipado de lecturas.
- Las 9 pantallas restantes siguen la misma receta de la rebanada vertical; no se
  documentan aparte hasta validar la primera.
- El motor de KPIs/score y los tests Vitest de fórmulas son tracks separados,
  fuera del alcance de esta fase.
