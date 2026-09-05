/**
 * Guarda en Supabase Vault los secretos que necesita el despacho automático.
 *
 * ── Qué escribe y de dónde ───────────────────────────────────────────────
 *
 *   service_role_key   ← SUPABASE_SERVICE_ROLE_KEY de .env.local
 *   url_proyecto       ← NEXT_PUBLIC_SUPABASE_URL de .env.local
 *   resend_api_key     ← RESEND_API_KEY (opcional, cuando exista el dominio)
 *   correo_remitente   ← CORREO_REMITENTE (opcional, idem)
 *
 * Las claves VAPID NO se escriben aquí: se generan y guardan con
 * `node scripts/vapid-a-vault.cjs`, que además nunca imprime la privada.
 *
 * ── Por qué un script y no el SQL Editor ─────────────────────────────────
 *
 * `20260823155000` decía "en el SQL Editor de Supabase, no en un archivo del
 * repo, no en un chat", y la intención era buena: que la `service_role` no
 * acabe en un sitio versionado. Pero pegar la clave en un editor web la deja
 * igual en el portapapeles y en el historial del navegador.
 *
 * Esto la lee de `.env.local` —donde ya estaba, gitignorada— y la escribe por
 * la conexión de Postgres sin imprimirla. El repositorio sigue sin contenerla y
 * nadie tiene que verla para configurarla.
 *
 * Idempotente: se puede correr las veces que haga falta.
 *
 *   node scripts/secretos-a-vault.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { conectarPg } = require("./qa/harness.cjs");

async function guardar(pg, nombre, valor, descripcion) {
  if (!valor) return "sin valor en .env.local (se omite)";

  const { rows } = await pg.query("select id from vault.secrets where name = $1", [nombre]);
  if (rows.length) {
    await pg.query("select vault.update_secret($1, $2, $3, $4)", [
      rows[0].id,
      valor,
      nombre,
      descripcion,
    ]);
    return "actualizado";
  }
  await pg.query("select vault.create_secret($1, $2, $3)", [valor, nombre, descripcion]);
  return "creado";
}

(async () => {
  const pg = await conectarPg();
  try {
    console.log("\nSECRETOS DE DESPACHO → VAULT\n");

    console.log(
      "  service_role_key :",
      await guardar(
        pg,
        "service_role_key",
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        "Clave de servicio para que pg_cron invoque las Edge Functions. Ver 20260823155000.",
      ),
    );
    console.log(
      "  url_proyecto     :",
      await guardar(
        pg,
        "url_proyecto",
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        "URL del proyecto Supabase, para construir la URL de las Edge Functions.",
      ),
    );
    console.log(
      "  resend_api_key   :",
      await guardar(
        pg,
        "resend_api_key",
        process.env.RESEND_API_KEY,
        "Clave de Resend para el canal de correo. Requiere dominio verificado.",
      ),
    );
    console.log(
      "  correo_remitente :",
      await guardar(
        pg,
        "correo_remitente",
        process.env.CORREO_REMITENTE,
        "Remitente del correo de alertas, ej. 'Koontar <avisos@dominio.com>'.",
      ),
    );

    // Verificación sin exponer nada: solo longitud y prefijo.
    const { rows } = await pg.query(
      `select name, length(decrypted_secret) largo, left(decrypted_secret, 6) prefijo
         from vault.decrypted_secrets order by name`,
    );
    console.log("\n  En Vault ahora mismo (sin exponer valores):");
    rows.forEach((r) => console.log(`    ${r.name}: ${r.largo} caracteres, "${r.prefijo}…"`));
    console.log("\n  Comprueba la cadena entera con: npm run qa:despacho\n");
  } finally {
    await pg.end();
  }
})().catch((e) => {
  console.error("FALLO:", e.message);
  process.exit(1);
});
