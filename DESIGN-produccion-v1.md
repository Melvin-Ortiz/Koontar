# Design: Koontar 1.0 — cierre a producto terminado

> Producido por el skill `brainstorming` antes de tocar código.
> Fecha: 2026-08-23. Estado de partida verificado **contra la base de datos y el
> código reales**, no contra `PENDIENTES.md` (que estaba desactualizado: daba
> por pendientes papelera, reapertura de periodo y conciliación, que ya existen).

---

## 0. Estado de partida — medido, no asumido

| Señal | Medición | Veredicto |
|---|---|---|
| `npm run build` | 27 rutas, sin errores | ✅ |
| `npm test` | 93 tests / 10 archivos, todos pasan | ✅ |
| Tablas en `public` | 47 (41 tablas + 6 vistas) | ✅ |
| Migraciones aplicadas | 35 | ✅ |
| Tablas sin RLS | **0** | ✅ |
| Tablas con RLS sin policy | **0** | ✅ |
| Policies de `DELETE` | **0** (soft delete universal se respeta) | ✅ |
| Columnas de dinero fuera de `NUMERIC` | **0** (los 10 candidatos del grep son fechas, jsonb, enteros, uuid, bool, enum) | ✅ |
| Catálogos globales sembrados | 96 plantillas cat., 15 KPIs, 14 parámetros, 3 plantillas %, 17 bancos, 3 monedas, 62 etiquetas | ✅ |
| **FK sin índice** | **39** | ❌ |
| **Funciones `SECURITY DEFINER` sin `search_path`** | **2** | ❌ |
| **Estadísticas del planner** | `n_live_tup = 0` en todas las tablas tras el restore | ❌ |
| **`tasas_cambio`** | **0 filas** — multimoneda sin tasas | ❌ |
| **PWA** | **0 archivos** (sin manifest, sin SW, sin Serwist, sin iconos) | ❌ |
| **Tests E2E** | **0** (Playwright recién instalado en esta sesión) | ❌ |
| Ítems "Próximamente" en UI | 5 (Recordatorios, Exportar datos, Notificaciones, Idioma, ROI/CAGR) | ❌ |
| `demo-data.ts` | 12 imports `import type` + 3 imports de valor | ⚠️ |

---

## 1. Problema y Contexto

### Qué estamos construyendo
Llevar Koontar de "aplicación que funciona" a **producto terminado**: sin
funcionalidad declarada pero no construida, sin pantalla que muestre datos que
no calcula, sin flujo CRUD sin verificar contra la base real, instalable como
app en cualquier teléfono, y con el responsive correcto en cada página y cada
modal.

### Por qué ahora
El motor financiero y el esquema están completos y correctos (RLS impecable,
disciplina de dinero impecable, 93 tests verdes). Lo que falta ya no es
arquitectura: es **cierre**. Cada hueco restante es visible para el usuario
final — un botón que dice "Próximamente", una app que no se puede instalar, un
índice faltante que se notará al primer usuario con 2.000 movimientos.

### Para quién
Usuario final dominicano, mobile-first, en teléfonos de gama variada (Android
y iOS), con conexión intermitente. Constraint dominante: **la pantalla de 320px
existe y debe funcionar**, igual que la de 1280px.

### Scope

**Incluye:**
- Salud de BD: los 39 índices de FK, `search_path` en las 2 funciones, `ANALYZE`,
  siembra de `tasas_cambio`.
- PWA completa: Serwist + manifest + iconos maskable + splash iOS + shell
  offline + prompt de instalación.
- Arnés E2E con Playwright y usuario desechable auto-limpiado.
- Verificación CRUD real, módulo por módulo, contra la BD de producción usando
  espacios desechables.
- Auditoría responsive de **cada** ruta y **cada** modal a 320/375/768/1280.
- Resolución de los 5 ítems "Próximamente": construir o retirar, nunca dejar el
  cartel.
