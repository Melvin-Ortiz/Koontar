# Implementation Plan — Onboarding Inicial de Koontar
## v2.0 — Versión definitiva

**Estado:** Documento de implementación ejecutable. Toda decisión de arquitectura, copy y estructura de archivos está tomada. No hay opciones pendientes.
**Referencia:** `documento-maestro-diseno.md` v0.4 (qué construye el sistema y sus fórmulas) + `principios-experiencia-koontar.md` v1.0 (cómo se comporta con el usuario).
**Responsable de ejecución:** Claude Code o agente externo. Leer ambos documentos referenciados antes de escribir una sola línea de código.

---

## 0. Decisiones de arquitectura — rationale

Estas decisiones están tomadas. No se abren a revisión durante la implementación.

### 0.1 Qué entra al wizard y qué no

| Configuración | Tipo | Dónde aparece | Por qué |
|---|---|---|---|
| Nombre del espacio | Técnica — identidad | Wizard — obligatorio | Sin esto no hay espacio que crear |
| País + configuración regional | Técnica — parametrización automática | Wizard — obligatorio | Precarga moneda, formato, bancos, zona horaria |
| Frecuencia de ingresos | Técnica — calendario financiero | Wizard — obligatorio | Define el ciclo de presupuesto; no implica ninguna decisión financiera del usuario |
| Primera cuenta + saldo inicial | Técnica — primera entidad del sistema | Wizard — obligatorio | Sin una cuenta el dashboard no puede mostrar nada real |
| Clonado de categorías | Técnica — catálogo inicial | Wizard — paso de confirmación (no pantalla separada) | Es una configuración técnica de catálogo, no una decisión financiera; se confirma, no se configura |
| Metodología de presupuesto | **Financiera** | **Post-dashboard — banner no bloqueante** | El usuario no tiene contexto para elegir una metodología antes de ver su dinero. Principio 3 + Principio 6 |
| Metas y objetivos | **Financiera** | **Post-dashboard — banner no bloqueante** | Misma razón |
| Modo Simple/Avanzado | Técnica — interfaz | Post-dashboard — banner no bloqueante | Bajo impacto en el onboarding; el usuario aprende para qué sirve usándolo, no leyéndolo |
| Umbrales y parámetros avanzados | **Financiera + Técnica** | Configuración — en cualquier momento | Nunca en el onboarding |

### 0.2 Tiempo objetivo total del wizard

- **Objetivo:** 60–90 segundos.
- **Máximo aceptable:** 2 minutos.
- **Si las métricas indican tiempo superior:** eliminar preguntas, nunca optimizar visuales primero.

### 0.3 Arquitectura de archivos: qué componentes existen y para qué

Los componentes `fase-presupuesto.tsx`, `fase-metas.tsx` y `fase-parametros.tsx` del plan original **no se eliminan**: se reubican fuera del wizard y se invocan desde los banners del dashboard. Mismo código, contexto diferente. Esto minimiza el cambio neto de implementación.

### 0.4 Regla de oro del wizard

El wizard **nunca bloquea** el acceso al dashboard excepto por las cuatro piezas mínimas de información sin las cuales el sistema no puede operar: espacio creado, región configurada, categorías cargadas, al menos una cuenta con tipo definido. El saldo inicial es **opcional dentro del wizard** — el usuario puede ingresarlo después.

---

## 1. Mapa de flujo completo

```
┌─────────────────────────────────────────────────────────┐
│                   WIZARD OBLIGATORIO                     │
│                                                         │
│  P1: Bienvenida (animación 1.2s, skip disponible)       │
│     ↓                                                   │
│  P2: Nombre del espacio                                  │
│     ↓ (autoguarda al avanzar)                           │
│  P3: País + configuración regional                       │
│     ↓ (precarga parámetros técnicos, muestra resumen)   │
│  P4: Frecuencia de ingresos                             │
│     ↓ (autoguarda)                                      │
│  P5: Primera cuenta (tipo + banco si aplica + nombre)   │
│     ↓                                                   │
│  P6: Saldo inicial (puede omitirse)                     │
│     ↓                                                   │
│  P7: "Tu espacio está listo" — transición 800ms         │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│                  DASHBOARD INICIAL                       │
│  (funcional desde el primer segundo)                    │
│                                                         │
│  ┌─────────────────────────────────┐                   │
│  │ Tarjeta de Misión               │                   │
│  │ "Tu primera acción financiera"  │                   │
│  │ [Botón principal visible]       │                   │
│  └─────────────────────────────────┘                   │
│                                                         │
│  Banners contextuales (aparecen en orden, no todos):    │
│  → "Configura tu presupuesto — 2 min"                  │
│  → "Define tu primera meta"                             │
│  → "¿Modo Simple o Avanzado?"                          │
└─────────────────────────────────────────────────────────┘
                          ↓
              Primera acción financiera completada
                          ↓
┌─────────────────────────────────────────────────────────┐
│              PRIMERA VICTORIA (Capítulo IV)             │
│  Celebración elegante → desbloqueo completo             │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Capítulo I — Identidad del espacio

**Objetivo:** crear pertenencia, configurar la región técnica, construir el calendario financiero.
**Lo que nunca sucede aquí:** presupuestos, metas, metodologías, montos específicos.

---

### Pantalla 1 — Bienvenida

**Objetivo de la pantalla:** transmitir tranquilidad, no vender.
**Duración de la animación:** exactamente 1.2 segundos totales. No más.
**Interacción:** botón "Comenzar" disponible desde el inicio. Tap en cualquier lugar también avanza. Skip disponible.

**Secuencia de animación:**
1. Isotipo aparece (300ms, fade in)
2. Wordmark "oontar" aparece (400ms, slide from left)
3. Subtítulo aparece (300ms, fade in)
4. Botón aparece (200ms, fade in)

**Copy definitivo:**

```
[Isotipo + wordmark Koontar]

Bienvenido a Koontar.
Hoy construiremos tu espacio financiero.
Nos tomará solo unos minutos.
Todo lo que configures podrá modificarse después.

