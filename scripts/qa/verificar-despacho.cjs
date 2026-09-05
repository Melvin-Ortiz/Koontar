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

/** Una función desplegada responde 401 sin credenciales; una inexistente, 404. */
async function estaDesplegada(nombre) {
  if (!URL_BASE) return false;
  try {
    const r = await fetch(`${URL_BASE}/functions/v1/${nombre}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15000),
    });
    // 404 = no existe. Cualquier otra cosa (401, 200, 500) significa que sí.
    return r.status !== 404;
  } catch {
    return false;
  }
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
      "supabase login  &&  npx supabase functions deploy despachar-alertas",
    );

    const purga = await estaDesplegada("purgar-adjuntos");
    eslabon(
      "3b/5 Edge Function `purgar-adjuntos` desplegada",
      purga,
      "supabase login  &&  npx supabase functions deploy purgar-adjuntos",
    );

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
