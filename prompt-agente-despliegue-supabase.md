# Prompt para el agente que despliega las Edge Functions

> Cópialo entero. Está escrito para un agente que **no ha visto** este proyecto
> ni la conversación en la que se preparó todo lo demás.

---

## Quién eres y qué vas a hacer

Trabajas en `c:\Users\cyser\Downloads\Koontar`, un sistema de finanzas
personales en Next.js 16 + Supabase, ya en producción en Vercel.

**Tu tarea es una sola: desplegar dos Edge Functions de Supabase y demostrar que
funcionan.** Nada más. No refactorices, no "mejores de paso", no toques
funcionalidad. Es el último eslabón que impide que las notificaciones lleguen al
teléfono de los usuarios.

Lee `CLAUDE.md` (se carga solo) y la sección **"Estado al 5 sep 2026"** de
`PENDIENTES.md` antes de ejecutar nada.

---

## Lo que YA está hecho — no lo rehagas

| Pieza | Estado |
|---|---|
| Código de las dos funciones | Escrito y en `main`: `supabase/functions/despachar-alertas/` y `supabase/functions/purgar-adjuntos/` |
| Secretos en Supabase Vault | `service_role_key`, `url_proyecto` y el **par VAPID** ya están dentro |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` en Vercel | Añadida a Production y Preview, y ya desplegada |
| Trabajos de `pg_cron` | Los 5 activos, incluido `fn_despachar_alertas` a las 07:45 UTC |
| Proyecto enlazado con el CLI | Sí — `mecrhqjggybmwmmvrjkl` (Koontar, Ohio `us-east-2`) |

**El único eslabón que falta es el despliegue.** `npm run qa:despacho` lo dice
en cada corrida: hoy van **4 de 7**.

---

## Paso 1 — Autenticar el CLI

El CLI de esta máquina **no tiene sesión**. Compruébalo tú primero, no te fíes
de esta frase:

```bash
npx supabase projects list
```

Si responde `LegacyPlatformAuthRequiredError`, tienes dos vías. **Pregunta al
usuario cuál prefiere antes de hacer nada** — la segunda implica una credencial
con mucho alcance:

**A) Login por navegador (preferida, no genera credenciales nuevas).**

```bash
npx supabase login --no-browser
```

Imprime una URL y un código de verificación. **Pásale la URL al usuario**, que
la abre en su Chrome —donde ya tiene sesión de Supabase—, comprueba que el
código coincide y aprueba. El CLI recibe el token solo. El navegador y el CLI
no tienen que ser el mismo proceso.

**B) Personal Access Token.** El usuario lo genera en
https://supabase.com/dashboard/account/tokens y lo pone en `.env.local` como
`SUPABASE_ACCESS_TOKEN=sbp_…`. Ojo: **el CLI no lee `.env.local`**, así que hay
que exportarlo:

```bash
export SUPABASE_ACCESS_TOKEN=$(grep ^SUPABASE_ACCESS_TOKEN .env.local | cut -d= -f2-)
```

> Si se usa esta vía, dile al usuario en tu informe que **el token es de cuenta,
> no de proyecto** —no se puede acotar a Koontar— y que **lo revoque** en esa
> misma página al terminar.

---

## Paso 2 — Desplegar

```bash
npx supabase functions deploy despachar-alertas --use-api
npx supabase functions deploy purgar-adjuntos   --use-api
```

**`--use-api` empaqueta en el servidor: NO hace falta Docker.** Está verificado
en esta máquina con el CLI 2.116.0. Si alguna nota vieja te dice que arranques
Docker Desktop, está desactualizada.

`supabase/functions/despachar-alertas/index.ts` tiene **7 errores de tipos
preexistentes** en el código de cifrado (`Uint8Array<ArrayBufferLike>` vs
`BufferSource`, de un cambio de TypeScript 5.7). **No bloquean el despliegue y
no los arregles.** `tsconfig` excluye `supabase/functions` a propósito;
reescribir criptografía que funciona para contentar a un chequeo que nunca se ha
corrido es mal negocio. Si el despliegue falla por otra cosa, eso sí repórtalo.

---

## Paso 3 — Verificar. Esta es la parte que importa

**La regla de esta casa: los fallos más graves devuelven verde.** Un 307 es un
HTTP válido; un cron que sale por `raise notice` reporta `succeeded`; un
`storage.remove()` denegado por RLS devuelve `error: null`; un `update` de
PostgREST filtrado por RLS a cero filas también. **Nunca compruebes un código de
retorno: comprueba el efecto observable.**

```bash
npm run qa:despacho
```

Debe pasar de **4 de 7** a **6 de 7**. El único que seguirá pendiente es el 5/5
(correo transaccional), que depende de comprar un dominio y no es tu tarea.

Luego, y por separado:

```bash
npm run qa:todo      # 6 scripts contra la base REAL. Debe salir con exit 0
```

### Lo que sí puedes demostrar

- **`purgar-adjuntos` de verdad borra bytes.** `npm run qa:adjuntos` sube un
  PNG real, lo anula y comprueba que **ya no está en el bucket** — no que la
  llamada no diera error. Ese es el listón.
- **`despachar-alertas` está viva:** un `POST` a su URL debe dejar de devolver
  404. `scripts/qa/verificar-despacho.cjs` ya distingue "desplegada" de
  "función inventada"; léelo antes de improvisar tu propia comprobación.
- **La cadena está cableada:** tras el despliegue, invocar
  `fn_despachar_alertas()` no debe salir por el `raise notice` de "faltan los
  secretos".

### Lo que NO puedes demostrar tú solo, y hay que decirlo

**Que una notificación llega a un teléfono real.** Eso necesita una suscripción
push de un navegador de verdad; un endpoint inventado no prueba nada y marcará
la suscripción como fallida. En tu informe **dilo explícitamente** y pídele al
usuario el paso final: entrar a la app en su móvil, activar las notificaciones
en `/alertas`, y esperar al cron de las 07:45 UTC o forzar
`select fn_despachar_alertas();`.

No declares "las notificaciones funcionan" si solo has probado que la función
responde. Es exactamente el error que este proyecto lleva tres fases corrigiendo.

---

## Lo que NO debes tocar

1. **No regeneres las claves VAPID.** `node scripts/vapid-a-vault.cjs --rotar`
   **invalida TODAS las suscripciones push existentes**. Las claves ya están en
   Vault. El flag existe para que nadie las rote sin querer; no lo uses.
2. **No toques `src/app/onboarding/**` ni `e2e/onboarding.spec.ts`.**
3. **No cambies el código de las funciones.** Tu tarea es desplegarlas.
4. **No hagas `git push`** sin pedirlo. `main` está sincronizado con el remoto y
   cada push dispara un despliegue en Vercel.

---

## Tres trampas del entorno que cuestan una tarde

1. **`DATABASE_URL` solo resuelve por IPv6.** El host `db.<ref>.supabase.co` no
   tiene registro A en el plan free: desde una red sin IPv6, todos los scripts
   de QA mueren con `ETIMEDOUT` sin explicar nada. `conectarPg()` ya cae solo al
   pooler (`aws-1-us-east-2.pooler.supabase.com:5432`, modo sesión).
2. **No corras ningún `qa:*` a la vez que la suite E2E.** `limpiarResiduos`
   barre por dominio `@koontar.test` y borra las identidades vivas de la suite
   en curso. Son secuenciales, no paralelos.
3. **`deno check` sobre las Edge Functions** necesita un `deno.json` con
   `{"nodeModulesDir":"auto"}` o falla resolviendo `npm:@supabase/realtime-js`.
   No hace falta para desplegar.

---

## El informe que tienes que devolver

En **español**, en este orden, y sin adornos:

1. **Qué hiciste**, comando a comando, con la salida relevante recortada.
2. **Estado de `qa:despacho`**: la tabla de los 7 eslabones, antes y después.
   Si no llegó a 6 de 7, di cuál falló y con qué mensaje exacto.
3. **Qué demostraste y cómo.** Para cada afirmación, di **qué observaste**, no
   qué código de retorno viste. Si algo no pudiste probar, ponlo en una lista
   aparte titulada *"No verificado"* — es más valioso que un verde de más.
4. **Qué falta y de quién depende.** Sé concreto: qué tiene que hacer el usuario
   con su teléfono para cerrar la prueba de punta a punta.
5. **Lo que te encontraste y no esperabas.** Cualquier cosa que contradiga este
   prompt o la documentación del repo. Si `PENDIENTES.md` dice algo que resultó
   falso, dilo — ya ha pasado dos veces en este proyecto y corregirlo vale más
   que el despliegue.
6. **Si se usó un Personal Access Token**, recuérdale al usuario que lo revoque.

Si algo te bloquea, **para y pregunta**. No inventes una vía alternativa que
deje el sistema a medias: la degradación de este proyecto está diseñada para ser
silenciosa —las alertas siguen apareciendo en la campana aunque el push no
salga—, así que un despliegue a medias no se nota hasta que alguien lo mide.