[Botón: Comenzar]
[Link: Ya tengo cuenta — Iniciar sesión]
```

**Reglas de implementación:**
- Sin carruseles. Sin promesas de "te cambiará la vida". Sin lista de beneficios.
- La app demuestra su valor haciéndolo, no prometiéndolo.
- No mostrar el tagline "Cada decisión cuenta" — se reserva para contextos de marca externos.
- Fondo: `#0D1B2A`. Texto: `#E6EDF3`. Botón primario: gradiente `#1B7E85 → #2EC486`.

---

### Pantalla 2 — Nombre del espacio

**Objetivo de la pantalla:** crear sentido de propiedad desde el primer input.
**Indicador de progreso:** milestone names — `Crear espacio → Tu dinero → Listo` — el primero activo. Sin "Paso 1 de 4".

**Copy definitivo:**

```
[Stepper: ● Crear espacio  ○ Tu dinero  ○ Listo]

¿Cómo quieres llamar a tu espacio financiero?

[Input: placeholder "Mis finanzas personales"]
[Valor por defecto si existe nombre de usuario: "Espacio de [nombre]"]

Este será el lugar donde administrarás tu dinero.
Puedes cambiarlo cuando quieras.

[Botón: Continuar]
```

**Feedback inmediato al escribir:**
- Typing: el input muestra borde `#1B7E85` al tener foco.
- Al avanzar: checkmark animado verde (#2EC486) aparece al lado del campo. 150ms de duración.
- Toast: "✔ Espacio creado" — aparece 300ms después del checkmark. Desaparece a los 2 segundos.

**Validaciones:**
- Mínimo: 3 caracteres. Máximo: 60 caracteres.
- Permitido: letras, números, emojis, acentos, espacios.
- Prohibido: solo espacios en blanco.
- Error visible: "El nombre debe tener entre 3 y 60 caracteres." — aparece inline debajo del input, nunca como alert del navegador.

**Persistencia:** Server Action guarda `espacios.nombre` en el momento de avanzar, no al finalizar el wizard.

---

### Pantalla 3 — País y configuración regional

**Objetivo de la pantalla:** configurar automáticamente todos los parámetros técnicos derivados de la región.
**Lo que nunca hace:** configurar ningún parámetro financiero (presupuesto, límite de deuda, umbrales).

**Copy definitivo:**

```
[Stepper: ● Crear espacio  ○ Tu dinero  ○ Listo]

¿En qué país administras normalmente tu dinero?

[Selector de país — búsqueda con autocomplete]
[Países sugeridos al inicio de la lista: RD, USA, España, PR, Venezuela — editables como parámetro]

```

**Al seleccionar un país — resumen de transparencia (aparece inmediatamente debajo del selector):**

```
Con esta selección configuraremos automáticamente:

✓ Peso Dominicano (DOP) como moneda principal
✓ Formato regional (RD$1,500.00)
✓ Zona horaria (AST — UTC-4)
✓ Calendario con feriados locales
✓ Bancos disponibles para tus cuentas

Todo puede modificarse después en Configuración.

[Botón: Continuar]
```

**Copy para el caso República Dominicana** (el caso principal — el resto sigue el mismo patrón parametrizado):
- Moneda sugerida: DOP (Peso Dominicano)
- Bancos precargados: Banco Popular, Banreservas, BHD León, Scotiabank, APAP, Banco Santa Cruz, Banco Caribe, Bancamérica, Asociación La Nacional — catálogo editable en parámetros del sistema, no hardcodeado.
- Formato: `RD$1,500.00` (punto como separador de miles, coma como decimal → DOP convention)
- Zona horaria: America/Santo_Domingo

**Parámetros que se guardan automáticamente (sin confirmación adicional del usuario, justificación: son técnicos):**

```typescript
// Campos en tabla espacios / parametros_espacio
country_code: string            // "DO"
country_name: string            // "República Dominicana"
locale: string                  // "es-DO"
timezone: string                // "America/Santo_Domingo"
currency_code: string           // "DOP"
currency_symbol: string         // "RD$"
currency_decimals: number       // 2
date_format: string             // "DD/MM/YYYY"
time_format: string             // "12h"
number_format: string           // "1.000,00" (europeo para DOP)
decimal_separator: string       // ","
thousands_separator: string     // "."
banks_catalog_region: string    // "DO" → filtra catálogo de bancos
```

**Nota:** `currency_code` es el default del espacio, no un lock. El usuario puede crear cuentas en otras monedas. El sistema es multimoneda desde el modelo de datos (sección 7.3 del documento maestro).

---

### Pantalla 4 — Frecuencia de ingresos

**Objetivo de la pantalla:** construir el calendario financiero. No calcular presupuesto. No preguntar salario.

**Copy definitivo:**

```
[Stepper: ● Crear espacio  ○ Tu dinero  ○ Listo]

¿Con qué frecuencia recibes tus ingresos principales?

○ Semanal
○ Quincenal  ← [marcado por defecto en RD — parámetro editable]
○ Mensual
○ Variable o por proyecto
○ Otro

Esto nos ayudará a organizar tu calendario financiero
y mostrarte la información en el ciclo que más te sirve.

[Botón: Continuar]
```

**Parámetros que se guardan:**

```typescript
income_frequency: 'weekly' | 'biweekly' | 'monthly' | 'variable' | 'other'
forecast_cycle: 'weekly' | 'biweekly' | 'monthly'  // derived
calendar_template: string  // ID de plantilla de ciclo
```

**Nunca se pregunta:** monto del ingreso, empleador, tipo de contrato, situación laboral. Esos datos los registra el usuario cuando quiera, desde el módulo de Movimientos.

---

## 3. Capítulo II — Tu primera cuenta

**Objetivo:** crear la primera entidad financiera real del espacio. Mínimo requerido para que el dashboard no sea vacío.
**Duración objetivo:** 30 segundos.

---

### Pantalla 5 — Primera cuenta

**Stepper:** ahora en milestone `Tu dinero`.

**Copy definitivo:**

```
[Stepper: ○ Crear espacio  ● Tu dinero  ○ Listo]

¿Dónde administras la mayor parte de tu dinero?

[Opciones de tipo — selector visual con ícono + texto]
  🏦  Cuenta bancaria
  💵  Efectivo
  📱  Billetera digital (m-wallet)
  💳  Tarjeta prepago
  📋  Otra

```

**Si elige "Cuenta bancaria" — aparece campo de banco (mismo selector, no pantalla nueva):**

```
¿En qué banco?

[Búsqueda con autocomplete — bancos filtrados por país seleccionado]
[Lista precargada para RD: Banco Popular, Banreservas, BHD León, Scotiabank, APAP...]
[Opción al final: Otro banco]

Nombre de la cuenta (puedes cambiarlo):
[Input con valor por defecto: "Cuenta Principal"]
Editable. Siempre.

[Botón: Continuar]
```

**Si elige "Efectivo":**

```
Nombre de la cuenta:
[Input: "Efectivo en mano"] — editable

[Botón: Continuar]
```

**Si elige "Billetera digital":**

```
¿Qué billetera?

[Selector: Tpago, Azul, Superpagos, PayPal, Otro]
[Si elige Otro → input libre]

Nombre de la cuenta:
[Input: "Billetera Digital"] — editable

[Botón: Continuar]
```

**Parámetros guardados:**

```typescript
account_id: uuid               // generado
account_type: 'bank' | 'cash' | 'digital_wallet' | 'prepaid_card' | 'other'
account_name: string           // "Cuenta Principal" por defecto
bank_reference: string | null  // ID del banco en catálogo, null si cash
currency_code: string          // hereda del espacio, editable
espacio_id: uuid               // RLS — el aislamiento es por espacio, no por user_id
visible_dashboard: boolean     // true por defecto
is_active: boolean             // true
deleted_at: timestamp | null   // soft delete — null al crear
```

---

### Pantalla 6 — Saldo inicial

**Objetivo:** registrar el punto de partida. **No bloquea si el usuario prefiere omitirlo.**

**Copy definitivo:**

```
[Stepper: ○ Crear espacio  ● Tu dinero  ○ Listo]

¿Cuánto dinero tienes actualmente en [nombre de la cuenta]?

[Input numérico grande]
[Label: "Saldo inicial en DOP"]

No tiene que ser exacto.
Podrás ajustarlo en cualquier momento.

[Botón primario: Guardar saldo]
[Botón secundario, estilo texto: Prefiero hacerlo más tarde]
```

**Si el usuario omite:**
- `balance_initial` se guarda como `0.00`.
- `balance_source` se guarda como `'omitted'`.
- En el dashboard aparecerá la cuenta con saldo 0 y un indicador discreto: "Actualiza el saldo cuando quieras" — no es un error, no es una advertencia en rojo.

**Copy de confirmación al guardar saldo:**
```
✔ Saldo registrado como punto de partida.
```

**Nota semántica importante — implementar en el copy de la app:** siempre "saldo inicial" o "saldo de partida". Nunca "saldo real" ni "saldo verificado". El sistema no puede verificar que el monto es correcto — y decir que sí lo haría violaría el Principio 8 (honestidad radical).

**Parámetros guardados:**

```typescript
balance_initial: NUMERIC(14,2)  // a través de Dinero.js — nunca float
balance_source: 'user_input' | 'omitted'
balance_verified: boolean       // false siempre en onboarding — la verificación es un proceso de conciliación posterior
```

---

### Pantalla 7 — Transición "Tu espacio está listo"

**Objetivo:** cierre del wizard con feedback secuencial que comunica exactamente lo que se construyó.
**Duración:** 800ms exactos. No más. No animaciones extra.

**Copy definitivo:**

```
[Animación — checkmarks aparecen en secuencia, uno cada 180ms]

✓ Espacio creado
✓ Región configurada
✓ Categorías listas
✓ Primera cuenta registrada

Tu espacio financiero está listo.

[Redirige automáticamente al dashboard al terminar la animación]
```

**Notas de implementación:**
- Sin confeti. Sin sonidos. Sin "fuegos artificiales". La emoción debe ser elegante.
- Si el usuario teclea Enter o toca la pantalla antes de que termine la animación: redirecciona de inmediato.
- La redirección es `router.push('/dashboard')`, no un botón que el usuario tiene que pulsar.

---

## 4. Dashboard inicial

### 4.1 Regla principal

El dashboard **nunca aparece vacío**. Un dashboard vacío comunica abandono. El dashboard comunica que hay un sistema preparado y que solo falta una acción del usuario para que empiece a generar valor.

### 4.2 Componentes presentes desde el primer segundo

**Tarjeta de misión (prominente, en la parte superior):**

```
[Tarjeta — fondo #12355B, borde izquierdo gradiente #1B7E85→#2EC486]

Tu espacio está listo. Solo falta un pequeño paso.
Para empezar a ver tus finanzas, registra tu primer movimiento.

[Botón primario: Registrar primer movimiento]
```

**Sección de cuentas:**
- Muestra la cuenta creada con su saldo (aunque sea 0).
- Botón "+" para agregar más cuentas — visible, no escondido.

**Secciones con estado vacío inteligente:**

| Sección | Estado vacío — copy |
|---|---|
| Movimientos recientes | "Todavía no hay movimientos. El primer registro generará tu historial." |
| Presupuesto | [No se muestra hasta que el usuario configure presupuesto — se reemplaza por el banner de presupuesto] |
| Metas | [No se muestra hasta que el usuario cree una meta — se reemplaza por el banner de metas] |
| KPIs | [Solo se muestran los KPIs que tienen datos; los que no, no aparecen] |

**Nunca escribir:**
- "No hay datos disponibles."
- "Sin información."
- "Panel vacío."
- "Error: sin registros."

### 4.3 Banners contextuales (aparecen en orden, no todos a la vez)

Un máximo de **dos banners activos simultáneamente**. El tercero aparece cuando el usuario descarta o completa uno de los anteriores. Orden de aparición:

1. **Banner de presupuesto** — aparece al entrar al dashboard.
2. **Banner de metas** — aparece cuando el usuario registra su primer movimiento.
3. **Banner de modo de interfaz** — aparece en la segunda sesión, no en la primera.

**Copy — Banner de presupuesto:**
```
[Banner — dismissible con X]

Configura tu método de presupuesto
Con base en tu frecuencia de ingresos (quincenal), creemos que el método
50/30/20 puede adaptarse bien a tu situación.

¿Por qué? Porque es el punto de partida más simple para comenzar a
organizar tus gastos sin sobrecarga de configuración.

Qué pasará si lo configuras: crearemos tres categorías de presupuesto
(Necesidades / Deseos / Ahorro) que podrás ajustar en detalle.

[Aceptar — 2 min]  [Modificar propuesta]  [Ahora no]
```

**Copy — Banner de metas:**
```
[Banner — dismissible con X]

¿Tienes algún objetivo financiero?

Con base en lo que nos indicaste, una buena primera meta podría ser
construir un fondo de emergencia.

¿Por qué? Porque te da un colchón antes de cualquier otra estrategia.
Te protege de usar tarjeta de crédito en emergencias.

Qué pasará si lo configuras: crearemos una meta editable de ahorro
con fecha estimada basada en lo que puedas apartar mensualmente.

[Comenzar]  [Otra meta]  [Ahora no]
```

**Regla de dismissal:** el usuario que selecciona "Ahora no" no vuelve a ver ese banner en los próximos 7 días (parámetro editable). No desaparece para siempre — reaparece en el momento contextual correcto.

---

## 5. Capítulo III — Sistema de recomendaciones

Este capítulo documenta el motor que alimenta los banners y futuras recomendaciones del sistema. No es una pantalla del wizard — es la capa de lógica que corre detrás del dashboard.

### 5.1 Regla absoluta de transparencia

Toda recomendación generada por el sistema debe exponer **cuatro elementos**:

1. **Qué recomienda** — en lenguaje llano, sin jerga.
2. **Por qué** — una oración. El motivo viene de los datos que el usuario proporcionó.
3. **Qué cambiará** si acepta — concreto y reversible.
4. **Tres acciones** — siempre: Aceptar / Modificar / Ahora no.

**Nunca usar:** "Detectamos que...", "Analizamos tu comportamiento...", "Hemos decidido...". El sistema no tiene IA de detección — tiene reglas condicionales basadas en las respuestas del usuario. Decir "detectamos" cuando en realidad es una regla sería literalmente falso. (Principio 8 del documento de principios.)

**Siempre usar:** "Con base en lo que nos indicaste...", "Dado que elegiste [frecuencia]...", "Porque aún no has definido...".

La excepción — que sí puede usar lenguaje de "detección": la alerta de gasto inusual (sección 5.13 del documento maestro), que sí aplica μ + k·σ sobre datos históricos reales del usuario. Esa sí detecta. Las recomendaciones del onboarding, no.

### 5.2 Motor de recomendaciones — especificación técnica

El motor **nunca usa IA**. Trabaja con reglas parametrizadas evaluadas en orden de prioridad. Toda regla es auditable y versionada.

**Tabla `recomendaciones` en Supabase:**

```sql
CREATE TABLE recomendaciones (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id        UUID NOT NULL REFERENCES espacios(id),
  rule_id           TEXT NOT NULL,          -- ID de la regla en catálogo
  rule_version      TEXT NOT NULL,          -- versión semántica de la regla
  category          TEXT NOT NULL,          -- 'presupuesto'|'meta'|'deuda'|'interfaz'|etc
  priority          INTEGER NOT NULL,       -- orden de aparición (menor = más urgente)
  reason_template   TEXT NOT NULL,          -- plantilla "Con base en [variable]..."
  variables         JSONB NOT NULL,         -- valores usados para generar el copy
  reason_rendered   TEXT,                   -- copy final renderizado (cacheable)
  status            TEXT NOT NULL DEFAULT 'pending', -- pending|accepted|modified|dismissed|expired
  shown_at          TIMESTAMP WITH TIME ZONE,
  accepted_at       TIMESTAMP WITH TIME ZONE,
  modified_at       TIMESTAMP WITH TIME ZONE,
  dismissed_at      TIMESTAMP WITH TIME ZONE,
  dismissed_until   TIMESTAMP WITH TIME ZONE,  -- para el "Ahora no — 7 días"
  user_action       JSONB,                 -- qué modificó si eligió "Modificar"
  expires_at        TIMESTAMP WITH TIME ZONE,
  created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at        TIMESTAMP WITH TIME ZONE  -- soft delete universal
);
```

**Por qué se conservan las recomendaciones descartadas:** para auditoría. Permite al usuario ver (en Configuración) qué recomendaciones recibió y en qué fechas — transparencia total sobre el historial de sugerencias del sistema.

### 5.3 Botón "¿Por qué esta recomendación?"

Toda recomendación visible en el dashboard tendrá un enlace discreto que al presionarse muestra:

```
[Modal o drawer]

Por qué Koontar te sugiere esto:

Regla aplicada: Presupuesto-001 (v1.2)
Datos utilizados:
  → Frecuencia de ingresos: Quincenal
  → Cuentas activas: 1
  → Presupuesto configurado: No

Resultado: Sin presupuesto activo y con ingreso quincenal, el método
50/30/20 es el punto de partida estadísticamente más adoptado por
usuarios con perfil similar.

[Cerrar]
```

---

## 6. Capítulo IV — Primera victoria

### 6.1 Definición

El onboarding **no termina cuando el usuario llega al dashboard**. Termina cuando el usuario completa su primera acción financiera significativa. Hasta ese momento, existe una misión activa en el dashboard.

### 6.2 Motor de selección de primera misión

La misión no es aleatoria. Se selecciona mediante reglas parametrizables evaluadas en orden:

| Condición | Misión asignada |
|---|---|
| Cuenta creada con saldo > 0 Y sin movimientos | "Registra tu primer gasto" |
| Cuenta creada sin saldo (omitido) | "Registra tu primer ingreso" |
| Usuario indicó frecuencia quincenal/mensual | "Registra tu primer ingreso del período" |
| Usuario aceptó banner de presupuesto | "Completa la configuración de tu presupuesto" |
| Usuario aceptó banner de metas | "Define el monto objetivo de tu primera meta" |

**Default si ninguna regla aplica:** "Registra tu primer movimiento".

Todas las reglas deben estar en un catálogo parametrizable, no en el código del componente.

### 6.3 Campos de persistencia de la primera victoria

Se agregan a la tabla `espacios`:

```sql
-- Campos nuevos en tabla espacios
first_action_completed    BOOLEAN DEFAULT FALSE,
first_action_date         TIMESTAMP WITH TIME ZONE,
first_action_type         TEXT,  -- 'expense'|'income'|'goal'|'budget'|'transfer'
onboarding_chapter        TEXT DEFAULT 'I',
onboarding_screen         TEXT DEFAULT 'welcome',
onboarding_completed      BOOLEAN DEFAULT FALSE,
onboarding_completed_at   TIMESTAMP WITH TIME ZONE
```

### 6.4 Celebración de la primera victoria

Cuando `first_action_completed` pasa a `TRUE`:

**Copy:**
```
[Animación: checkmark verde con expansión suave — 350ms]

Excelente.
Acabas de completar tu primera acción financiera en Koontar.
Desde este momento generaremos análisis personalizados.

[El banner de misión desaparece del dashboard — fade out 200ms]
[El dashboard muestra sus secciones completas]
```

**Reglas de la celebración:**
- Sin confeti de pantalla completa. Sin sonidos. Sin fuegos artificiales.
- El checkmark tiene animación de expansión (scale 0→1.2→1 en 350ms, easing ease-out).
- El mensaje dura 3 segundos visible. Luego fade out automático.
- Respeta `prefers-reduced-motion` — sin animación si el usuario lo configura en el SO.

### 6.5 Desbloqueos post-primera victoria

Solo después de completar la primera acción se muestran:
- Resumen semanal en el dashboard.
- Recomendaciones avanzadas de presupuesto.
- Acceso al módulo de tips contextuales (sección 5.18 del documento maestro).
- El score de salud financiera (muestra "—" con tooltip explicativo antes de tener datos).

---

## 7. Modelo de datos del onboarding

### 7.1 Tabla `espacios` — campos relevantes al onboarding

```sql
CREATE TABLE espacios (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Identidad
  nombre                    TEXT NOT NULL,
  tipo                      TEXT NOT NULL DEFAULT 'personal',  -- 'personal'|'familiar'|'emprendedor'
  -- Configuración regional (pantalla 3)
  country_code              CHAR(2) NOT NULL DEFAULT 'DO',
  country_name              TEXT NOT NULL DEFAULT 'República Dominicana',
  locale                    TEXT NOT NULL DEFAULT 'es-DO',
  timezone                  TEXT NOT NULL DEFAULT 'America/Santo_Domingo',
  currency_code             CHAR(3) NOT NULL DEFAULT 'DOP',
  currency_symbol           TEXT NOT NULL DEFAULT 'RD$',
  currency_decimals         SMALLINT NOT NULL DEFAULT 2,
  date_format               TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
  number_format             TEXT NOT NULL DEFAULT '1.000,00',
  decimal_separator         CHAR(1) NOT NULL DEFAULT ',',
  thousands_separator       CHAR(1) NOT NULL DEFAULT '.',
  banks_catalog_region      CHAR(2) NOT NULL DEFAULT 'DO',
  -- Calendario financiero (pantalla 4)
  income_frequency          TEXT NOT NULL DEFAULT 'biweekly',
  forecast_cycle            TEXT NOT NULL DEFAULT 'biweekly',
  calendar_template_id      UUID,
  -- Onboarding tracking
  onboarding_chapter        TEXT NOT NULL DEFAULT 'I',
  onboarding_screen         TEXT NOT NULL DEFAULT 'welcome',
  onboarding_completed      BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_completed_at   TIMESTAMP WITH TIME ZONE,
  -- Primera victoria
  first_action_completed    BOOLEAN NOT NULL DEFAULT FALSE,
  first_action_date         TIMESTAMP WITH TIME ZONE,
  first_action_type         TEXT,
  -- Metadata universal
  created_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at                TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at                TIMESTAMP WITH TIME ZONE  -- soft delete
);
```

**RLS (Row Level Security):**
```sql
-- El aislamiento es por espacio_id, no por user_id directamente — sección 7.3.2 del documento maestro
ALTER TABLE espacios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "espacios_owner" ON espacios
  USING (id IN (
    SELECT espacio_id FROM espacio_miembros
    WHERE user_id = auth.uid()
  ));
```

### 7.2 Tabla `onboarding_progress` (persistencia de reanudación)

```sql
CREATE TABLE onboarding_progress (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  espacio_id            UUID NOT NULL REFERENCES espacios(id),
  current_chapter       TEXT NOT NULL DEFAULT 'I',
  current_screen        TEXT NOT NULL DEFAULT 'welcome',
  completion_pct        SMALLINT NOT NULL DEFAULT 0,
  completed_screens     TEXT[] NOT NULL DEFAULT '{}',
  temporary_answers     JSONB NOT NULL DEFAULT '{}',
  finished              BOOLEAN NOT NULL DEFAULT FALSE,
  last_updated          TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Propósito:** si el usuario cierra el navegador en la pantalla 3, al volver se reanuda exactamente en la pantalla 3. No se reinicia nunca.

### 7.3 Catálogo de bancos (referencia, no hardcoded)

```sql
CREATE TABLE bancos_catalogo (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code  CHAR(2) NOT NULL,
  nombre        TEXT NOT NULL,
  nombre_corto  TEXT,
  tipo          TEXT NOT NULL,  -- 'banco'|'cooperativa'|'wallet'|'otro'
  activo        BOOLEAN NOT NULL DEFAULT TRUE,
  orden         INTEGER,        -- orden de aparición en el selector
  created_at    TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Datos iniciales para República Dominicana (se cargan como seed)
-- Banco Popular, Banreservas, BHD León, Scotiabank, APAP, Banco Santa Cruz,
-- Banco Caribe, Bancamérica, Asociación La Nacional, Promerica, Citibank...
-- + Tpago, Azul (wallets digitales)
```

**Regla:** este catálogo es datos, no código. Agregar un banco es un INSERT, no un deploy.

---

## 8. Estructura de archivos

```
src/
├── app/
│   └── onboarding/
│       ├── page.tsx                    [NEW] Server Component — wrapper de /onboarding
│       ├── layout.tsx                  [NEW] Layout sin navegación principal (sidebar/bottom nav no aplican en onboarding)
│       ├── onboarding-wizard.tsx       [NEW] Client Component — wizard principal con gestión de estado y navegación entre pantallas
│       └── pasos/
│           ├── pantalla-bienvenida.tsx     [NEW] Pantalla 1
│           ├── pantalla-nombre.tsx         [NEW] Pantalla 2
│           ├── pantalla-pais.tsx           [NEW] Pantalla 3
│           ├── pantalla-frecuencia.tsx     [NEW] Pantalla 4
│           ├── pantalla-cuenta.tsx         [NEW] Pantalla 5
│           ├── pantalla-saldo.tsx          [NEW] Pantalla 6
│           └── pantalla-transicion.tsx     [NEW] Pantalla 7
│
├── app/
│   └── dashboard/
│       └── components/
│           ├── mision-card.tsx             [NEW] Tarjeta de primera misión — visible hasta first_action_completed
│           ├── banner-presupuesto.tsx      [NEW] Banner contextual — invoca fase-presupuesto.tsx
│           ├── banner-meta.tsx             [NEW] Banner contextual — invoca fase-metas.tsx
│           └── primera-victoria.tsx        [NEW] Celebración al completar primera acción
│
├── app/
│   └── onboarding/
│       └── configuracion/
│           ├── fase-presupuesto.tsx        [REUBICAR] Del plan original — mismo componente, nuevo contexto
│           └── fase-metas.tsx              [REUBICAR] Del plan original — mismo componente, nuevo contexto
│
├── lib/
│   ├── queries/
│   │   └── onboarding.ts               [NEW] Server Actions del onboarding
│   └── supabase/
│       └── middleware.ts               [MODIFY] Redirección a /onboarding si espacio no inicializado
│
└── components/
    └── onboarding/
        ├── stepper.tsx                 [NEW] Componente de progreso por hitos (no numérico)
        ├── pais-selector.tsx           [NEW] Selector de país con autocomplete
        ├── banco-selector.tsx          [NEW] Selector de banco filtrado por país
        ├── resumen-regional.tsx        [NEW] Cuadro de transparencia post-selección de país
        └── celebracion-check.tsx      [NEW] Animación de checkmark elegante
```

### Nota sobre componentes reutilizados

Los componentes `fase-presupuesto.tsx` y `fase-metas.tsx` **ya están diseñados** en el plan original. Solo cambian de contexto: en lugar de ser pasos del wizard, son componentes invocados desde los banners del dashboard. Su lógica interna (el simulador 50/30/20, los sliders, la calculadora de Regla del 72) no cambia. El trabajo de ingeniería ya planeado no se descarta — se reubica.

---

## 9. Especificaciones del componente principal: `onboarding-wizard.tsx`

```typescript
// Estado del wizard — gestionado con useReducer, no useState por pantalla
interface OnboardingState {
  currentScreen: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  espacioId: string | null;       // se crea en pantalla 2
  nombre: string;
  countryCode: string;
  locale: string;
  timezone: string;
  currencyCode: string;
  incomeFrequency: string;
  accountType: string;
  accountName: string;
  bankId: string | null;
  balanceInitial: string;         // string, no number — se convierte en Dinero.js en el Server Action
  balanceOmitted: boolean;
  isSaving: boolean;
  errors: Record<string, string>;
}

// Navegación
// - avanzar() guarda automáticamente en Supabase vía Server Action antes de mostrar la siguiente pantalla
// - retroceder() no deshace lo guardado — permite corrección pero no pérdida de datos
// - el wizard NO tiene botón "Cancelar" — el usuario siempre puede continuar o saltar al dashboard
```

### Server Action `guardarPasoOnboarding`

```typescript
// src/lib/queries/onboarding.ts
'use server'

import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const PasoOnboardingSchema = z.discriminatedUnion('paso', [
  z.object({
    paso: z.literal('nombre'),
    nombre: z.string().min(3).max(60),
  }),
  z.object({
    paso: z.literal('pais'),
    countryCode: z.string().length(2),
    locale: z.string(),
    timezone: z.string(),
    currencyCode: z.string().length(3),
    // ... resto de campos regionales
  }),
  z.object({
    paso: z.literal('frecuencia'),
    incomeFrequency: z.enum(['weekly', 'biweekly', 'monthly', 'variable', 'other']),
  }),
  z.object({
    paso: z.literal('cuenta'),
    accountType: z.enum(['bank', 'cash', 'digital_wallet', 'prepaid_card', 'other']),
    accountName: z.string().min(1).max(60),
    bankId: z.string().uuid().nullable(),
    currencyCode: z.string().length(3),
  }),
  z.object({
    paso: z.literal('saldo'),
    // El monto llega como string y se convierte con Dinero.js — nunca como float de JS
    balanceString: z.string(),
    omitido: z.boolean(),
  }),
])

export async function guardarPasoOnboarding(data: z.infer<typeof PasoOnboardingSchema>) {
  const supabase = createClient()
  const validated = PasoOnboardingSchema.parse(data)
  // ... lógica por paso
  // Siempre actualiza onboarding_progress.completed_screens
  // Siempre actualiza espacios.onboarding_screen con el paso actual
}
```

**Regla de dinero:** el monto del saldo inicial llega desde el formulario como `string` (ej. `"25000"` o `"25,000"`). La conversión a `Dinero.js` y de ahí a `NUMERIC` ocurre en el Server Action, nunca en el cliente. Nunca pasa por `parseFloat()`.

---

## 10. Stepper de progreso

**Decisión:** milestones por nombre, no números.

```
Diseño mobile:
[●──────────○──────────○]
Crear espacio  Tu dinero  Listo

- Milestone activo: color #2EC486, punto relleno
- Milestone completado: color #1B7E85, check pequeño
- Milestone pendiente: color #E6EDF3 con opacidad 0.4, punto vacío
- Línea conectora: gradiente de completado a pendiente
- Fuente: Plus Jakarta Sans 12px weight 500
```

**No se muestra "Paso X de Y"** porque viola el Principio 7: si en algún momento se agregan o quitan pantallas de configuración dentro de un milestone, el número sería incorrecto.

---

## 11. Middleware — redirección

```typescript
// src/lib/supabase/middleware.ts — MODIFY

// Lógica de redirección a onboarding:
// Si el usuario está autenticado Y
// (no tiene espacios creados O espacio.onboarding_completed === false)
// → redirect('/onboarding')
//
// Si el usuario está autenticado Y está en /onboarding Y
// espacio.onboarding_completed === true
// → redirect('/dashboard')
//
// IMPORTANTE: la redirección verifica onboarding_completed, no first_action_completed.
// El usuario puede llegar al dashboard antes de completar la primera victoria.
```

---

## 12. Persistencia y recuperación

### 12.1 Autoguardado

Cada pantalla guarda su estado antes de que el usuario avance a la siguiente. No hay botón "Guardar" visible. El guardado es silencioso — el spinner de carga, si existe, es un indicador de progreso en el botón "Continuar", no una pantalla de carga bloqueante.

### 12.2 Reanudación

Si el usuario cierra la app en la pantalla 4:
1. Al volver, el middleware detecta `onboarding_completed = false`.
2. Se lee `onboarding_progress.current_screen`.
3. El wizard arranca directamente en la pantalla 4 con los campos ya rellenados.
4. Nunca vuelve a la pantalla 1.

### 12.3 Pérdida de conexión durante el wizard

- Si el Server Action falla: mostrar mensaje inline (debajo del botón) — "No pudimos guardar. Revisa tu conexión y vuelve a intentarlo." — nunca una pantalla de error separada.
- El botón "Continuar" vuelve a estar disponible inmediatamente para reintentar.
- Los datos del formulario nunca se pierden mientras el usuario está en esa pantalla — viven en el estado local de React.

---

## 13. Analytics — eventos obligatorios

Ningún evento contiene información financiera sensible (montos, nombres de bancos específicos en crudo).

| Evento | Cuándo se dispara | Propiedades |
|---|---|---|
| `onboarding_started` | Pantalla 1 vista | `{ timestamp, device_type }` |
| `onboarding_screen_viewed` | Cada pantalla | `{ screen_number, screen_name, time_since_start }` |
| `onboarding_step_completed` | Al avanzar de pantalla | `{ screen_name, time_on_screen }` |
| `onboarding_country_selected` | Pantalla 3 | `{ country_code }` (no nombre completo) |
| `onboarding_account_type_selected` | Pantalla 5 | `{ account_type }` (no nombre del banco) |
| `onboarding_balance_omitted` | Pantalla 6, botón "Más tarde" | `{}` |
| `onboarding_completed` | Al llegar al dashboard | `{ total_time_seconds, screens_completed }` |
| `first_mission_assigned` | Al generar la misión | `{ mission_type }` |
| `first_action_completed` | Primera victoria | `{ action_type, time_since_onboarding_seconds }` |
| `banner_shown` | Al mostrar un banner | `{ banner_type }` |
| `banner_accepted` | | `{ banner_type }` |
| `banner_dismissed` | | `{ banner_type }` |
| `recommendation_why_opened` | Botón "¿Por qué?" | `{ rule_id }` |

**Métricas a monitorear semanalmente:**
- Tiempo promedio del wizard (objetivo: <90s).
- Tasa de abandono por pantalla.
- % de usuarios que omiten el saldo inicial.
- % de usuarios que completan la primera victoria en la misma sesión.
- Retención día 1 / día 7 / día 30 (filtrado por usuarios que completaron primera victoria vs los que no).

---

## 14. Accesibilidad

El onboarding completo debe cumplir **WCAG 2.1 AA** como mínimo. Estos son los criterios específicos, no genéricos:

| Criterio | Implementación |
|---|---|
| Contraste | Texto sobre fondo `#0D1B2A`: todo texto en `#E6EDF3` (ratio >7:1). Botón primario con gradiente: texto blanco sobre verde (ratio >4.5:1). |
| Tamaño de texto | Body mínimo 16px. Labels de formulario 14px con weight 500 — no menor. |
| Área de toque | Todo botón y opción seleccionable: mínimo 44×44px en mobile. |
| Animaciones | Toda animación respeta `prefers-reduced-motion` — si está activo en el SO, las transiciones son instantáneas. |
| Teclado | Tab navega todos los campos en orden lógico. Enter activa el botón "Continuar". Escape no cierra el wizard (no hay modal que cerrar). |
| Lectores de pantalla | Cada pantalla tiene `aria-label` descriptivo. Los cambios de pantalla anuncian el nuevo título vía `aria-live="polite"`. |
| Error | Los mensajes de error están ligados a su campo via `aria-describedby`. Nunca se comunican solo por color. |
| Modo oscuro | El onboarding usa el fondo `#0D1B2A` por defecto (similar al dark mode). Si el sistema soporta light mode, se usa `#E6EDF3` como fondo con texto `#0D1B2A`. |

---

## 15. Casos borde

| Caso | Comportamiento esperado |
|---|---|
| Usuario sin conexión al iniciar | Pantalla 1 se carga (estática). Al avanzar a pantalla 2 y guardar → error inline, reintento disponible. |
| Usuario cierra la app en pantalla 4 | Al volver → arranca en pantalla 4 con datos prellenados. |
| Usuario cambia de dispositivo durante el onboarding | Al abrir en el nuevo dispositivo → arranca en la pantalla donde quedó (datos vienen de Supabase). |
| Usuario vuelve al onboarding meses después (espacio creado pero onboarding_completed = false) | El wizard muestra exactamente dónde quedó. Si el espacio ya tiene cuenta creada (por algún flujo alternativo), el wizard salta las pantallas ya completadas. |
| Usuario borra la cuenta después del onboarding | Soft delete en tabla `espacios`. Si se rehabilita: onboarding se considera completo — no se reinicia. |
| Usuario crea múltiples espacios | Cada espacio tiene su propio `onboarding_progress`. El wizard aplica a cada uno por separado. |
| País no listado | El selector tiene "Otro país" al final. El usuario ingresa el nombre manualmente. La precarga automática de moneda/bancos no aplica — el usuario los configura manualmente en pantalla 3. |
| Dos idiomas en el mismo país (ej. usuario bilingüe) | El idioma de la interfaz se hereda del navegador (`navigator.language`). La selección de país no cambia el idioma de la app — solo los formatos regionales. |
| `income_frequency = 'variable'` | No se asigna `calendar_template`. El dashboard muestra ciclos mensuales por defecto. Al crear el primer movimiento, se le propone ajustar la frecuencia. |

---

## 16. QA — criterios de rechazo absoluto

El onboarding **no puede aprobarse** si alguna de estas condiciones es verdadera. Son bloqueos, no sugerencias.

```
□ Existe una pantalla sin explicación visible del beneficio de la pregunta.
□ Existe una recomendación sin los cuatro elementos: qué / por qué / qué cambia / tres acciones.
□ Existe un campo que configuró algo financiero sin confirmación explícita del usuario.
□ El indicador de progreso muestra un número que no corresponde al número real de pantallas restantes.
□ El wizard reinicia desde cero al volver tras cerrar el navegador.
□ Existe pérdida de datos al navegar hacia atrás.
□ Existe una animación cuya duración supera 500ms (excluida la pantalla de transición final, máx 800ms).
□ El saldo inicial está marcado como "saldo real" o "saldo verificado" en cualquier parte del copy.
□ El texto dice "Detectamos", "Analizamos tu comportamiento" o "Decidimos" en algún punto.
□ El dashboard aparece completamente vacío (sin tarjeta de misión, sin cuenta, sin estado vacío explicativo).
□ La primera victoria no persiste en la base de datos (first_action_completed debe guardarse).
□ Cualquier cálculo de dinero usa parseFloat() o number de JavaScript.
□ Alguna tabla relevante al onboarding usa user_id directamente como FK en vez de espacio_id.
```

---

## 17. Checklist de implementación (orden de construcción)

El orden importa. Cada ítem desbloquea el siguiente.

```
FASE A — Base de datos y autenticación
□ Migración: tabla espacios con todos los campos de onboarding
□ Migración: tabla onboarding_progress
□ Migración: tabla recomendaciones
□ Migración: tabla bancos_catalogo
□ Seed: datos de bancos para República Dominicana
□ Seed: datos de bancos para USA, España, Puerto Rico (países frecuentes)
□ RLS: políticas en todas las tablas nuevas (espacio_id, no user_id)
□ Middleware: redirección a /onboarding si espacio no inicializado
□ Middleware: redirección a /dashboard si onboarding_completed = true y usuario va a /onboarding

FASE B — Wizard obligatorio
□ layout.tsx: layout de /onboarding (sin sidebar, sin bottom nav)
□ onboarding-wizard.tsx: gestión de estado con useReducer + navegación entre pantallas
□ stepper.tsx: milestone stepper (no numérico)
□ pantalla-bienvenida.tsx: con animación de 1.2s
□ pantalla-nombre.tsx: con feedback de checkmark
□ pais-selector.tsx: autocomplete con precarga
□ resumen-regional.tsx: cuadro de transparencia
□ pantalla-pais.tsx: integra ambos componentes anteriores
□ pantalla-frecuencia.tsx: selector de frecuencia
□ banco-selector.tsx: filtrado por country_code
□ pantalla-cuenta.tsx: selector de tipo + banco condicional
□ pantalla-saldo.tsx: input numérico + botón "Más tarde"
□ pantalla-transicion.tsx: animación de checkmarks secuenciales
□ Server Action guardarPasoOnboarding: validación Zod + escritura en Supabase
□ Server Action inicializarEspacio: crea el espacio en pantalla 2
□ Vitest: tests de guardarPasoOnboarding con montos en Dinero.js

FASE C — Dashboard inicial
□ mision-card.tsx: tarjeta de primera misión (leer motor de selección)
□ Estados vacíos: implementar copy definido en sección 4.2 para todas las secciones
□ primera-victoria.tsx: componente de celebración (checkmark animado)
□ Server Action registrarPrimeraVictoria: actualiza first_action_completed en espacios

FASE D — Sistema de banners y recomendaciones
□ banner-presupuesto.tsx: con cuatro elementos obligatorios
□ banner-meta.tsx: con cuatro elementos obligatorios
□ Lógica de máximo 2 banners simultáneos
□ Lógica de "Ahora no — 7 días" (dismissed_until)
□ Componente "¿Por qué esta recomendación?": modal con datos de la regla

FASE E — Componentes reutilizados (del plan original, reubicados)
□ fase-presupuesto.tsx: verificar que funciona fuera del wizard
□ fase-metas.tsx: verificar que funciona fuera del wizard

FASE F — QA y verificación final
□ Playwright E2E: flujo completo de onboarding (new user → dashboard → primera victoria)
□ Playwright E2E: reanudación tras cierre de navegador en cada pantalla
□ Playwright E2E: caso "sin conexión en pantalla 3"
□ Verificación de accesibilidad WCAG AA: contraste, teclado, lectores de pantalla
□ Verificación de prefers-reduced-motion: todas las animaciones
□ Vitest: motor de selección de primera misión (todos los casos de la tabla en sección 6.2)
□ QA manual: recorrer la lista de rechazo absoluto de sección 16, punto por punto
□ Métricas de analytics: verificar que los 14 eventos se disparan correctamente en Supabase
```

---

## 18. Criterio final de aceptación

El onboarding **no se considera terminado** cuando el código compila sin errores.

Se considera terminado únicamente cuando un usuario nuevo:
1. Comprende qué hace Koontar antes de salir del wizard.
2. Confía en que las recomendaciones que recibe explican su razonamiento.
3. Siente que construyó su propio espacio financiero, no que llenó un formulario del sistema.
4. Completa su primera acción financiera con éxito.
5. Tiene razones concretas para regresar a la aplicación al día siguiente.

Si cualquiera de estos cinco objetivos falla, el onboarding se revisa aunque técnicamente no existan errores. Esta evaluación se hace con una sesión de prueba de usuario real — no con lectura del código.

---

*Fin del documento.*

**Estado:** Implementation Plan v2.0 — Especificación ejecutable completa.
**Referencia cruzada obligatoria:** leer `principios-experiencia-koontar.md` y `documento-maestro-diseno.md` v0.4 antes de comenzar cualquier pantalla.
**Prohibido:** abrir opciones de diseño ya cerradas en este documento durante la implementación. Cualquier conflicto con el código base existente se resuelve citando la sección relevante de este documento, no renegociando la arquitectura.