- Transacciones programadas/recurrentes y adjuntos vía Storage (hoy solo
  existen como tipos en `demo-data.ts`).

**Explícitamente NO incluye:**
- SMTP propio / dominio (bloqueado por decisión externa, ver `PENDIENTES.md`).
- Apps nativas, microservicios, precios en tiempo real (regla §7.5 del maestro).
- Rediseño de marca: se pule lo existente.

---

## 2. Exploración de Alternativas

La decisión estructural de este trabajo es **cómo verificar**, porque de eso
depende que "terminado" signifique algo.

### Opción A: Verificación por lectura de código
Auditar leyendo cada archivo y razonando sobre corrección.

**Ventajas:** rápido, sin riesgo sobre datos, sin infraestructura.
**Desventajas:** no detecta nada de lo que realmente rompe. La historia de este
repo lo demuestra: `0017_seed_data` figuraba aplicada y estaba **vacía**;
`ejecutarCierreAction` apuntaba a una tabla inexistente y compilaba; el FK de
`bitacora_cambios` bloqueaba "eliminar cuenta" y nadie lo vio leyendo.
**Tradeoff:** barato y ciego. Rechazada.

### Opción B: Tests unitarios exhaustivos (Vitest) sin tocar la BD
Cubrir cada motor puro con más fixtures.

**Ventajas:** determinista, rápido, sin efectos.
**Desventajas:** los motores puros **ya están testeados** (93 tests). Los fallos
reales del proyecto vivieron todos en el borde: triggers, RLS, FKs, seeds. Y el
propio `CLAUDE.md` prohíbe reimplementar en TS lógica que vive en SQL — así que
un test unitario de reversión de saldos sería exactamente la "lógica paralela"
vetada.
**Tradeoff:** refuerza lo que ya es sólido e ignora lo que falla. Rechazada como
estrategia principal (se usa como complemento).

### Opción C (elegida): Verificación end-to-end contra la BD real con espacios desechables
Cada prueba crea su propio usuario + espacio, ejecuta el flujo completo
(incluidos los destructivos), afirma sobre el estado resultante **leído de la
base**, y se borra a sí misma. Complementada con Playwright para lo visual y
Vitest para lo puramente aritmético.

**Ventajas:**
- Ejercita triggers, RLS, constraints y FKs — exactamente donde este proyecto ha
  fallado siempre.
- Es el método que ya funcionó: la Fase F encontró por esta vía dos bugs que
  ninguna lectura había detectado.
- Permite probar "eliminar cuenta" de verdad, que es imposible de simular.

**Desventajas:**
- Corre contra la base de producción.
- Más lento, y un fallo a mitad puede dejar basura.

**Mitigación de desventajas:**
- **Aislamiento por construcción:** todo dato de prueba nace bajo un
  `espacio_id` propio. La RLS del proyecto está verificada al 100% (0 tablas sin
  policy), así que el aislamiento no es una promesa: es una garantía del motor.
- **Limpieza idempotente:** cada usuario de prueba se crea con email
  `qa+<timestamp>@koontar.test`. Un barrido final borra todo lo que empareje ese
  patrón, corra o no corra el `finally` de cada test.
- **Ningún dato real en riesgo:** los 2 usuarios existentes y sus 2 espacios
  nunca se tocan; sus IDs se registran antes de empezar y se re-verifican al
  final como invariante.

---

## 3. Arquitectura

### Diagrama del arnés de verificación

```
┌──────────────────────────────────────────────────────┐
│  scripts/qa/  (no se despliega, no entra al bundle)  │
└───────────────────────┬──────────────────────────────┘
                        │
        ┌───────────────┼───────────────┐
        │               │               │
┌───────▼──────┐ ┌──────▼───────┐ ┌─────▼─────────┐
│  harness.ts  │ │  crud/*.ts   │ │  e2e/*.spec   │
│              │ │              │ │  (Playwright) │
│ crearUsuario │ │ un archivo   │ │ responsive +  │
│ crearEspacio │ │ por módulo:  │ │ flujos de UI  │
│ limpiar()    │ │ cuentas,     │ │ 320/375/768/  │
│ invariantes  │ │ movimientos, │ │ 1280          │
└───────┬──────┘ │ metas, ...   │ └─────┬─────────┘
        │        └──────┬───────┘       │
        └───────────────┼───────────────┘
                        │
              ┌─────────▼──────────┐
              │  Supabase Koontar  │
              │  (service_role     │
              │   solo en scripts) │
              └────────────────────┘
```

