# Koontar

Koontar es una app de finanzas personales pensada para República Dominicana: gastos, ingresos,
cuentas, tarjetas con fecha de corte, préstamos, SAN, metas, presupuesto del mes y patrimonio,
en pesos, dólares y cualquier otra moneda. Lee estados de cuenta, facturas y lo que le dictes,
lleva lo que te deben y tus viajes, y avisa antes de cada pago. Funciona en teléfono (Android e iOS), tablet y computadora (web) con el
mismo código, y deja registrar un gasto también sin conexión.

Un producto de Quisoft One. La versión web está en https://koontar.vercel.app.

## Estructura del monorepo

```text
apps/
  app/          App universal: Expo SDK 58 + Expo Router + react-native-web
    src/app/      Rutas (Expo Router)
    src/features/ Pantallas y flujos por área
    src/ui/       Catálogo cerrado de componentes, tema, gráficos, iconos, ilustraciones
    src/lib/      Sesión, datos, consultas, cola sin conexión, Supabase
  site/         Reservado para el sitio público (vacío por ahora)
packages/
  core/         Lógica pura en TypeScript: dinero exacto, fechas, deudas, plan (vitest)
  tokens/       Tokens de diseño: paletas, tipografía, espacios, radios (con pruebas de contraste)
supabase/
  migrations/   Esquema de la base: espacios, libro, plan, lecturas, avisos
  tests/        Pruebas SQL (aislamiento entre espacios, libro, lecturas)
scripts/
  guardas.mjs   Guardas de diseño y dinero sobre las pantallas
  functions/    Correos del banco (correo), notificaciones (notificar) y facturas en la DGII (dgii)
docs/           Decisiones, modelo de datos, sistema de diseño, ilustración
```

Los paquetes se enlazan con npm workspaces: la app importa `@koontar/core` y `@koontar/tokens`.

## Correrlo en local

Necesitas Node 22 o más reciente, y Docker para la base local de Supabase.

```bash
# 1. Dependencias (desde la raíz)
npm ci

# 2. Base de datos local: aplica supabase/migrations
npx supabase start
npx supabase status   # muestra la URL de la API y la clave publicable

# 3. Variables de la app
cp apps/app/.env.example apps/app/.env
# Completa EXPO_PUBLIC_SUPABASE_URL (http://127.0.0.1:54321 en local)
# y EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY con lo que mostró `supabase status`.

# 4. La app en el navegador
npm run web           # equivale a `expo start --web` en apps/app
```

Otras formas de abrirla:

| Comando                                   | Qué hace                                                           |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `npm run app`                             | Servidor de Expo para abrir en Expo Go o en un build de desarrollo |
| `npm run android --workspace apps/app`    | Build nativo de Android                                            |
| `npm run ios --workspace apps/app`        | Build nativo de iOS (en macOS)                                     |
| `npm run export:web --workspace apps/app` | Exporta la web estática a `apps/app/dist-web`                      |

## Pruebas

| Comando                | Qué revisa                                                                |
| ---------------------- | ------------------------------------------------------------------------- |
| `npm run typecheck`    | Tipos de `core`, `tokens` y la app                                        |
| `npm run lint`         | ESLint de la app (configuración de Expo + Prettier)                       |
| `npm run format:check` | Formato con Prettier                                                      |
| `npm test`             | Pruebas de lógica con vitest (`packages/*` y `apps/app/src/**/*.test.ts`) |
| `npm run guardas`      | Colores sueltos, degradados, emoji y otras reglas del diseño              |
| `npm run test:sql`     | Pruebas SQL contra un Postgres 16 desechable                              |

`npm run test:sql` usa las variables estándar de Postgres (`PGHOST`, `PGUSER`, `PGPASSWORD`,
`PGPORT`). Crea y borra la base `koontar_test`. Por ejemplo, con la base de `supabase start`:

```bash
PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGPASSWORD=postgres npm run test:sql
```

La integración continua (`.github/workflows/ci.yml`) corre todo esto en cada push y pull request
a `main` y `rediseno`.

## Reglas clave

- **El dinero nunca pasa por float.** En la base es `numeric`; por la red viaja como texto
  decimal (`"1250.50"`); en la app se suma y se compara en centavos con `bigint` usando
  `@koontar/core`. Solo se formatea al dibujar.
- **Todas las escrituras de dinero van por RPC.** Las tablas de dinero no tienen permiso de
  escritura para `authenticated`; solo las funciones del servidor (`registrar_movimiento`,
  `crear_cuenta`, `mover_meta`, ...) escriben, en una transacción.
- **Las escrituras son idempotentes.** Cada envío lleva un `solicitud_id`; repetirlo (doble toque,
  cola sin conexión) devuelve lo ya creado en vez de duplicarlo.
- **RLS por espacio.** Todo dato del usuario cuelga de un espacio y solo lo ven sus miembros. Las
  claves foráneas llevan el espacio, así una fila nunca apunta a otro espacio.
- **Diseño sin colores sueltos.** Ninguna pantalla escribe un color, un degradado o un emoji: todo
  sale de `@koontar/tokens` y de los componentes de `apps/app/src/ui`. `npm run guardas` lo vigila.

Más detalle en [docs/decisiones.md](docs/decisiones.md),
[docs/modelo-de-datos.md](docs/modelo-de-datos.md),
[docs/sistema-de-diseno.md](docs/sistema-de-diseno.md) e
[docs/ilustracion.md](docs/ilustracion.md). Lo que falta para
abrirla al público está en [docs/lanzamiento.md](docs/lanzamiento.md). Para colaborar, lee [CONTRIBUTING.md](CONTRIBUTING.md);
para reportar un problema de seguridad, [SECURITY.md](SECURITY.md).

## Publicación web

`vercel.json` exporta la web de Expo (`apps/app/dist-web`) y sirve todas las rutas desde
`index.html`, porque la app web se exporta como una sola página.

© 2026 Quisoft One. Todos los derechos reservados.
