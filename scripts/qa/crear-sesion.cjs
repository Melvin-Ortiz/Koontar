/**
 * Crea una identidad desechable con el espacio ya configurado y escribe sus
 * credenciales en stdout como JSON.
 *
 * Lo consume `e2e/global-setup.ts`, que no puede importar el arnés
 * directamente: el arnés es CommonJS y usa `service_role`, y no debe acabar en
 * el mismo módulo que los tests de navegador.
 *
 *   node scripts/qa/crear-sesion.cjs
 */
const { crearUsuarioConEspacioListo } = require("./harness.cjs");

(async () => {
  try {
    const u = await crearUsuarioConEspacioListo({
      etiqueta: "e2e",
      saldoInicial: "85000.00",
      nombreCuenta: "Cuenta principal",
    });

    // Datos de muestra para que las pantallas no se auditen todas vacías: un
    // estado vacío y uno poblado se rompen de formas distintas al reducir el
    // ancho, y hay que ver los dos.
    const { data: cuenta } = await u.cliente
      .from("cuentas")
      .select("id")
      .eq("espacio_id", u.espacioId)
      .limit(1)
      .single();

    const { data: cats } = await u.cliente
      .from("categorias")
      .select("id,tipo")
      .eq("espacio_id", u.espacioId)
      .not("categoria_padre_id", "is", null)
      .limit(40);

    const gasto = cats.find((c) => c.tipo === "gasto");
    const ingreso = cats.find((c) => c.tipo === "ingreso");

    await u.cliente.from("movimientos").insert([
      {
        espacio_id: u.espacioId,
        tipo: "ingreso",
        fecha: "2026-08-01",
        descripcion: "Salario",
        monto: "45000.00",
        cuenta_destino_id: cuenta.id,
        categoria_id: ingreso?.id ?? null,
      },
      {
        espacio_id: u.espacioId,
        tipo: "gasto",
        fecha: "2026-08-05",
        // Descripción larga a propósito: es la que revienta el layout a 320px.
        descripcion: "Supermercado del mes con una descripción deliberadamente larga",
        monto: "12750.99",
        cuenta_origen_id: cuenta.id,
        categoria_id: gasto?.id ?? null,
      },
      {
        espacio_id: u.espacioId,
        tipo: "gasto",
        fecha: "2026-08-09",
        descripcion: "Combustible",
        monto: "3200.00",
        cuenta_origen_id: cuenta.id,
        categoria_id: gasto?.id ?? null,
      },
    ]);

    // Cifra grande: los importes de 7 dígitos son los que desbordan las tarjetas.
    await u.cliente.from("objetivos_ahorro").insert({
      espacio_id: u.espacioId,
      tipo: "meta_compra",
      nombre: "Apartamento propio en Santo Domingo",
      monto_objetivo: "4500000.00",
      fecha_objetivo: "2030-12-31",
      prioridad: 1,
      icono: "home",
      color: "#2867e4",
    });

    process.stdout.write(
      JSON.stringify({ email: u.email, password: u.password, espacioId: u.espacioId }),
    );
  } catch (e) {
    process.stderr.write(String(e.message));
    process.exit(1);
  }
})();
