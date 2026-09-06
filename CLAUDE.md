# Sistema de Finanzas Personales — memoria del proyecto

## Qué es
Sistema web de gestión de finanzas personales, mobile-first, 100% configurable/parametrizable. Sirve a principiantes y a usuarios avanzados con un mismo motor (Modo Simple / Modo Avanzado), nunca dos productos ni dos interfaces paralelas.

## Fuente de verdad
`documento-maestro-diseno.md` en la raíz del repo. Fase 1 (investigación, con fórmulas exactas de cada módulo) y Fase 2 (arquitectura y stack) están completas ahí. Ante cualquier duda de negocio, fórmula o decisión de arquitectura, se lee ese documento antes de asumir o de preguntar.

## Historial de diseño
`DESIGN-produccion-v2.md` (24 ago 2026) documenta la última fase: transacciones
programadas, adjuntos, motor de alertas, las tres decisiones que había que tomar
y siete fallos que no se ven leyendo código. Antes de rehacer algo de esos
módulos, leerlo: casi todo lo que parece una omisión está ahí explicado como
decisión. `DESIGN-produccion-v1.md` cubre la fase anterior (PWA e integridad).

## Stack
Lo que está REALMENTE instalado (verificado contra `package.json`, 5 sep 2026):
Next.js 16 (App Router, TypeScript) + Vercel · Supabase (Postgres, Auth, Storage, Edge Functions, pg_cron) · Tailwind v4 + Base UI · Recharts · React Hook Form + Zod · Dinero.js v2 · Serwist (PWA) · Vitest + Playwright.

**Declarado en la Fase 2 y NO instalado, a propósito:** Drizzle ORM y Tremor.
La capa de lectura (`src/lib/queries/*`) usa el cliente de Supabase con casts a
texto para el dinero, y las queries que no le caben viven en SQL como funciones
o vistas — que es donde deben estar. Los gráficos se construyen con Recharts
directamente. Si alguna de las dos hace falta algún día, se instala entonces con
un motivo escrito; no están "pendientes".

## Reglas que no se rompen
- El dinero nunca pasa por `number`/`float` de JS. Siempre Dinero.js en código, siempre `NUMERIC` en Postgres.
- 5 tipos de movimiento: ingreso, gasto, transferencia interna, pago de deuda (interés≠capital), ajuste. Una transferencia interna nunca es un gasto.
- RLS desde la primera tabla, vía `espacio_id` (no `user_id` suelto).
- Soft delete universal — nunca `DELETE`, todo registro lleva estado.
- Cero números mágicos en código — todo umbral, tasa o plazo es parámetro configurable.
- Un motor de presupuesto, no cinco — las metodologías (ZBB, 50/30/20, Kakeibo, etc.) son configuraciones o vistas del mismo motor.
- Modo Simple/Avanzado es un componente con densidad variable, no dos interfaces.
- Toda fórmula financiera (amortización, KPIs, metas) lleva test en Vitest con los ejemplos numéricos del documento como fixture.

## Qué NO construir todavía
Sin microservicios, sin colas de mensajes, sin app nativa, sin APIs de precios en tiempo real, sin Prisma u ORM pesado obligatorio. Ver sección 7.5 del documento maestro si aparece la tentación.

## Estilo de trabajo
Incrementos verificables, no corridas silenciosas largas. Si el documento maestro choca con una "mejor práctica" genérica, gana el documento. Ante ambigüedad real, preguntar con una opción concreta sugerida, no con una pregunta abierta.

## Secretos
Todos los del despacho viven en **Supabase Vault**, no en los secretos de Edge
Function: aquellos solo se escriben con el CLI autenticado o desde el panel, y
eso obligaba a copiar una clave privada a mano. En Vault se escriben por la
conexión de Postgres con los dos scripts de arriba, y `fn_secreto_despacho`
(lista blanca, solo `service_role`) es lo que la Edge Function usa para leerlos.
`npm run qa:despacho` dice qué eslabón falta en cada momento.

## Proyecto Supabase
Proyecto de producción: **Koontar** (`mecrhqjggybmwmmvrjkl`, Ohio us-east-2), ya linkeado con el CLI. Credenciales en `.env.local` (gitignorado).

## Comandos
- `npx supabase start` — levanta Postgres local (requiere Docker Desktop).
- `npx supabase db reset` — aplica todas las migraciones de `supabase/migrations/` + seed desde cero, contra la base **local**.
- `npx supabase db push` — aplica migraciones nuevas contra el proyecto remoto ya linkeado (Koontar). El historial local/remoto está sincronizado — no reintenta las 17 ya aplicadas.
- `npx supabase migration new <nombre>` — crea el siguiente archivo de migración numerado.
- `npx supabase migration list` — compara historial local vs remoto.
- `npm run dev` — levanta el cliente Next.js (Turbopack) en http://localhost:3000.
- `npm run build` — build de producción (corre TypeScript; debe pasar limpio antes de commitear).
- `npm run lint` — ESLint.
- `npm test` — Vitest (fórmulas puras).
- `npm run test:e2e` — Playwright en 320/375/768/1280, en paralelo.
- `npm run qa:todo` — verificación contra la base REAL (alertas, recurrentes, adjuntos, CRUD, despacho).
- `npm run qa:despacho` — los cuatro eslabones de la cadena de notificaciones, uno por uno, diciendo cuál falta. Existe porque el trabajo de pg_cron reporta `succeeded` sin hacer nada cuando faltan los secretos.
- `npm run qa:migraciones` — corre las migraciones pendientes en una transacción y la **revierte**; valida que compilan contra el esquema real sin cambiar nada. Añadir `--aplicar` para confirmarlas.
- `npm run qa:limpiar` — barre las identidades de prueba (`@koontar.test`).

