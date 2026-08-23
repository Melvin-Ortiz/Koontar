/**
 * Prueba de humo del arnés: crea una identidad desechable, comprueba que la RLS
 * la aísla de verdad, y la borra.
 *
 * Es lo primero que hay que ver en verde antes de confiar en cualquier otra
 * verificación: si el aislamiento no se cumple, ninguna prueba destructiva
 * posterior es segura.
 */
const {
  conectarPg,
  crearUsuarioQA,
  limpiarResiduos,
  snapshotEspaciosReales,
  compararSnapshots,
} = require("./harness.cjs");

(async () => {
  const pg = await conectarPg();
  let fallos = 0;
  const ok = (nombre, condicion, detalle = "") => {
    console.log(`${condicion ? "  ✓" : "  ✗"} ${nombre}${detalle ? ` — ${detalle}` : ""}`);
    if (!condicion) fallos++;
  };

  try {
    console.log("\nSnapshot de los datos reales antes de tocar nada…");
    const antes = await snapshotEspaciosReales(pg);
    console.log(
      `  ${antes.idsReales.length} espacio(s) real(es), ${antes.usuarios} usuario(s) real(es)`,
    );

    console.log("\nCreando identidad desechable…");
    const a = await crearUsuarioQA("smoke");
    console.log(`  ${a.email}`);

    console.log("\nAislamiento por RLS:");

    // El trigger `on_auth_user_created` (fn_handle_new_user) le crea su propio
    // espacio al registrarse, así que ve exactamente uno: el suyo. Lo que se
    // verifica es que NO sea ninguno de los preexistentes.
    const { data: espaciosVistos } = await a.cliente.from("espacios").select("id");
    const vistos = espaciosVistos ?? [];
    ok("un usuario nuevo ve exactamente su propio espacio", vistos.length === 1, `vio ${vistos.length}`);
    ok(
      "y ese espacio no es ninguno de los reales",
      vistos.every((e) => !antes.idsReales.includes(e.id)),
    );

    // Tampoco debe ver movimientos, cuentas ni nada de otro espacio.
    for (const tabla of ["movimientos", "cuentas", "categorias", "objetivos_ahorro", "deudas"]) {
      const { data } = await a.cliente.from(tabla).select("id");
      ok(`no ve ${tabla} ajenos`, (data ?? []).length === 0, `vio ${(data ?? []).length}`);
    }

    // Dos identidades distintas ven cada una su espacio, y nunca el de la otra.
    // Esta es la prueba que de verdad importa: es el aislamiento entre dos
    // usuarios cualesquiera de la app.
    const b = await crearUsuarioQA("smoke");
    const { data: espaciosDeB } = await b.cliente.from("espacios").select("id");
    const deB = espaciosDeB ?? [];
    ok("la segunda identidad ve exactamente su propio espacio", deB.length === 1);
    ok(
      "y no ve el espacio de la primera",
      !deB.some((e) => vistos.some((v) => v.id === e.id)),
    );

    console.log("\nLimpiando…");
    await limpiarResiduos();

    console.log("\nInvariante: los datos reales siguen intactos");
    const despues = await snapshotEspaciosReales(pg, antes.idsReales);
    const diferencias = compararSnapshots(antes, despues);
    ok(
      "ninguna fila de los espacios reales cambió",
      diferencias.length === 0,
      diferencias.join("; "),
    );

    console.log(
      `\n${fallos === 0 ? "VERDE" : `ROJO — ${fallos} fallo(s)`}\n`,
    );
    process.exitCode = fallos === 0 ? 0 : 1;
  } catch (e) {
    console.error("\nERROR:", e.message);
    await limpiarResiduos().catch(() => {});
    process.exitCode = 1;
  } finally {
    await pg.end();
  }
})();
