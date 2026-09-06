/**
 * Comprueba la cadena de despacho de notificaciones, eslabón por eslabón.
 *
 * ── Por qué existe ───────────────────────────────────────────────────────
 *
 * `DESIGN-produccion-v2.md` §4.2 documentaba TRES cosas por configurar (claves
 * VAPID, secretos de Vault, dominio + Resend). Son cuatro: la Edge Function
 * `despachar-alertas` **nunca se desplegó**. Se descubrió pidiéndole un POST y
 * viendo el mismo `NOT_FOUND` que devuelve una función inventada.
 *
 * Nadie lo notó porque `fn_despachar_alertas` sale por `raise notice` cuando
 * faltan los secretos, y `raise notice` no es un error: el trabajo de pg_cron
 * lleva meses reportando `succeeded` por no hacer nada. Un verde que no
 * comprueba nada es peor que un rojo.
 *
 * Este script pregunta por cada eslabón por separado y dice cuál falta. No
 * falla si algo no está configurado —todavía no tiene por qué estarlo— salvo
 * que le pases `--exigir`, que es como debería correr el día del lanzamiento.
 *
 *   node scripts/qa/verificar-despacho.cjs
 *   node scripts/qa/verificar-despacho.cjs --exigir
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { conectarPg } = require("./harness.cjs");

const EXIGIR = process.argv.includes("--exigir");
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICIO = process.env.SUPABASE_SERVICE_ROLE_KEY;

let listos = 0;
let faltan = 0;

/**
 * `hecho` no distingue "roto" de "todavía no configurado": son estados
 * distintos y mezclarlos es justo lo que dejó pasar el cuarto eslabón.
 */
const eslabon = (nombre, hecho, comoSeResuelve) => {
  if (hecho) {
    console.log(`  ✓ ${nombre}`);
    listos++;
  } else {
    console.log(`  ○ ${nombre}`);
    console.log(`      falta: ${comoSeResuelve}`);
    faltan++;
  }
};

/**
 * ¿EXISTE la función? Una desplegada responde 401 sin credenciales; una
 * inexistente, 404.
 *
 * Ojo con lo que esto NO dice, porque costó un fallo en producción: responde
 * "¿existe?", no "¿funciona?". El 6 sep las dos funciones estaban desplegadas y
 * este script daba 6 de 7, mientras `pg_cron` recibía **401 No autorizado** en
 * cada invocación — el `service_role_key` de Vault era el JWT legacy y el
 * runtime de Edge Functions inyecta la clave nueva (`sb_secret_…`), así que la
 * comparación de la cabecera `Authorization` fallaba siempre.
 *
 * Nadie lo vio porque este chequeo trataba el 401 como éxito. Por eso ahora hay
 * un eslabón aparte —`invocacionDesdePostgres`— que mira el código real que
 * Postgres recibe. Este se queda porque distingue "no desplegada" de "desplegada
 * y rota", y esa diferencia cambia lo que hay que arreglar.
 */
async function estaDesplegada(nombre) {
  if (!URL_BASE) return false;
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/${nombre}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15000),
    });
    return r.status !== 404;
  } catch {
    return false;
  }
}

/**
 * ¿Llega Postgres a la función, y con qué código?
 *
 * Es la única comprobación que prueba la cadena entera: los secretos de Vault,
 * la cabecera `Authorization` que arma la función SQL, y que la Edge Function
 * acepte esa credencial. Se invoca por el MISMO camino que usa `pg_cron`, no
 * por uno inventado para la prueba.
 *
 * `net.http_post` es asíncrono: encola y devuelve. La respuesta aparece en
 * `net._http_response` unos cientos de ms después, así que se anota el último id
 * antes de invocar y se espera a que aparezca uno nuevo. Sin esa espera, esto
 * leería la respuesta de la corrida ANTERIOR y volvería a mentir, esta vez al
 * revés.
 */
async function invocacionDesdePostgres(pg, funcionSql) {
  const { rows: antes } = await pg.query(
    "select coalesce(max(id), 0)::bigint as ultimo from net._http_response",
  );
  const ultimo = BigInt(antes[0].ultimo);

  await pg.query(`select ${funcionSql}()`);

  for (let intento = 0; intento < 20; intento++) {
    await new Promise((r) => setTimeout(r, 500));
    const { rows } = await pg.query(
      "select id, status_code, left(coalesce(content, error_msg, ''), 160) as cuerpo" +
        " from net._http_response where id > $1 order by id asc limit 1",
      [ultimo.toString()],
    );
    if (rows.length > 0) {
      return { status: rows[0].status_code, cuerpo: rows[0].cuerpo };
    }
  }
  return { status: null, cuerpo: "sin respuesta en 10s" };
}

