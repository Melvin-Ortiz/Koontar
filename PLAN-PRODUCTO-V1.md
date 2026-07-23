# Plan: Koontar v1.0 — de demo a producto terminado

> Documento de trabajo. Se ejecuta por fases; cada fase se verifica antes de
> pasar a la siguiente. Actualizado: 2026-07-22.

## Estado de partida

Cambios ya aplicados (sin commitear aún):
- Onboarding activado tras login/confirmación (antes redirigía siempre a /dashboard).
- Nombre real del usuario (user_metadata.nombre) en saludo y perfil.
- 6 migraciones aplicadas a producción (onboarding_v2 + subcategorías + 4 correctivas).
- Card "Salud financiera" corregida en 375px (texto desbordaba 462px/343px, gráfico invisible).
- TopBar móvil: logo Wordmark sin texto redundante.
- Formulario de movimiento abre en "Ingreso" (antes "Gasto").

## Fase A — Configuración Supabase Auth (producción)

| # | Tarea | Estado |
|---|-------|--------|
| A1 | Site URL: `http://localhost:3000` → `https://koontar.vercel.app` (causa del bug "confirmar correo me llevó a localhost") | Pendiente |
| A2 | Redirect URLs allowlist: `https://koontar.vercel.app/**` + `http://localhost:3000/**` (dev) | Pendiente |
| A3 | Plantillas de correo en español con marca Koontar: confirmación de registro, recuperación de contraseña, cambio de correo | Pendiente |
| A4 | SMTP con `info.koontar@gmail.com` | **Bloqueado**: requiere App Password de Gmail (verificación en 2 pasos). El usuario debe generarla en myaccount.google.com/apppasswords |

## Fase B — Página "Más" (llamada explícitamente incoherente)

| # | Tarea |
|---|-------|
| B1 | Descripciones de cards cortadas a mitad de palabra (Presupuesto, Reportes, Categorías): acortar copy para que quepa en 2 líneas |
| B2 | Revisar ítems muertos o sin función real (Notificaciones, Idioma, Centro de ayuda…): o funcionan, o se marcan "Próximamente", o se quitan |
| B3 | Coherencia visual: unificar el patrón (grid de cards vs listas con chevron) |

## Fase C — Auditoría exhaustiva multi-agente (toda la app)

Workflow paralelo: un agente auditor por área, leyendo página + componentes.
Cada agente busca: textos incoherentes o cortados, botones/enlaces muertos,
datos demo mostrados como reales, responsive roto (anchos fijos, sin wrap),
estados vacíos pobres, inconsistencias claro/oscuro, violaciones de las
reglas del proyecto (dinero en float, números mágicos).

Áreas: dashboard · transacciones/movimientos · presupuesto · metas ·
cuentas · deudas · patrimonio · inversiones · flujo · reportes · san ·
configuración + categorías · más · onboarding · auth (login/registro/recuperar) ·
layout compartido (shell, sidebar, topbar, bottom-nav, registrar-sheet).

## Fase D — Corrección de hallazgos

- Los hallazgos confirmados de la Fase C se corrigen por lotes de archivos
  disjuntos (sin pisar el trabajo entre lotes).
- Los hallazgos que impliquen decisión de producto sin respuesta obvia se
  listan al final para el usuario, no se inventan.

## Fase E — Verificación y entrega

| # | Tarea |
|---|-------|
| E1 | `npm run build` limpio |
| E2 | E2E smoke con Playwright a 375px y 1280px: registro→onboarding→dashboard→registrar movimiento→ver transacciones |
| E3 | Commits por fase lógica y push a `main` (deploy automático Vercel) |
| E4 | Verificar deploy de producción responde 200 y sin errores runtime en Vercel |

## Fase F — Aplicar presupuesto (plantillas porcentuales)