### Límites de módulo

- **`scripts/qa/harness.ts`** — única pieza autorizada a usar `service_role`.
  Responsable de crear/destruir identidades y de afirmar los invariantes de
  seguridad. Nunca contiene lógica de negocio.
- **`scripts/qa/crud/<modulo>.ts`** — un archivo por módulo. Ejercita las
  Server Actions **reales** de la app (no SQL directo), porque el objetivo es
  verificar el camino que recorre el usuario, no el que imagina el test.
- **`e2e/*.spec.ts`** — Playwright. Solo interfaz: responsive, estados vacíos,
  navegación, modales. No afirma sobre aritmética financiera (eso es Vitest).
- **`src/`** — no se modifica para acomodar tests. Si un test necesita un
  `data-testid`, se agrega; si necesita exportar lógica interna, es señal de que
  la lógica está mal ubicada y se corrige de verdad.

### Contratos de comunicación
Los scripts QA llaman Server Actions vía import directo, con la sesión del
usuario de prueba inyectada. La lectura de verificación se hace **por SQL
directo**, no por la misma capa de queries que se está probando — de otro modo
un bug en la capa de lectura se auto-confirmaría.

### Dependencias externas
- `@playwright/test` ^1.x — E2E y responsive. Ya instalado (Chromium 151).
- `@serwist/next` + `serwist` — service worker. Exigido por `CLAUDE.md` (stack).
- `pg` ^8.22 — verificación por SQL directo. Ya presente.

---

## 4. Contrato de Datos

### Inputs (del arnés)
```
email:    `qa+<epoch>@koontar.test`  — patrón reservado, nunca un dominio real
password: generada, 32 chars
espacio:  uno por corrida, nombre `QA <epoch>`
```

### Outputs
```
reporte: { modulo, operacion, esperado, obtenido, veredicto }[]
estado:  "verde" | "rojo"   — rojo si algún invariante falla
```

### Invariantes (nunca cambian, se afirman antes y después de cada corrida)
1. Los espacios preexistentes (`bd3958b4…`, `980f9f80…`) siguen existiendo y con
   el mismo conteo de filas en todas sus tablas hijas.
2. `auth.users` no contiene ningún `@koontar.test` al terminar.
3. Ninguna tabla queda sin RLS ni sin policy.
4. Ninguna columna de dinero deja de ser `NUMERIC`.
5. No existe policy de `DELETE` en tablas de dominio (soft delete universal).

### Transiciones de estado verificadas
```
movimiento:  activo → anulado           OK
             anulado → activo           NO (se registra uno nuevo)
             cambio de `tipo`           NO (por diseño)
             cualquier cambio en periodo cerrado  NO (trigger lo bloquea)

periodo:     abierto → cerrado          OK
             cerrado → reabierto        OK (versionado)
             reabierto → cerrado        OK (recierre versionado)

cuenta usuario: activa → eliminada      OK, irreversible, borra identidad Auth
```

---

## 5. Riesgos