(async () => {
  console.log("\nCADENA DE DESPACHO DE NOTIFICACIONES\n");
  const pg = await conectarPg();

  try {
    // ── 1. El evaluador: escribe en la bandeja ──
    const { rows: fnEval } = await pg.query(
      `select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'fn_evaluar_alertas'`,
    );
    const { rows: cronEval } = await pg.query(
      `select 1 from cron.job where jobname = 'evaluar-alertas-koontar' and active`,
    );
    eslabon(
      "1/5  Evaluador de alertas (in-app) — escribe en alertas_generadas",
      fnEval.length > 0 && cronEval.length > 0,
      "aplicar las migraciones del motor de alertas",
    );

    // ── 2. Secretos de Vault: sin ellos el disparador es un no-op ──
    const { rows: secretos } = await pg.query(
      "select name from vault.secrets",
    );
    const nombres = secretos.map((s) => s.name);
    eslabon(
      "2/5  Secretos de Vault (service_role_key, url_proyecto)",
      nombres.includes("service_role_key") && nombres.includes("url_proyecto"),
      "se escriben desde la conexión de Postgres, leyéndolos de .env.local,\n" +
        "             sin que sus valores pasen por la terminal.",
    );

    // ── 3. Las Edge Functions, desplegadas ──
    const despacho = await estaDesplegada("despachar-alertas");
    eslabon(
      "3/5  Edge Function `despachar-alertas` desplegada",
      despacho,
      "npx supabase functions deploy despachar-alertas --use-api",
    );

    const purga = await estaDesplegada("purgar-adjuntos");
    eslabon(
      "3b/5 Edge Function `purgar-adjuntos` desplegada",
      purga,
      "npx supabase functions deploy purgar-adjuntos --use-api",
    );

    // ── 3c/3d. Que Postgres LLEGUE, que es otra cosa ────────────────────────
    //
    // El 6 sep las dos estaban desplegadas y este script decía 6 de 7 mientras
    // `pg_cron` recibía 401 en cada invocación: el `service_role_key` de Vault
    // era el JWT legacy y el runtime de Edge Functions inyecta la clave nueva
    // (`sb_secret_…`), así que la cabecera `Authorization` nunca coincidía.
    //
    // "Desplegada" y "alcanzable" son preguntas distintas, y solo la segunda es
    // la que le importa al usuario. Se invoca por el mismo camino que el cron.
    if (despacho) {
      const r = await invocacionDesdePostgres(pg, "fn_despachar_alertas");
      eslabon(
        `3c/5 Postgres invoca \`despachar-alertas\` y recibe 2xx (recibido: ${r.status ?? "nada"})`,
        r.status !== null && r.status >= 200 && r.status < 300,
        r.status === 401
          ? "401: el `service_role_key` de Vault no es el que la Edge Function espera. " +
            "El runtime inyecta la clave NUEVA (`sb_secret_...`); si Vault tiene el JWT " +
            "legacy (`eyJ...`), la cabecera Authorization nunca coincide. Sacala con " +
            "`npx supabase projects api-keys --reveal` y reescribela en Vault."
          : `respuesta inesperada: ${r.cuerpo}`,
      );
    }

    if (purga) {
      const r = await invocacionDesdePostgres(pg, "fn_purgar_adjuntos");
      eslabon(
        `3d/5 Postgres invoca \`purgar-adjuntos\` y recibe 2xx (recibido: ${r.status ?? "nada"})`,
        r.status !== null && r.status >= 200 && r.status < 300,
        r.status === 401
          ? "401: mismo caso que 3c — el `service_role_key` de Vault no coincide."
          : `respuesta inesperada: ${r.cuerpo}`,
      );
    }

    // ── 4. Claves VAPID: sin ellas no hay push ──
    //
    // Viven en Vault y no en los secretos de la Edge Function. La diferencia
    // importa: los secretos de Edge Function solo se escriben con el CLI
    // autenticado o desde el panel, así que arrancar el push exigía copiar una
    // clave privada a mano. En Vault se escriben por la conexión de Postgres y
    // la privada no pasa nunca por una terminal.
    eslabon(
      "4/5  Claves VAPID en Vault (las lee la Edge Function)",
      nombres.includes("vapid_private_key") && nombres.includes("vapid_public_key"),
      "node scripts/vapid-a-vault.cjs",
    );

    // La pública, además, tiene que llegar al navegador para suscribirse.
    eslabon(
      "4b/5 Clave pública VAPID en .env.local (la necesita el navegador)",
      !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      "la escribe el mismo script; en Vercel va como variable de entorno",
    );

    // ── 5. Correo: depende del dominio ──
    eslabon(
      "5/5  Correo transaccional (dominio + Resend)",
      nombres.includes("resend_api_key") && nombres.includes("correo_remitente"),
      "comprar el dominio, verificarlo en Resend y guardar las dos claves en\n" +
        "             Vault, igual que las de VAPID:\n" +
        "               resend_api_key    la clave de la API\n" +
        "               correo_remitente  'Koontar <avisos@TUDOMINIO.com>'",
    );

    // ── Diagnóstico de lo que ya está ocurriendo ──
    const { rows: pend } = await pg.query(
      `select count(*) filter (where push_enviada_at is null) sin_push,
              count(*) filter (where correo_enviado_at is null) sin_correo,
              count(*) total
         from alertas_generadas where estado = 'activo'`,
    );
    const { rows: subs } = await pg.query(`select count(*) c from suscripciones_push`);

    console.log("\n  Estado observable:");
    console.log(`    alertas en bandeja: ${pend[0].total} (sin push: ${pend[0].sin_push}, sin correo: ${pend[0].sin_correo})`);
    console.log(`    dispositivos suscritos a push: ${subs[0].c}`);

    if (!SERVICIO) {
      console.log("\n  Aviso: SUPABASE_SERVICE_ROLE_KEY no está en .env.local;");
      console.log("  el eslabón 2 se resuelve con esa misma clave.");
    }
  } finally {
    await pg.end();
  }

  console.log(`\n${listos} eslabón(es) listo(s), ${faltan} pendiente(s).`);

  if (faltan > 0) {
    console.log(
      "\nMientras falte cualquiera de ellos, las alertas SÍ aparecen en la campana\n" +
        "de la app (canal in_app, eslabón 1) y NO llegan al teléfono ni al correo.\n" +
        "Es degradación por diseño, no un fallo — pero el trabajo de pg_cron\n" +
        "reporta `succeeded` igualmente, así que no lo notarás sin este script.",
    );
  }

  process.exit(EXIGIR && faltan > 0 ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