### Permisos de Postgres: dos trampas que dejan agujeros en verde
- **`create function` concede `execute` a `PUBLIC`.** Una función nueva queda
  publicada como RPC de PostgREST para `anon` y `authenticated` sin que nadie lo
  escriba. Hay que revocarlo activamente; lo que falta no aparece en el diff.
- **`revoke ... from anon` NO quita lo que `PUBLIC` concede.** `PUBLIC` no es un
  rol al que `anon` pertenezca: es un privilegio implícito que se resta aparte.
  La sentencia corre sin error y no cierra nada. Lo correcto es
  `revoke ... from public, anon` seguido de `grant ... to authenticated` — sin
  ese `grant`, revocar `PUBLIC` deja sin permiso al rol que sí lo necesita y
  rompe la aplicación.
- **Una guarda dentro de `if auth.uid() is not null` no guarda de `anon`**, que
  es justo el rol que nunca ha demostrado ser nadie. Ese patrón dejó abiertas
  tres funciones hasta el 6 sep (ver `PENDIENTES.md`). `npm run qa:rls` lo
  vigila ahora con una regla sin matices.

### Dos trampas de entorno que cuestan una tarde
- **`DATABASE_URL` solo resuelve por IPv6.** El host `db.<ref>.supabase.co` no tiene A record en el plan free: desde una red sin IPv6 todos los scripts de QA mueren con `ETIMEDOUT` sin explicar nada. `conectarPg()` cae solo al pooler (`aws-1-us-east-2.pooler.supabase.com:5432`, modo sesión). Si el proyecto cambia de región, definir `SUPABASE_POOLER_HOST`.
- **Los E2E reutilizan el servidor que ya escuche en el puerto.** Si otra app ocupa el 3000, la suíte corre entera contra ELLA. `global-setup` lo detecta comprobando el `short_name` del manifest y falla explícitamente; para levantar en otro puerto: `npx next start --port 3100` + `E2E_BASE_URL=http://localhost:3100 npm run test:e2e`. Y matar el servidor viejo antes de reconstruir: un `next start` con el `.next` reescrito debajo sirve chunks que ya no existen ("Loading chunk failed").

## Estructura del cliente (Fase 4)
`src/app/(app)/` — rutas del MVP (dashboard, presupuesto, metas, cuentas, movimientos, transacciones/programadas, alertas) bajo un shell compartido. `src/components/ui/` primitivos, `src/components/layout/` navegación, resto por módulo. `src/lib/` utils, formato de dinero (display), cliente Supabase, `types.ts` (tipos de dominio de la interfaz) y `metas-catalogo.ts` (catálogos estáticos de presentación). Sistema de diseño en `src/app/globals.css` (OKLCH, tema claro/oscuro). Modo Simple/Avanzado en `src/components/providers/density-provider.tsx`.

`demo-data.ts` ya no existe: todas las pantallas leen de Supabase. Sus tipos viven en `types.ts` y sus dos catálogos en `metas-catalogo.ts`. No reintroducirlo.

## Trabajos programados (pg_cron)
`fn_purgar_papelera` (03:15 UTC), `fn_generar_recurrentes_programado` (03:05), `fn_evaluar_alertas` (07:30) y `fn_despachar_alertas` (07:45). La aritmética de recurrencia vive en SQL (`fn_sumar_periodo`) y NO se reimplementa en TypeScript — el calendario consulta `fn_proximas_ocurrencias`.

## Comandos añadidos
- `node scripts/secretos-a-vault.cjs` — guarda en Supabase Vault los secretos del despacho (service_role, URL, y Resend cuando exista). Los lee de `.env.local` y no los imprime.
- `node scripts/vapid-a-vault.cjs` — genera el par VAPID y lo guarda en Vault (una sola vez). La privada nunca se imprime; la pública va sola a `.env.local`. Regenerar invalida TODAS las suscripciones push, por eso exige `--rotar`.
- `node scripts/generar-vapid.mjs` — variante que imprime las claves para pegarlas a mano. Solo si hace falta ponerlas en un sitio que no sea Vault.
- `node scripts/optimizar-logos.mjs` — deriva `public/*.webp` desde `Branding/`.
- `node scripts/capturar-screenshots.mjs` — capturas del manifest/tiendas (requiere `npm start`).
