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

## Fuera de alcance (documentado, no se hace ahora)

- SMTP Gmail (bloqueado por App Password — ver A4).
- Apps nativas, precios en tiempo real, microservicios (regla del documento maestro §7.5).
- Rediseño total de marca o layout: se pule lo existente, no se reinventa.
