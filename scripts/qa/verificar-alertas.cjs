/**
 * Verifica el motor de alertas contra la base REAL.
 *
 * Lo que se comprueba aquí no se puede comprobar con Vitest: son garantías de
 * la base de datos (SECURITY DEFINER, RLS, membresía), no fórmulas puras.
 *
 *   node scripts/qa/verificar-alertas.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo, limpiarResiduos, conectarPg } = require("./harness.cjs");

let fallos = 0;
const comprobar = (ok, etiqueta, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "ok   " : "FALLA"}  ${etiqueta}${detalle ? "  -> " + detalle : ""}`);
};

(async () => {
  const a = await crearUsuarioConEspacioListo({ etiqueta: "alerta-a" });
  const b = await crearUsuarioConEspacioListo({ etiqueta: "alerta-b" });
  // Se usa para preparar estados que la RLS no permite montar desde el cliente
  // (desactivar una regla, envejecer una conciliación, vaciar la bandeja).
  const pg = await conectarPg();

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

    // ══ El evaluador está dirigido por `reglas_alerta` ═══════════════════
    //
    // Estas comprobaciones son la razón de ser de la migración
    // `20260905003000`. Antes el evaluador cableaba las condiciones y
    // `reglas_alerta` estaba vacía: desactivar una regla no hacía nada porque
    // no había regla que desactivar. Si alguien revierte el evaluador a
    // cableado, este bloque se pone rojo.

    const { data: catalogo } = await a.cliente
      .from("alerta_condiciones").select("codigo,activa_por_defecto");
    comprobar(
      (catalogo ?? []).length >= 11,
      "el catalogo declara las 10 condiciones de 5.13 mas saldo_bajo",
      `${(catalogo ?? []).length} condicion(es)`,
    );
    comprobar(
      (catalogo ?? []).some((c) => c.codigo === "gasto_inusual" && !c.activa_por_defecto),
      "gasto_inusual nace APAGADA (es la que mas facil se vuelve ruido)",
    );

    const { data: reglas } = await a.cliente
      .from("reglas_alerta").select("id,codigo,activa,canal,parametros")
      .eq("espacio_id", a.espacioId).eq("estado", "activo");
    comprobar(
      (reglas ?? []).length >= 11,
      "un espacio nace con sus reglas sembradas",
      `${(reglas ?? []).length} regla(s)`,
    );
    comprobar(
      (reglas ?? []).every((r) => Array.isArray(r.canal) && r.canal.includes("in_app")),
      "cada regla nace con al menos el canal in_app",
    );

    // El canal viaja de la regla a la alerta. Sin esto, el despachador no tiene
    // forma de saber por donde debia salir cada aviso — que es exactamente por
    // lo que los parametros `alertas.canal.*` llevaban una fase sin lector.
    const { data: conCanal } = await a.cliente
      .from("alertas_generadas").select("codigo,canal,regla_id")
      .eq("espacio_id", a.espacioId).limit(50);
    comprobar(
      (conCanal ?? []).length > 0 && (conCanal ?? []).every((x) => Array.isArray(x.canal) && x.canal.length > 0),
      "cada alerta guarda el canal por el que debia salir",
    );
    comprobar(
      (conCanal ?? []).every((x) => !!x.regla_id),
      "cada alerta apunta a la regla que la disparo",
    );

    // Un codigo que no esta en el catalogo no entra: la FK lo impide. Sin ella
    // una regla con un codigo mal escrito seria invisible hasta que alguien se
    // preguntara por que no avisa.
    const inventadaRegla = await a.cliente.from("reglas_alerta").insert({
      espacio_id: a.espacioId, codigo: "no_existe_esta_condicion", nombre: "Inventada",
      condicion: { tipo: "x" }, accion: { notificar: true },
    });
    comprobar(
      !!inventadaRegla.error,
      "una regla con codigo fuera del catalogo queda rechazada",
      inventadaRegla.error?.message?.slice(0, 60),
    );

    // ── Desactivar una regla apaga SU aviso y solo el suyo ──
    const reglaCorte = (reglas ?? []).find((r) => r.codigo === "corte_tarjeta");
    await pg.query("delete from alertas_generadas where espacio_id = $1", [a.espacioId]);
    await pg.query("update reglas_alerta set activa = false where id = $1", [reglaCorte.id]);
    await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });

    const { data: sinCorte } = await a.cliente
      .from("alertas_generadas").select("codigo").eq("espacio_id", a.espacioId);
    const codigosSinCorte = new Set((sinCorte ?? []).map((x) => x.codigo));
    comprobar(!codigosSinCorte.has("corte_tarjeta"), "una regla desactivada NO genera su aviso");
    comprobar(
      codigosSinCorte.has("pago_prestamo_proximo"),
      "desactivar una regla no apaga las demas",
    );

    await pg.query("update reglas_alerta set activa = true where id = $1", [reglaCorte.id]);

    // ── El umbral de la REGLA manda, no un parametro global ──
    const reglaUtil = (reglas ?? []).find((r) => r.codigo === "utilizacion_alta");
    await pg.query("delete from alertas_generadas where espacio_id = $1", [a.espacioId]);
    await pg.query(
      `update reglas_alerta set parametros = '{"pct": 99}'::jsonb where id = $1`,
      [reglaUtil.id],
    );
    await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    const { data: conUmbral99 } = await a.cliente
      .from("alertas_generadas").select("codigo").eq("espacio_id", a.espacioId)
      .eq("codigo", "utilizacion_alta");
    comprobar(
      (conUmbral99 ?? []).length === 0,
      "subir el umbral de la regla al 99% silencia una tarjeta al 90%",
    );

    await pg.query(
      `update reglas_alerta set parametros = '{"pct": 50}'::jsonb where id = $1`,
      [reglaUtil.id],
    );
    await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    const { data: conUmbral50 } = await a.cliente
      .from("alertas_generadas").select("codigo").eq("espacio_id", a.espacioId)
      .eq("codigo", "utilizacion_alta");
    comprobar((conUmbral50 ?? []).length > 0, "bajarlo al 50% la vuelve a disparar");

    // ── Una regla rota apaga su condicion, no las otras diez ──
    //
    // Se mete un parametro absurdo a proposito. El evaluador debe seguir
    // devolviendo el resto de avisos: es la diferencia entre "una regla mala" y
    // "la evaluacion nocturna no corrio para nadie", que es como se comportaba
    // la purga de la papelera antes de esta misma fase.
    await pg.query("delete from alertas_generadas where espacio_id = $1", [a.espacioId]);
    await pg.query(
      `update reglas_alerta set parametros = '{"pct": "no-es-un-numero"}'::jsonb where id = $1`,
      [reglaUtil.id],
    );
    const conRota = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    comprobar(!conRota.error, "una regla con parametros basura no tumba la evaluacion", conRota.error?.message);
    const { data: pesePeseRota } = await a.cliente
      .from("alertas_generadas").select("codigo").eq("espacio_id", a.espacioId);
    comprobar(
      new Set((pesePeseRota ?? []).map((x) => x.codigo)).has("pago_prestamo_proximo"),
      "y las demas condiciones siguen avisando",
    );
    await pg.query(
      `update reglas_alerta set parametros = '{"pct": 50}'::jsonb where id = $1`,
      [reglaUtil.id],
    );

    // ── Las condiciones que 5.13 pedia y no existian ──
    await pg.query("delete from alertas_generadas where espacio_id = $1", [a.espacioId]);

    // Una cuenta bancaria sin conciliar desde hace un anio, y con saldo bajo.
    await pg.query(
      `update cuentas set fecha_ultima_conciliacion = current_date - 400, saldo_actual = 10
         where id = $1`,
      [cuentaGasto.id],
    );

    // Una plantilla recurrente que toca manana.
    await pg.query(
      `insert into plantillas_recurrentes
         (espacio_id, tipo, descripcion, monto, cuenta_origen_id, categoria_id,
          frecuencia, intervalo, fecha_inicio, proxima_fecha, modo_generacion, activa)
       values ($1, 'gasto', 'Suscripcion QA', 500, $2, $3, 'mensual', 1,
               current_date, current_date + 1, 'sugerida', true)`,
      [a.espacioId, cuentaGasto.id, catGasto.id],
    );

    await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    const { data: nuevas } = await a.cliente
      .from("alertas_generadas").select("codigo").eq("espacio_id", a.espacioId);
    const codigosNuevos = new Set((nuevas ?? []).map((x) => x.codigo));

    for (const esperado of [
      "pago_tarjeta_vence",
      "saldo_bajo",
      "suscripcion_por_vencer",
      "conciliacion_pendiente",
    ]) {
      comprobar(codigosNuevos.has(esperado), `dispara ${esperado} (nueva en 5.13)`);
    }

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
    await pg.end();
    await limpiarResiduos({ verboso: false });
  }

  console.log(fallos ? `\n${fallos} FALLO(S)` : "\nMotor de alertas: todo correcto.");
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