| Riesgo | Prob. | Impacto | Mitigación | Plan B |
|---|---|---|---|---|
| Un test destructivo toca datos reales | Baja | **Crítico** | Aislamiento por `espacio_id` + RLS verificada al 100% + invariante 1 afirmado antes/después | Los 2 espacios reales tienen 0 movimientos hoy; se snapshotean sus conteos al inicio y se comparan al final. Si difieren, corte inmediato. |
| Basura QA acumulada en producción | Media | Menor | Patrón de email reservado + barrido final independiente del `finally` | Barrido manual por patrón, idempotente, ejecutable en cualquier momento |
| Crear 39 índices degrada escrituras | Baja | Menor | Son todos índices de FK sobre tablas con <200 filas; el costo de escritura es irrelevante frente al scan que evitan | Cada índice es reversible con un `DROP INDEX` |
| `ANALYZE` bloquea la base | Muy baja | Menor | `ANALYZE` toma un lock débil y la base tiene 0 tráfico real | Ejecutar tabla por tabla |
| El SW de la PWA sirve HTML rancio | Media | **Mayor** | `NetworkFirst` para navegación y rutas de datos; precache **solo** de assets estáticos versionados; nunca cachear respuestas autenticadas | `skipWaiting` + `clientsClaim` y versión en el nombre del caché para forzar rotación |
| El SW cachea datos financieros de un usuario y otro los ve | Baja | **Crítico** | Prohibido cachear cualquier respuesta con `Authorization`/cookie de sesión; el SW solo toca `/_next/static`, iconos y fuentes | Si hay duda, `NetworkOnly` para todo lo que no sea `/_next/static` |
| Cambiar `search_path` rompe las 2 funciones | Baja | Mayor | Se fija a `public, pg_temp` y se re-ejecuta el onboarding completo en un espacio desechable antes de dar por bueno | Revertir a la definición previa (guardada) |
| Correr horas sin supervisión y romper `main` | Media | Mayor | Rama de trabajo, no `main`. Build + tests verdes antes de cada commit. | `git reset` a `main`, que queda intacto |

---

## 6. Plan de Verificación

### Antes de código
- [x] Alternativas de estrategia de verificación evaluadas (A, B, C)
- [x] Problema definido sobre mediciones, no sobre `PENDIENTES.md`
- [x] Riesgos identificados, con el de fuga de datos en el SW explicitado
- [x] Contrato de datos e invariantes escritos

### Durante la implementación
- [ ] Cada corrección de BD entra como migración numerada, nunca como SQL suelto
- [ ] Ningún `service_role` fuera de `scripts/qa/` y `src/lib/supabase/admin.ts`
- [ ] El SW no cachea nada autenticado
- [ ] Ningún ítem "Próximamente" sobrevive: se construye o se retira

### Después
- [ ] `npm run build` limpio
- [ ] `npm test` verde (incluye los tests nuevos)
- [ ] `npm run lint` limpio
- [ ] Suite CRUD verde módulo por módulo
- [ ] Suite responsive verde en 320/375/768/1280
- [ ] Los 5 invariantes se cumplen al terminar
- [ ] Lighthouse PWA: instalable

---

## Orden de ejecución

1. **BD** (bloquea todo lo demás: los tests corren contra ella)
2. **Arnés QA** (bloquea la verificación CRUD)
3. **CRUD módulo por módulo** — corregir lo que aparezca
4. **PWA**
5. **Responsive por página y modal**
6. **Ítems muertos**
7. **Verificación final y entrega**

---

## Notas y pendientes de decisión

- **`tasas_cambio` vacía:** el sistema asume DOP como base. Sembrar tasas
  requiere una fuente; sin API de precios en tiempo real (vetada por §7.5), la
  tasa debe ser **un parámetro editable por el usuario**, no un valor
  descargado. Se construye así.
- **Transacciones programadas:** no existe tabla. Es la única pieza de este
  trabajo que necesita esquema nuevo, y por tanto la de mayor riesgo. Se diseña
  como "plantilla recurrente" (§5.1.3 del maestro), nunca como booleano en
  `movimientos`.
- **`demo-data.ts`:** 12 de los 15 imports son `import type`. El trabajo real es
  mover esos tipos a `src/lib/types.ts` y decidir el destino de
  `galeriaImagenesBase` y `categoriasMeta` (hoy catálogos estáticos legítimos,
  mal ubicados).
