/**
 * Verifica el motor de transacciones programadas contra la base REAL.
 *
 * La aritmética de recurrencia vive en SQL a propósito (ver la cabecera de
 * `20260823153000_plantillas_recurrentes.sql`), así que no puede tener test de
 * Vitest sin reimplementarla en TypeScript — que es justo la "lógica de cálculo
 * paralela" que el proyecto prohíbe. Se verifica aquí, contra Postgres.
 *
 *   node scripts/qa/verificar-recurrentes.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo, limpiarResiduos, conectarPg } = require("./harness.cjs");

let fallos = 0;
const comprobar = (ok, etiqueta, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "ok   " : "FALLA"}  ${etiqueta}${detalle ? "  -> " + detalle : ""}`);
};

/** `YYYY-MM-DD` local, sin pasar por UTC (que correría la fecha un día). */
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

(async () => {
  const u = await crearUsuarioConEspacioListo({ etiqueta: "recurrente" });
  const pg = await conectarPg();

  try {
    const { data: cuenta } = await u.cliente
      .from("cuentas")
      .select("id")
      .eq("espacio_id", u.espacioId)
      .limit(1)
      .single();

    // ── fn_sumar_periodo: el caso que rompe a todo el mundo ──
    const casos = [
      ["2026-01-31", "mensual", 1, 31, "2026-02-28", "31 ene cae al ultimo dia de febrero"],
      ["2026-02-28", "mensual", 1, 31, "2026-03-31", "y VUELVE al 31 en marzo (el ancla no se degrada)"],
      ["2024-01-31", "mensual", 1, 31, "2024-02-29", "ano bisiesto"],
      ["2026-08-23", "quincenal", 1, null, "2026-09-06", "quincenal = 14 dias"],
      ["2026-11-30", "bimestral", 1, 30, "2027-01-30", "cruza de ano"],
      ["2026-01-31", "mensual", 2, 31, "2026-03-31", "intervalo 2 salta febrero entero"],
    ];

    for (const [desde, frec, inter, ancla, esperado, nota] of casos) {
      const r = await pg.query(
        "select fn_sumar_periodo($1::date,$2::frecuencia_recurrencia,$3::smallint,$4::smallint) as f",
        [desde, frec, inter, ancla],
      );
      const got = iso(r.rows[0].f);
      comprobar(got === esperado, nota, `${desde} +${inter} ${frec} => ${got}`);
    }

    // ── Generación: una plantilla atrasada recupera TODAS las ocurrencias ──
    const haceTresMeses = new Date();
    haceTresMeses.setMonth(haceTresMeses.getMonth() - 3);

    const { error: errAlta } = await u.cliente.from("plantillas_recurrentes").insert({
      espacio_id: u.espacioId,
      tipo: "gasto",
      descripcion: "Alquiler atrasado",
      monto: "15000.00",
      cuenta_origen_id: cuenta.id,
      frecuencia: "mensual",
      intervalo: 1,
      dia_mes: haceTresMeses.getDate(),
      fecha_inicio: iso(haceTresMeses),
      proxima_fecha: iso(haceTresMeses),
      modo_generacion: "automatica",
    });
    comprobar(!errAlta, "crear una plantilla automatica", errAlta?.message);

    const gen = await u.cliente.rpc("fn_generar_movimientos_recurrentes", {
      p_espacio_id: u.espacioId,
    });
    comprobar(
      !gen.error && gen.data >= 3,
      "una plantilla parada 3 meses recupera sus ocurrencias",
      gen.error?.message ?? `genero ${gen.data}`,
    );

    // Los movimientos generados quedan marcados con su plantilla.
    const { data: generados } = await u.cliente
      .from("movimientos")
      .select("id,plantilla_recurrente_id")
      .eq("espacio_id", u.espacioId)
      .not("plantilla_recurrente_id", "is", null);
    comprobar(
      (generados ?? []).length >= 3,
      "los movimientos generados apuntan a su plantilla",
      `${(generados ?? []).length} movimiento(s)`,
    );

    // ── Idempotencia ──
    const segunda = await u.cliente.rpc("fn_generar_movimientos_recurrentes", {
      p_espacio_id: u.espacioId,
    });
    comprobar(
      !segunda.error && segunda.data === 0,
      "generar dos veces no duplica",
      `segunda pasada genero ${segunda.data}`,
    );

    // ── Las 'sugerida' NO se generan solas ──
    const manana = new Date();
    manana.setDate(manana.getDate() - 1);
    await u.cliente.from("plantillas_recurrentes").insert({
      espacio_id: u.espacioId,
      tipo: "gasto",
      descripcion: "Factura de la luz",
      monto: "2000.00",
      cuenta_origen_id: cuenta.id,
      frecuencia: "mensual",
      intervalo: 1,
      dia_mes: manana.getDate(),
      fecha_inicio: iso(manana),
      proxima_fecha: iso(manana),
      modo_generacion: "sugerida",
    });

    const trasSugerida = await u.cliente.rpc("fn_generar_movimientos_recurrentes", {
      p_espacio_id: u.espacioId,
    });
    comprobar(
      trasSugerida.data === 0,
      "una plantilla 'sugerida' vencida NO se registra sola",
      `genero ${trasSugerida.data}`,
    );

    // ── fn_proximas_ocurrencias proyecta el calendario ──
    const { data: plantillas } = await u.cliente
      .from("plantillas_recurrentes")
      .select("id")
      .eq("espacio_id", u.espacioId)
      .limit(1);

    const prox = await u.cliente.rpc("fn_proximas_ocurrencias", {
      p_plantilla_id: plantillas[0].id,
      p_cantidad: 5,
    });
    comprobar(
      !prox.error && (prox.data ?? []).length === 5,
      "proyecta las proximas 5 ocurrencias",
      prox.error?.message ?? `${(prox.data ?? []).length} fecha(s)`,
    );

    // ── El CHECK que impide programar un pago de deuda ──
    const pagoDeuda = await u.cliente.from("plantillas_recurrentes").insert({
      espacio_id: u.espacioId,
      tipo: "pago_deuda",
      descripcion: "Cuota del prestamo",
      monto: "6500.00",
      cuenta_origen_id: cuenta.id,
      frecuencia: "mensual",
      intervalo: 1,
      fecha_inicio: iso(new Date()),
      proxima_fecha: iso(new Date()),
    });
    comprobar(
      !!pagoDeuda.error,
      "programar un pago_deuda queda rechazado (el reparto interes/capital cambia cada cuota)",
    );

    // ── Confirmar una ocurrencia sugerida es ATOMICO ──
    //
    // Se llama por RPC desde `confirmarOcurrencia`, asi que si la firma o los
    // permisos cambian, la pantalla de Programadas se rompe en silencio. Antes
    // esto eran tres viajes desde TypeScript y un fallo a mitad dejaba el
    // movimiento insertado con la plantilla sin avanzar: la sugerencia seguia
    // pendiente y confirmarla otra vez duplicaba el movimiento.
    const { data: sugerida } = await u.cliente
      .from("plantillas_recurrentes")
      .select("id,proxima_fecha")
      .eq("espacio_id", u.espacioId)
      .eq("modo_generacion", "sugerida")
      .limit(1)
      .single();

    const fechaAntes = sugerida.proxima_fecha;

    const confirmada = await u.cliente.rpc("fn_confirmar_ocurrencia", {
      p_plantilla_id: sugerida.id,
      p_monto: "2345.67",
    });
    comprobar(!confirmada.error, "confirmar una ocurrencia sugerida", confirmada.error?.message);

    const { data: trasConfirmar } = await u.cliente
      .from("plantillas_recurrentes")
      .select("proxima_fecha")
      .eq("id", sugerida.id)
      .single();
    comprobar(
      trasConfirmar.proxima_fecha !== fechaAntes,
      "confirmar AVANZA la proxima fecha en la misma operacion",
      `${fechaAntes} -> ${trasConfirmar.proxima_fecha}`,
    );

    const { data: movConfirmado } = await u.cliente
      .from("movimientos")
      .select("monto::text,plantilla_recurrente_id")
      .eq("plantilla_recurrente_id", sugerida.id);
    comprobar(
      (movConfirmado ?? []).length === 1 && movConfirmado[0].monto === "2345.67",
      "registra el monto REAL que confirmo el usuario, no el de la plantilla",
      JSON.stringify((movConfirmado ?? []).map((m) => m.monto)),
    );

    const montoInvalido = await u.cliente.rpc("fn_confirmar_ocurrencia", {
      p_plantilla_id: sugerida.id,
      p_monto: "0",
    });
    comprobar(!!montoInvalido.error, "un monto de cero queda rechazado");

    // ── RLS ──
    const otro = await crearUsuarioConEspacioListo({ etiqueta: "recurrente-b" });
    const { data: ajenas } = await otro.cliente
      .from("plantillas_recurrentes")
      .select("id")
      .eq("espacio_id", u.espacioId);
    comprobar((ajenas ?? []).length === 0, "RLS oculta las plantillas de otro espacio");
  } finally {
    await pg.end();
    await limpiarResiduos({ verboso: false });
  }

  console.log(fallos ? `\n${fallos} FALLO(S)` : "\nTransacciones programadas: todo correcto.");
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
