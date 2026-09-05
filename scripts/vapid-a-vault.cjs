/**
 * Genera el par de claves VAPID y lo guarda en Supabase Vault.
 *
 * ── Por qué existe además de `generar-vapid.mjs` ─────────────────────────
 *
 * Aquel imprime las claves por pantalla para que alguien las copie a dos
 * sitios: `.env.local` y Supabase → Edge Functions → Secrets. Funciona, pero
 * tiene dos costes:
 *
 *   1. La clave privada pasa por la terminal, por el portapapeles y por el
 *      historial de la consola. Una clave privada que se ve es una clave
 *      privada que se filtra.
 *   2. Los secretos de las Edge Functions solo se pueden escribir con el CLI
 *      autenticado o desde el panel, así que la configuración queda repartida
 *      entre dos sistemas que hay que mantener sincronizados a mano.
 *
 * Este script la genera y la escribe DIRECTAMENTE en Vault por la conexión de
 * Postgres. La privada no se imprime nunca; la pública sí, porque es pública
 * por definición y hace falta en el cliente.
 *
 * Vault ya era el sitio donde viven `service_role_key` y `url_proyecto`, así
 * que esto no añade un almacén nuevo: quita uno.
 *
 * ── Sobre rotar ──────────────────────────────────────────────────────────
 *
 * El par es estable a propósito. Si se regenera, TODAS las suscripciones
 * existentes dejan de funcionar y cada usuario tiene que volver a dar permiso
 * de notificaciones. Por eso el script se niega a sobrescribir salvo que se lo
 * pidas con `--rotar`.
 *
 *   node scripts/vapid-a-vault.cjs
 *   node scripts/vapid-a-vault.cjs --rotar
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { generateKeyPairSync } = require("node:crypto");
const fs = require("node:fs");
const { conectarPg } = require("./qa/harness.cjs");

const ROTAR = process.argv.includes("--rotar");
const b64url = (buf) => buf.toString("base64url");

async function guardar(pg, nombre, valor, descripcion) {
  const { rows } = await pg.query("select id from vault.secrets where name = $1", [nombre]);
  if (rows.length) {
    await pg.query("select vault.update_secret($1, $2, $3, $4)", [rows[0].id, valor, nombre, descripcion]);
    return "actualizado";
  }
  await pg.query("select vault.create_secret($1, $2, $3)", [valor, nombre, descripcion]);
  return "creado";
}

(async () => {
  const pg = await conectarPg();
  try {
    const { rows: existentes } = await pg.query(
      "select name from vault.secrets where name in ('vapid_public_key','vapid_private_key')",
    );

    if (existentes.length > 0 && !ROTAR) {
      console.log(
        "\nYa hay claves VAPID en Vault. No se tocan.\n\n" +
          "Regenerarlas invalidaría TODAS las suscripciones push existentes y cada\n" +
          "usuario tendría que volver a dar permiso. Si de verdad quieres rotarlas:\n\n" +
          "  node scripts/vapid-a-vault.cjs --rotar\n",
      );
      return;
    }

    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });

    // La pública en formato "sin comprimir" (0x04 || X || Y), 65 bytes: es lo
    // que espera `applicationServerKey` en el navegador y la cabecera `k=`.
    // `publicKey` ya es un KeyObject público: exportarlo directamente.
    // `createPublicKey(publicKey)` lanza "Invalid key object type public,
    // expected private" en Node moderno — esa llamada solo sirve para DERIVAR
    // la pública desde una privada.
    const jwkPublica = publicKey.export({ format: "jwk" });
    const publica = b64url(
      Buffer.concat([
        Buffer.from([0x04]),
        Buffer.from(jwkPublica.x, "base64url"),
        Buffer.from(jwkPublica.y, "base64url"),
      ]),
    );
    const privada = privateKey.export({ format: "jwk" }).d;

    // `mailto:` es lo que exige RFC 8292 para que el servicio de push sepa a
    // quién avisar si algo va mal. Se deja el de soporte actual y se cambia al
    // comprar el dominio; no rompe nada mientras tanto.
    const sujeto = "mailto:info.koontar@gmail.com";

    console.log("vapid_public_key  :", await guardar(pg, "vapid_public_key", publica,
      "Clave pública VAPID (RFC 8292). Es pública por definición."));
    console.log("vapid_private_key :", await guardar(pg, "vapid_private_key", privada,
      "Clave privada VAPID. NUNCA sale de Vault ni se imprime."));
    console.log("vapid_subject     :", await guardar(pg, "vapid_subject", sujeto,
      "Contacto del remitente de push. Cambiar al comprar el dominio."));

    // La pública va también a .env.local: el navegador la necesita para
    // suscribirse, así que tiene que llegar al bundle del cliente.
    const ENV = ".env.local";
    const contenido = fs.readFileSync(ENV, "utf8");
    const linea = `NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publica}`;

    if (contenido.includes("NEXT_PUBLIC_VAPID_PUBLIC_KEY=")) {
      fs.writeFileSync(ENV, contenido.replace(/NEXT_PUBLIC_VAPID_PUBLIC_KEY=.*/g, linea));
      console.log("\n.env.local        : NEXT_PUBLIC_VAPID_PUBLIC_KEY actualizada");
    } else {
      fs.writeFileSync(
        ENV,
        contenido.trimEnd() +
          "\n\n# Clave pública VAPID (notificaciones push). La privada vive SOLO en\n" +
          "# Supabase Vault; se generó con `node scripts/vapid-a-vault.cjs`.\n" +
          linea +
          "\n",
      );
      console.log("\n.env.local        : NEXT_PUBLIC_VAPID_PUBLIC_KEY añadida");
    }

    console.log(
      "\n── Para Vercel → Settings → Environment Variables ──\n" +
        `NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publica}\n\n` +
        "La privada NO se imprime y no hace falta en ninguna parte: la Edge\n" +
        "Function la lee de Vault.\n",
    );
  } finally {
    await pg.end();
  }
})().catch((e) => {
  console.error("FALLO:", e.message);
  process.exit(1);
});
