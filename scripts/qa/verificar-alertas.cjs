/**
 * Verifica el motor de alertas contra la base REAL.
 *
 * Lo que se comprueba aquí no se puede comprobar con Vitest: son garantías de
 * la base de datos (SECURITY DEFINER, RLS, membresía), no fórmulas puras.
 *
 *   node scripts/qa/verificar-alertas.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo, limpiarResiduos } = require("./harness.cjs");

let fallos = 0;
const comprobar = (ok, etiqueta, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "ok   " : "FALLA"}  ${etiqueta}${detalle ? "  -> " + detalle : ""}`);
};

(async () => {
  const a = await crearUsuarioConEspacioListo({ etiqueta: "alerta-a" });
  const b = await crearUsuarioConEspacioListo({ etiqueta: "alerta-b" });

  try {
    // ── Las 4 condiciones implementadas disparan de verdad ──
    //
    // Sin esto solo se probaría que el evaluador no revienta. Se siembran las
    // condiciones con fechas relativas a HOY para que la prueba no caduque el
    // día 6 del mes.
    const hoy = new Date().getDate();
    const { data: monedaFila } = await a.cliente
      .from("cuentas").select("moneda_id").eq("espacio_id", a.espacioId).limit(1).single();

    // (1) Deuda cuya cuota vence HOY.
    await a.cliente.from("deudas").insert({
      espacio_id: a.espacioId, tipo: "prestamo_personal", nombre: "Prestamo QA",
      monto_principal_original: "100000.00", saldo_actual: "80000.00",
      moneda_id: monedaFila.moneda_id, dia_pago: hoy,
    });

    // (2)+(3) Tarjeta que corta HOY y esta al 90% de su limite.
    const { data: deudaTarjeta } = await a.cliente.from("deudas").insert({
      espacio_id: a.espacioId, tipo: "tarjeta_credito", nombre: "Tarjeta QA",
      monto_principal_original: "50000.00", saldo_actual: "45000.00",
      moneda_id: monedaFila.moneda_id,
    }).select("id").single();

    await a.cliente.from("tarjetas_credito").insert({
      espacio_id: a.espacioId, deuda_id: deudaTarjeta.id, emisor: "Banco QA",
      limite_credito: "50000.00", dia_corte: hoy, dia_pago: hoy, alias: "Visa QA",
    });

    // (4) Linea de presupuesto ya superada.
    const primerDia = new Date(); primerDia.setDate(1);
    const ultimoDia = new Date(primerDia.getFullYear(), primerDia.getMonth() + 1, 0);
    const iso = (d) => d.toISOString().slice(0, 10);

    const { data: catGasto } = await a.cliente
      .from("categorias").select("id").eq("espacio_id", a.espacioId)
      .eq("tipo", "gasto").not("categoria_padre_id", "is", null).limit(1).single();

    const { data: presupuesto } = await a.cliente.from("presupuestos").insert({
      espacio_id: a.espacioId, periodo: "mensual",
      fecha_inicio: iso(primerDia), fecha_fin: iso(ultimoDia),
    }).select("id").single();

    await a.cliente.from("presupuesto_lineas").insert({
      presupuesto_id: presupuesto.id, categoria_id: catGasto.id,
      modo_asignacion: "monto_fijo", monto_fijo: "1000.00",
    });

    const { data: cuentaGasto } = await a.cliente
      .from("cuentas").select("id").eq("espacio_id", a.espacioId).limit(1).single();

    await a.cliente.from("movimientos").insert({
      espacio_id: a.espacioId, tipo: "gasto", fecha: new Date().toISOString(),
      monto: "1500.00", descripcion: "Gasto que revienta el presupuesto",
      cuenta_origen_id: cuentaGasto.id, categoria_id: catGasto.id,
    });

    const disparo = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    comprobar(!disparo.error, "evaluar con condiciones sembradas", disparo.error?.message);

    const { data: generadas } = await a.cliente
      .from("alertas_generadas").select("codigo,severidad").eq("espacio_id", a.espacioId);
    const codigos = new Set((generadas ?? []).map((x) => x.codigo));

    for (const esperado of [
      "pago_prestamo_proximo",
      "corte_tarjeta",
      "utilizacion_alta",
      "presupuesto_al_limite",
    ]) {
      comprobar(codigos.has(esperado), `dispara ${esperado}`);
    }

    comprobar(
      (generadas ?? []).some((x) => x.codigo === "utilizacion_alta" && x.severidad === "critica"),
      "la utilizacion alta se marca como critica",
    );

    // ── Aislamiento del evaluador ──
    const propio = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    comprobar(!propio.error, "evaluar su propio espacio", propio.error?.message ?? `${propio.data} alerta(s)`);

    const ajeno = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: b.espacioId });
    comprobar(
      !!ajeno.error && /no perteneces/i.test(ajeno.error.message),
      "evaluar un espacio AJENO queda rechazado",
      ajeno.error?.message ?? `devolvio ${ajeno.data}`,
    );

    const global = await a.cliente.rpc("fn_evaluar_alertas", {});
    comprobar(
      !!global.error,
      "evaluar TODOS los espacios desde una sesion queda rechazado",
      global.error?.message ?? `devolvio ${global.data}`,
    );

    // ── La bandeja no se puede fabricar desde el cliente ──
    const inventada = await a.cliente.from("alertas_generadas").insert({
      espacio_id: a.espacioId,
      codigo: "inventada",
      titulo: "Tu tarjeta esta al 99%",
      cuerpo: "Alerta fabricada por el cliente",
      clave_ocurrencia: "inventada:" + Date.now(),
    });
    comprobar(!!inventada.error, "el cliente NO puede insertar alertas", inventada.error?.message ?? "la inserto");

    // ── Idempotencia: evaluar dos veces no duplica ──
    await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    const { count } = await a.cliente
      .from("alertas_generadas")
      .select("id", { count: "exact", head: true })
      .eq("espacio_id", a.espacioId);
    const segunda = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    const { count: despues } = await a.cliente
      .from("alertas_generadas")
      .select("id", { count: "exact", head: true })
      .eq("espacio_id", a.espacioId);
    comprobar(count === despues && segunda.data === 0, "evaluar dos veces no duplica", `${count} -> ${despues}`);

    // ── Un espacio no ve la bandeja del otro ──
    const cruzado = await b.cliente
      .from("alertas_generadas")
      .select("id")
      .eq("espacio_id", a.espacioId);
    comprobar((cruzado.data ?? []).length === 0, "RLS oculta la bandeja de otro espacio");

    // ── Suscripciones push: solo las propias ──
    const sus = await a.cliente.from("suscripciones_push").insert({
      espacio_id: a.espacioId,
      usuario_id: a.id,
      endpoint: "https://example.test/" + Date.now(),
      p256dh: "clave-de-prueba",
      auth: "auth-de-prueba",
    });
    comprobar(!sus.error, "registrar una suscripcion push propia", sus.error?.message);

    const susAjena = await b.cliente.from("suscripciones_push").insert({
      espacio_id: a.espacioId,
      usuario_id: a.id,
      endpoint: "https://example.test/ajena-" + Date.now(),
      p256dh: "x",
      auth: "y",
    });
    comprobar(!!susAjena.error, "registrar una suscripcion a nombre de otro queda rechazado");
  } finally {
    await limpiarResiduos({ verboso: false });
  }

  console.log(fallos ? `\n${fallos} FALLO(S)` : "\nMotor de alertas: todo correcto.");
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
