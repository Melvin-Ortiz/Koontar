/**
 * Corre las migraciones pendientes dentro de UNA transacción y la revierte.
 *
 * Sirve para saber si compilan contra el esquema REAL —nombres de columna,
 * enums, funciones, policies— sin cambiar nada. Postgres tiene DDL
 * transaccional, así que un `ROLLBACK` deshace tablas, tipos, funciones y
 * policies por igual.
 *
 *   node scripts/qa/validar-migraciones.cjs            → valida y revierte
 *   node scripts/qa/validar-migraciones.cjs --aplicar  → valida y CONFIRMA
 *
 * Nota sobre pg_cron: `cron.schedule` inserta en una tabla, así que también se
 * revierte. Si la extensión no está instalable desde esta conexión, cada
 * migración lo captura en su propio bloque `exception` y sigue.
 */
require("dotenv").config({ path: ".env.local", quiet: true });
// Se reutiliza `conectarPg` del arnés en vez de abrir una conexión propia: ahí
// vive la caída al pooler cuando la conexión directa (IPv6) no se alcanza.
const { conectarPg } = require("./harness.cjs");
const fs = require("node:fs");
const path = require("node:path");

const APLICAR = process.argv.includes("--aplicar");

const DIR = path.join(__dirname, "..", "..", "supabase", "migrations");

/**
 * Migraciones del repo que la base todavía no registra.
 *
 * Se descubren comparando contra `supabase_migrations.schema_migrations` en vez
 * de mantener una lista a mano: una lista escrita a mano se queda obsoleta en
 * cuanto alguien añade un archivo, y lo que se queda fuera es justo la
 * migración nueva que nadie validó.
 */
async function pendientes(c) {
  const { rows } = await c.query("select version from supabase_migrations.schema_migrations");
  const aplicadas = new Set(rows.map((r) => r.version));

  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .filter((f) => {
      const version = f.split("_")[0];
      // Las 0001-0017 originales usan numeración corta y ya están aplicadas;
      // el historial las guarda con su propia versión.
      return !aplicadas.has(version);
    });
}

(async () => {
  const c = await conectarPg();

  const PENDIENTES = await pendientes(c);

  if (PENDIENTES.length === 0) {
    console.log("No hay migraciones pendientes.");
    await c.end();
    process.exit(0);
  }

  console.log(APLICAR ? "APLICANDO (se confirmará al final)\n" : "VALIDANDO (se revertirá al final)\n");

  let fallo = null;

  try {
    await c.query("begin");

    for (const archivo of PENDIENTES) {
      const sql = fs.readFileSync(path.join(DIR, archivo), "utf8");
      const t0 = Date.now();
      try {
        await c.query(sql);
        console.log(`  ok    ${archivo}  (${Date.now() - t0}ms)`);
      } catch (e) {
        fallo = { archivo, mensaje: e.message, detalle: e.detail, posicion: e.position };
        console.error(`  FALLA ${archivo}`);
        console.error(`        ${e.message}`);
        if (e.detail) console.error(`        detalle: ${e.detail}`);
        if (e.position) {
          // La posición es un offset de caracteres dentro del SQL enviado:
          // convertirla a línea es la diferencia entre un error accionable y
          // uno que obliga a leer 200 líneas de SQL a ojo.
          const hasta = sql.slice(0, Number(e.position));
          const linea = hasta.split("\n").length;
          console.error(`        línea ~${linea}: ${sql.split("\n")[linea - 1]?.trim()}`);
        }
        break;
      }
    }

    // También se registran en la tabla de historial del CLI, para que
    // `supabase migration list` no las vuelva a proponer.
    if (!fallo && APLICAR) {
      for (const archivo of PENDIENTES) {
        const version = archivo.split("_")[0];
        const nombre = archivo.replace(/^\d+_/, "").replace(/\.sql$/, "");
        await c.query(
          `insert into supabase_migrations.schema_migrations (version, name)
           values ($1, $2) on conflict (version) do nothing`,
          [version, nombre],
        );
      }
      console.log("\n  historial de migraciones actualizado");
    }

    if (fallo || !APLICAR) {
      await c.query("rollback");
      console.log(fallo ? "\nREVERTIDO por el fallo de arriba." : "\nREVERTIDO. Nada cambió en la base.");
    } else {
      await c.query("commit");
      console.log("\nCONFIRMADO.");
    }
  } catch (e) {
    await c.query("rollback").catch(() => {});
    console.error("\nError inesperado:", e.message);
    fallo = fallo ?? { archivo: "(transacción)", mensaje: e.message };
  } finally {
    await c.end();
  }

  process.exit(fallo ? 1 : 0);
})();