Implementado el motor de reparto real para "Aplicar presupuesto" (50/30/20,
70/20/10, 80/20, personalizada) que la auditoría de Fase C había dejado
documentado sin resolver: `src/lib/presupuesto-plantillas.ts` (motor puro,
testeado) + `src/lib/queries/presupuesto-plantillas.ts` (queries/acciones) +
previsualización editable en `fase-presupuesto.tsx`.

| # | Tarea | Estado |
|---|-------|--------|
| F1 | Motor de reparto (Necesidad/Deseo proporcional a historial + fondeo de metas por prioridad) con tests | Hecho |
| F2 | Migración `20260723183820_presupuesto_lineas_origen.sql` (columna `origen` en `presupuesto_lineas`) | Hecho — aplicada directamente a producción (conexión Postgres directa, registrada en `supabase_migrations.schema_migrations`; el CLI/MCP no tenía sesión autenticada en esta sesión) |
| F3 | UI de previsualización editable + wiring real en `banner-presupuesto.tsx` | Hecho |
| F4 | Prueba manual end-to-end contra un espacio de prueba desechable (creado y borrado en la misma corrida) | Hecho — reparto proporcional, cuadre exacto de centavos, persistencia con `origen`, fondeo real vía transferencia interna, saldos actualizados por trigger: todo verificado contra producción real |

**Hallazgos de datos/esquema encontrados y corregidos durante F4 (no por lectura de código, por la prueba real):**
- `plantillas_porcentuales`/`plantilla_porcentual_lineas` estaban **completamente vacías en producción** pese a que la migración `0017_seed_data` figuraba como aplicada (falló a medias, mismo patrón que otras migraciones de esta app). Sin esto, 50/30/20, 70/20/10 y 80/20 no tenían de dónde leer sus porcentajes. Sembrado directamente con el mismo SQL de `0017_seed_data.sql`.
- `bitacora_cambios.usuario_id` (FK a `auth.users`, sin `ON DELETE`) bloqueaba el paso final de `eliminarCuentaAction` — **borrar cualquier movimiento en producción actualiza `cuentas.saldo_actual`, que dispara el trigger de auditoría**, así que prácticamente cualquier usuario real con al menos un movimiento registrado no podía completar "eliminar cuenta" (fallaba en el borrado de la identidad de Auth, no en el paso que se había corregido antes en 9249364). Corregido con `20260723192627_bitacora_cambios_usuario_set_null.sql` (`ON DELETE SET NULL` — la bitácora sobrevive, solo se pierde la referencia al usuario ya borrado).

**Cross-referencias para trabajo futuro (dejadas explícitas a pedido del usuario):**
- El **CRUD de categorías/subcategorías** (pendiente, ver hallazgo de Fase C:
  "no existe UI para crear/editar/archivar categorías") va a interactuar
  directo con el mapeo categoría→macro-categoría (`categorias.macro_categoria`)
  que este motor de reparto asume ya poblado. Quien construya ese CRUD debe
  leer `src/lib/presupuesto-plantillas.ts` y esta sección antes de tocar ese
  campo — cambiar el mapeo sin avisar rompe silenciosamente el reparto de
  "aplicar presupuesto".
- El **excedente sin asignar** (dinero de un macro-grupo sin categorías
  mapeadas, o de Ahorro/Deuda sin metas activas que lo absorban) es una señal
  de alta calidad para un futuro **tip contextual de educación financiera**
  (documento maestro §5.18, Fase 3): el usuario que ve excedente repetidamente
  es, casi siempre, alguien a quien le falta mapear categorías o crear una
  meta. No implementado ahora (Fase 3, fuera de alcance de este turno) — el
  dato ya está disponible en `BorradorPresupuesto.excedenteSinAsignar` para
  cuando se construya.

## Fuera de alcance (documentado, no se hace ahora)

- SMTP Gmail (bloqueado por App Password — ver A4).
- Apps nativas, precios en tiempo real, microservicios (regla del documento maestro §7.5).
- Rediseño total de marca o layout: se pule lo existente, no se reinventa.
- Tips contextuales de educación financiera (§5.18) — ver Fase F, Fase 3 del documento maestro.
