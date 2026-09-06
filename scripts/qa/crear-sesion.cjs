/**
 * Crea una identidad desechable con el espacio ya configurado y escribe sus
 * credenciales en stdout como JSON.
 *
 * Recibe la etiqueta como argumento (el nombre del proyecto de Playwright) para
 * que cada proyecto tenga su PROPIA identidad y su propio espacio. Sin eso los
 * cuatro anchos compartían usuario y se pisaban al correr en paralelo.
 *
 * Lo consume `e2e/global-setup.ts`, que no puede importar el arnés
 * directamente: el arnés es CommonJS y usa `service_role`, y no debe acabar en
 * el mismo módulo que los tests de navegador.
 *
 *   node scripts/qa/crear-sesion.cjs [etiqueta]
 */
const { crearUsuarioConEspacioListo } = require("./harness.cjs");

// La etiqueta acaba en el correo (`e2e-movil-320+<sello>@koontar.test`), así que
// se sanea: `@` y `+` en la parte local romperían el filtro de limpieza.
const etiquetaCruda = process.argv[2] || "e2e";
const etiqueta = `e2e-${etiquetaCruda}`.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 40);

(async () => {
  try {
    const u = await crearUsuarioConEspacioListo({
      etiqueta,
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

    // Segunda cuenta y una deuda: sin ellas, dos de los cinco tipos de
    // movimiento son IMPOSIBLES de probar por interfaz (una transferencia
    // interna necesita origen y destino distintos; un pago de deuda necesita
    // una deuda). Ver `e2e/movimientos.spec.ts`.
    const { data: cuentaPrincipal } = await u.cliente
      .from("cuentas")
      .select("moneda_id")
      .eq("id", cuenta.id)
      .single();

    const { data: segundaCuenta } = await u.cliente
      .from("cuentas")
      .insert({
        espacio_id: u.espacioId,
        tipo: "bancaria",
        nombre: "Cuenta de ahorros",
        moneda_id: cuentaPrincipal.moneda_id,
        saldo_actual: "12000.00",
      })
      .select("id")
      .single();

    const { data: deuda } = await u.cliente
      .from("deudas")
      .insert({
        espacio_id: u.espacioId,
        tipo: "prestamo_personal",
        nombre: "Préstamo de prueba",
        entidad_acreedora: "Banco QA",
        monto_principal_original: "200000.00",
        saldo_actual: "135000.00",
        moneda_id: cuentaPrincipal.moneda_id,
        tasa_valor: "0.185000",
        tasa_tipo: "nominal",
        sistema_amortizacion: "frances",
        plazo_meses: 36,
        cuota_fija: "6500.00",
        dia_pago: 5,
      })
      .select("id")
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
      // Token del sistema de diseño, no un hex: `meta-card.tsx` pinta
      // `var(--${meta.color})` y un hex da un nombre de variable inválido.
      icono: "Home",
      color: "chart-1",
    });

    process.stdout.write(
      JSON.stringify({
        email: u.email,
        password: u.password,
        espacioId: u.espacioId,
        cuentaId: cuenta.id,
        segundaCuentaId: segundaCuenta.id,
        deudaId: deuda.id,
      }),
    );
  } catch (e) {
    process.stderr.write(String(e.message));
    process.exit(1);
  }
})();
