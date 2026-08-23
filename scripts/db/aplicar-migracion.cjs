/**
 * Aplica un archivo de migración contra la base remota y lo registra en
 * `supabase_migrations.schema_migrations`, igual que haría `supabase db push`.
 *
 * Existe porque el CLI de Supabase necesita una sesión autenticada
 * (`SUPABASE_ACCESS_TOKEN`) que esta máquina no tiene, mientras que la conexión
 * directa por `DATABASE_URL` sí funciona. El precedente está documentado en
 * `PLAN-PRODUCTO-V1.md` (Fase F, migración F2).
 *
 * Todo corre en UNA transacción: si cualquier sentencia falla, no queda una
 * migración aplicada a medias — que es exactamente el modo en que este proyecto
 * ya se rompió antes (`0017_seed_data` figuraba aplicada y estaba vacía).
 *
 *   node scripts/db/aplicar-migracion.cjs supabase/migrations/2026...sql
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const archivo = process.argv[2];
if (!archivo) {
  console.error("Uso: node scripts/db/aplicar-migracion.cjs <ruta-al-.sql>");
  process.exit(1);
}

/** El CLI usa el prefijo numérico del nombre como versión. */
const version = path.basename(archivo).split("_")[0];
const nombre = path.basename(archivo, ".sql").slice(version.length + 1);
const sql = fs.readFileSync(archivo, "utf8");

(async () => {
  const c = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await c.connect();

  const yaAplicada = await c.query(
    "select 1 from supabase_migrations.schema_migrations where version = $1",
    [version],
  );
  if (yaAplicada.rowCount > 0) {
    console.log(`= ${version} ya estaba aplicada; nada que hacer.`);
    await c.end();
    return;
  }

  try {
    await c.query("begin");
    await c.query(sql);
    await c.query(
      "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)",
      [version, nombre, [sql]],
    );
    await c.query("commit");
    console.log(`✓ ${version}_${nombre} aplicada y registrada.`);
  } catch (e) {
    await c.query("rollback");
    console.error(`✗ ${version}_${nombre} FALLÓ, transacción revertida:`);
    console.error("  " + e.message);
    process.exitCode = 1;
  } finally {
    await c.end();
  }
})();
