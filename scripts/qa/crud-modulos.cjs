/**
 * Verificación CRUD del resto de módulos: cuentas, categorías, metas, deudas,
 * tarjetas de crédito, presupuesto, cierre de periodo y eliminación de cuenta.
 *
 * Mismas reglas que `crud-movimientos.cjs`: sesión de usuario desechable, RLS
 * real, y verificación por SQL directo.
 *
 *   node scripts/qa/crud-modulos.cjs
 */
const {
  conectarPg,
  crearUsuarioConEspacioListo,
  limpiarResiduos,
  snapshotEspaciosReales,
  compararSnapshots,
  admin,
} = require("./harness.cjs");

let fallos = 0;
let pruebas = 0;

function ok(nombre, condicion, detalle = "") {
  pruebas++;
  if (!condicion) fallos++;
  console.log(`  ${condicion ? "✓" : "✗"} ${nombre}${detalle ? ` — ${detalle}` : ""}`);
}
function eq(nombre, obtenido, esperado) {
  ok(nombre, String(obtenido) === String(esperado), `esperaba ${esperado}, obtuvo ${obtenido}`);
}
function seccion(t) {
  console.log(`\n── ${t} ──`);
}

(async () => {
  const pg = await conectarPg();
  // Se limpia ANTES de fijar la linea base: si una corrida anterior murio a
  // mitad, sus residuos entrarian al snapshot como si fueran datos reales y el
  // invariante final compararia contra una base contaminada.
  await limpiarResiduos({ verboso: false });
  const antes = await snapshotEspaciosReales(pg);
  let usuarioId = null;

  try {
    const u = await crearUsuarioConEspacioListo({ etiqueta: "mod", saldoInicial: "100000.00" });
    const { cliente, espacioId } = u;
    usuarioId = u.id;

    const unaFila = async (sql, params) => (await pg.query(sql, params)).rows[0];
    const contar = async (tabla, extra = "") =>
      Number(
        (
          await pg.query(
            `select count(*)::int c from ${tabla} where espacio_id=$1 ${extra}`,
            [espacioId],
          )
        ).rows[0].c,
      );

    const cuentaPrincipal = await unaFila(
      "select id, moneda_id from cuentas where espacio_id=$1 limit 1",
      [espacioId],
    );

    // ───────────────────────────── CUENTAS ─────────────────────────────
    seccion("Cuentas");

    const { data: efectivo, error: eCrear } = await cliente
      .from("cuentas")
      .insert({
        espacio_id: espacioId,
        nombre: "Efectivo QA",
        tipo: "efectivo",
        saldo_actual: "3000.00",
        moneda_id: cuentaPrincipal.moneda_id,
      })
      .select("id")
      .single();
    ok("se crea una cuenta", !eCrear, eCrear?.message ?? "");

    const { error: eEditarCuenta } = await cliente
      .from("cuentas")
      .update({ nombre: "Efectivo QA (renombrado)", color: "#123456" })
      .eq("id", efectivo.id);
    ok("se edita una cuenta", !eEditarCuenta, eEditarCuenta?.message ?? "");
    eq(
      "el cambio persiste",
      (await unaFila("select nombre from cuentas where id=$1", [efectivo.id])).nombre,
      "Efectivo QA (renombrado)",
    );

    // Un bolsillo virtual debe colgar de una cuenta padre.
    const { data: bolsillo, error: eBolsillo } = await cliente
      .from("cuentas")
      .insert({
        espacio_id: espacioId,
        nombre: "Bolsillo QA",
        tipo: "bolsillo_virtual",
        saldo_actual: "0",
        moneda_id: cuentaPrincipal.moneda_id,
        cuenta_padre_id: cuentaPrincipal.id,
      })
      .select("id")
      .single();
    ok("se crea un bolsillo virtual con cuenta padre", !eBolsillo, eBolsillo?.message ?? "");

    const { error: eBolsilloHuerfano } = await cliente.from("cuentas").insert({
      espacio_id: espacioId,
      nombre: "Bolsillo huérfano QA",
      tipo: "bolsillo_virtual",
      saldo_actual: "0",
      moneda_id: cuentaPrincipal.moneda_id,
    });
    ok(
      "un bolsillo sin cuenta padre es rechazado",
      !!eBolsilloHuerfano,
      eBolsilloHuerfano ? "rechazado correctamente" : "SE ACEPTÓ, no debería",
    );

    const { error: eArchivar } = await cliente
      .from("cuentas")
      .update({ estado: "archivado", motivo_estado: "QA" })
      .eq("id", efectivo.id);
    ok("se archiva una cuenta (soft delete)", !eArchivar, eArchivar?.message ?? "");
    eq(
      "la cuenta archivada sigue en la base",
      (await unaFila("select estado from cuentas where id=$1", [efectivo.id])).estado,
      "archivado",
    );

    // ─────────────────────────── CATEGORÍAS ────────────────────────────
    seccion("Categorías");

    const catsAntes = await contar("categorias");
    const { data: catNueva, error: eCat } = await cliente
      .from("categorias")
      .insert({
        espacio_id: espacioId,
        nombre: "Categoría QA",
        tipo: "gasto",
        macro_categoria: "deseo",
        orden: 999,
      })
      .select("id")
      .single();
    ok("se crea una categoría", !eCat, eCat?.message ?? "");

    const { data: subcat, error: eSub } = await cliente
      .from("categorias")
      .insert({
        espacio_id: espacioId,
        nombre: "Subcategoría QA",
        tipo: "gasto",
        macro_categoria: "deseo",
        categoria_padre_id: catNueva.id,
        orden: 1,
      })
      .select("id")
      .single();
    ok("se crea una subcategoría colgando de ella", !eSub, eSub?.message ?? "");
    eq("el árbol crece en 2", await contar("categorias"), catsAntes + 2);

    await cliente.from("categorias").update({ estado: "archivado" }).eq("id", subcat.id);
    eq(
      "se archiva una subcategoría sin borrarla",
      (await unaFila("select estado from categorias where id=$1", [subcat.id])).estado,
      "archivado",
    );

    // ──────────────────────────── METAS ────────────────────────────────
    seccion("Metas de ahorro");

    const { data: meta, error: eMeta } = await cliente
      .from("objetivos_ahorro")
      .insert({
        espacio_id: espacioId,
        tipo: "meta_compra",
        nombre: "Viaje QA",
        monto_objetivo: "60000.00",
        fecha_objetivo: "2027-06-30",
        prioridad: 1,
        bolsillo_cuenta_id: bolsillo.id,
        icono: "plane",
        color: "#2867e4",
      })
      .select("id")
      .single();
    ok("se crea una meta de ahorro", !eMeta, eMeta?.message ?? "");

    // Aportar a la meta = transferencia interna hacia su bolsillo.
    const { error: eAporte } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "transferencia_interna",
      fecha: "2026-08-15",
      descripcion: "Aporte a Viaje QA",
      monto: "15000.00",
      cuenta_origen_id: cuentaPrincipal.id,
      cuenta_destino_id: bolsillo.id,
    });
    ok("se aporta a la meta vía transferencia interna", !eAporte, eAporte?.message ?? "");
    eq(
      "el bolsillo de la meta refleja el aporte",
      (await unaFila("select saldo_actual::text s from cuentas where id=$1", [bolsillo.id])).s,
      "15000.00",
    );

    const progreso = await unaFila(
      "select * from v_objetivos_ahorro_progreso where objetivo_ahorro_id=$1",
      [meta.id],
    );
    ok("la vista de progreso calcula la meta", !!progreso, progreso ? "" : "sin fila");

    const { error: eEditarMeta } = await cliente
      .from("objetivos_ahorro")
      .update({ monto_objetivo: "75000.00", nombre: "Viaje QA (ampliado)" })
      .eq("id", meta.id);
    ok("se edita la meta", !eEditarMeta, eEditarMeta?.message ?? "");

    await cliente.from("objetivos_ahorro").update({ estado: "archivado" }).eq("id", meta.id);
    eq(
      "se archiva la meta sin borrarla",
      (await unaFila("select estado from objetivos_ahorro where id=$1", [meta.id])).estado,
      "archivado",
    );

    // ──────────────────────────── DEUDAS ───────────────────────────────
    seccion("Deudas y amortización");

    const { data: deuda, error: eDeuda } = await cliente
      .from("deudas")
      .insert({
        espacio_id: espacioId,
        tipo: "prestamo_personal",
        nombre: "Préstamo QA",
        entidad_acreedora: "Banco QA",
        monto_principal_original: "120000.00",
        // `saldo_actual` se OMITE a propósito, igual que hace la app
        // (`crearDeudaAction`). La columna es NOT NULL y sin DEFAULT, así que
        // llega NULL al trigger BEFORE INSERT `trg_deudas_inicializar_saldo`,
        // que la rellena con el principal. Pasar "0" explícitamente lo
        // desactiva y la deuda nacería en cero.
        moneda_id: cuentaPrincipal.moneda_id,
        tasa_valor: "18.00",
        tasa_tipo: "nominal",
        tasa_capitalizacion: "mensual",
        sistema_amortizacion: "frances",
        plazo_meses: 24,
        dia_pago: 5,
      })
      .select("id")
      .single();
    ok("se crea una deuda", !eDeuda, eDeuda?.message ?? "");

    // `trg_deudas_inicializar_saldo` debe dejar el saldo igual al principal.
    eq(
      "el trigger inicializa el saldo con el principal",
      (await unaFila("select saldo_actual::text s from deudas where id=$1", [deuda.id])).s,
      "120000.00",
    );

    // Un pago de deuda separa interés de capital — regla del proyecto.
    const { error: ePagoSinSplit } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "pago_deuda",
      fecha: "2026-09-05",
      descripcion: "Pago sin desglose QA",
      monto: "6000.00",
      cuenta_origen_id: cuentaPrincipal.id,
      deuda_id: deuda.id,
    });
    ok(
      "un pago de deuda SIN desglose interés/capital es rechazado",
      !!ePagoSinSplit,
      ePagoSinSplit ? "rechazado correctamente" : "SE ACEPTÓ, no debería",
    );

    const { error: ePagoDescuadrado } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "pago_deuda",
      fecha: "2026-09-05",
      descripcion: "Pago descuadrado QA",
      monto: "6000.00",
      monto_interes: "1800.00",
      monto_capital: "1000.00", // 1800 + 1000 ≠ 6000
      cuenta_origen_id: cuentaPrincipal.id,
      deuda_id: deuda.id,
    });
    ok(
      "un pago cuyo interés + capital ≠ monto es rechazado",
      !!ePagoDescuadrado,
      ePagoDescuadrado ? "rechazado correctamente" : "SE ACEPTÓ, no debería",
    );

    const saldoAntesPago = (
      await unaFila("select saldo_actual::text s from cuentas where id=$1", [cuentaPrincipal.id])
    ).s;

    const { error: ePago } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "pago_deuda",
      fecha: "2026-09-05",
      descripcion: "Cuota 1 Préstamo QA",
      monto: "6000.00",
      monto_interes: "1800.00",
      monto_capital: "4200.00",
      cuenta_origen_id: cuentaPrincipal.id,
      deuda_id: deuda.id,
    });
    ok("se registra un pago de deuda con desglose", !ePago, ePago?.message ?? "");

    eq(
      "la cuenta paga la cuota COMPLETA (interés + capital)",
      (await unaFila("select saldo_actual::text s from cuentas where id=$1", [cuentaPrincipal.id])).s,
      (Number(saldoAntesPago) - 6000).toFixed(2),
    );
    eq(
      "la deuda baja SOLO por el capital, no por el interés",
      (await unaFila("select saldo_actual::text s from deudas where id=$1", [deuda.id])).s,
      "115800.00",
    );

    // ─────────────────────── TARJETAS DE CRÉDITO ───────────────────────
    seccion("Tarjetas de crédito");

    // `deudas_monto_principal_original_check` exige > 0, así que una tarjeta
    // nueva usa su límite como principal y arranca con saldo 0 explícito.
    const { data: deudaTarjeta, error: eDeudaTarjeta } = await cliente
      .from("deudas")
      .insert({
        espacio_id: espacioId,
        tipo: "tarjeta_credito",
        nombre: "Tarjeta QA",
        monto_principal_original: "50000.00",
        saldo_actual: "0",
        moneda_id: cuentaPrincipal.moneda_id,
        tasa_valor: "60.00",
        tasa_tipo: "nominal",
      })
      .select("id")
      .single();
    ok("se crea la deuda de respaldo de la tarjeta", !eDeudaTarjeta, eDeudaTarjeta?.message ?? "");

    const { data: tarjeta, error: eTarjeta } = await cliente
      .from("tarjetas_credito")
      .insert({
        espacio_id: espacioId,
        deuda_id: deudaTarjeta.id,
        emisor: "Banco QA",
        red: "visa",
        limite_credito: "50000.00",
        dia_corte: 20,
        dia_pago: 10,
        formula_minimo_pct_capital: "5.00",
        formula_minimo_cargo_fijo: "0",
        formula_minimo_incluye_interes: true,
      })
      .select("id")
      .single();
    ok("se crea una tarjeta de crédito", !eTarjeta, eTarjeta?.message ?? "");

    const { error: eConsumo } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "gasto",
      fecha: "2026-08-18",
      descripcion: "Compra con tarjeta QA",
      monto: "8000.00",
      tarjeta_id: tarjeta.id,
      categoria_id: catNueva.id,
    });
    ok("se registra un consumo con tarjeta", !eConsumo, eConsumo?.message ?? "");
    eq(
      "el consumo aumenta la deuda de la tarjeta, no toca cuentas",
      (await unaFila("select saldo_actual::text s from deudas where id=$1", [deudaTarjeta.id])).s,
      "8000.00",
    );

    const { error: eGastoDoble } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "gasto",
      fecha: "2026-08-18",
      descripcion: "Gasto con cuenta Y tarjeta QA",
      monto: "100.00",
      cuenta_origen_id: cuentaPrincipal.id,
      tarjeta_id: tarjeta.id,
    });
    ok(
      "un gasto con cuenta Y tarjeta a la vez es rechazado",
      !!eGastoDoble,
      eGastoDoble ? "rechazado correctamente" : "SE ACEPTÓ, no debería",
    );

    const util = await unaFila("select * from v_tarjetas_utilizacion where tarjeta_id=$1", [tarjeta.id]);
    ok("la vista de utilización calcula la tarjeta", !!util, util ? "" : "sin fila");

    // ────────────────────────── PRESUPUESTO ────────────────────────────
    seccion("Presupuesto");

    const { data: presupuesto, error: ePres } = await cliente
      .from("presupuestos")
      .insert({
        espacio_id: espacioId,
        periodo: "mensual",
        fecha_inicio: "2026-08-01",
        fecha_fin: "2026-08-31",
      })
      .select("id")
      .single();
    ok("se crea un presupuesto mensual", !ePres, ePres?.message ?? "");

    const { error: eLinea } = await cliente.from("presupuesto_lineas").insert({
      presupuesto_id: presupuesto.id,
      categoria_id: catNueva.id,
      modo_asignacion: "monto_fijo",
      monto_fijo: "10000.00",
      rollover: true,
      prioridad: 1,
    });
    ok("se agrega una línea de presupuesto", !eLinea, eLinea?.message ?? "");

    const ejecucion = await unaFila(
      "select * from v_presupuesto_lineas_ejecucion where presupuesto_id=$1 limit 1",
      [presupuesto.id],
    );
    ok("la vista de ejecución cruza presupuesto contra gasto real", !!ejecucion);

    // ─────────────────── CIERRE Y REAPERTURA DE PERIODO ─────────────────
    seccion("Cierre de periodo");

    const { data: periodo, error: ePeriodo } = await cliente
      .from("periodos_cierre")
      .insert({
        espacio_id: espacioId,
        fecha_inicio: "2026-08-01",
        fecha_fin: "2026-08-31",
        tipo: "mensual",
        estado_cierre: "abierto",
      })
      .select("id")
      .single();
    ok("se abre un periodo", !ePeriodo, ePeriodo?.message ?? "");

    const { error: eCerrar } = await cliente
      .from("periodos_cierre")
      .update({ estado_cierre: "cerrado", fecha_cierre: new Date().toISOString() })
      .eq("id", periodo.id);
    ok("se cierra el periodo", !eCerrar, eCerrar?.message ?? "");

    // El trigger `trg_movimientos_bloquear_periodo_cerrado` debe impedir
    // cualquier escritura con fecha dentro del periodo cerrado.
    const { error: eMovEnCerrado } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "gasto",
      fecha: "2026-08-20",
      descripcion: "Gasto en periodo cerrado QA",
      monto: "500.00",
      cuenta_origen_id: cuentaPrincipal.id,
      categoria_id: catNueva.id,
    });
    ok(
      "NO se puede registrar un movimiento dentro de un periodo cerrado",
      !!eMovEnCerrado,
      eMovEnCerrado ? "bloqueado por el trigger" : "SE ACEPTÓ, no debería",
    );

    const { error: eFueraDelCerrado } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "gasto",
      fecha: "2026-09-20",
      descripcion: "Gasto fuera del periodo cerrado QA",
      monto: "500.00",
      cuenta_origen_id: cuentaPrincipal.id,
      categoria_id: catNueva.id,
    });
    ok(
      "sí se puede registrar fuera del periodo cerrado",
      !eFueraDelCerrado,
      eFueraDelCerrado?.message ?? "",
    );

    const { error: eReabrir } = await cliente
      .from("periodos_cierre")
      .update({ estado_cierre: "abierto", reabierto: true, motivo_reapertura: "QA" })
      .eq("id", periodo.id);
    ok("se reabre el periodo cerrado", !eReabrir, eReabrir?.message ?? "");

    const { error: eTrasReapertura } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "gasto",
      fecha: "2026-08-21",
      descripcion: "Gasto tras reapertura QA",
      monto: "700.00",
      cuenta_origen_id: cuentaPrincipal.id,
      categoria_id: catNueva.id,
    });
    ok(
      "tras reabrir, vuelve a admitir movimientos en esas fechas",
      !eTrasReapertura,
      eTrasReapertura?.message ?? "",
    );

    // ── Todo codigo de KPI que el cierre emite existe en el catalogo ──
    //
    // `kpi_valores_snapshot.kpi_codigo` tiene FK a `kpi_catalogo(codigo)`, asi
    // que un codigo mal escrito no degrada: revienta el cierre entero, y solo
    // el mes que alguien intente cerrarlo. Esta comprobacion lo dice antes.
    //
    // Existe porque paso: al ampliar el cierre al catalogo de 5.11 se escribio
    // `gasto_hormiga` cuando la tabla dice `gasto_hormiga_mensual`. Ni el build,
    // ni los tipos, ni Vitest podian verlo — el codigo es una cadena de texto y
    // el catalogo vive en la base.
    const CODIGOS_QUE_EMITE_EL_CIERRE = [
      "balance_mes",
      "patrimonio_neto",
      "tasa_ahorro",
      "cobertura_fondo_emergencia",
      "dti",
      "score_salud",
      "utilizacion_credito",
      "ejecucion_presupuesto",
      "liquidez",
      "endeudamiento_patrimonial",
      "gasto_hormiga_mensual",
    ];
    const { data: catalogoKpi } = await cliente.from("kpi_catalogo").select("codigo");
    const codigosCatalogo = new Set((catalogoKpi ?? []).map((k) => k.codigo));
    const huerfanos = CODIGOS_QUE_EMITE_EL_CIERRE.filter((c) => !codigosCatalogo.has(c));
    ok(
      "todo codigo de KPI que el cierre guarda existe en kpi_catalogo",
      huerfanos.length === 0,
      huerfanos.length ? "sin catalogo: " + huerfanos.join(", ") : `${CODIGOS_QUE_EMITE_EL_CIERRE.length} codigos`,
    );

    // Y la contraprueba: que la FK de verdad rechaza uno inventado. Sin esto,
    // la asercion de arriba tambien pasaria si la FK no existiera.
    const { error: eKpiInventado } = await cliente.from("kpi_valores_snapshot").insert({
      espacio_id: espacioId,
      kpi_codigo: "kpi_que_no_existe",
      cierre_mensual_id: periodo.id,
      valor: "1",
    });
    ok(
      "un codigo de KPI fuera del catalogo queda rechazado por la FK",
      !!eKpiInventado,
      eKpiInventado ? "rechazado" : "SE ACEPTO, no deberia",
    );

    // ── Reabrir y volver a cerrar SI genera snapshot nuevo ──
    //
    // `PENDIENTES.md` daba este caso por roto: "patrimonio_snapshots y
    // kpi_valores_snapshot son inmutables por diseno y sus columnas unique
    // bloquean la segunda fila". Medido contra la base, es FALSO: las dos
    // tablas tienen indices unicos PARCIALES —`where estado = 'activo'`—, asi
    // que anular el viejo libera el hueco. Lo que faltaba no era el arreglo,
    // era la prueba: nadie habia recorrido el ciclo entero.
    //
    // Esta comprobacion existe para que convertir cualquiera de esos dos
    // indices en un `unique` de tabla —que es lo natural si alguien los
    // reescribe sin leer esto— se ponga en rojo en vez de romper el recierre en
    // produccion.
    const { data: snapViejo } = await cliente
      .from("patrimonio_snapshots")
      .insert({
        espacio_id: espacioId,
        fecha_corte: "2026-08-31",
        total_activos: "1000.00",
        total_pasivos: "0.00",
        detalle: [],
        cierre_mensual_id: periodo.id,
      })
      .select("id")
      .single();
    ok("se guarda el snapshot del primer cierre", !!snapViejo?.id);

    const marcaRecierre = new Date().toISOString();
    const { data: anulados } = await cliente
      .from("patrimonio_snapshots")
      .update({ estado: "anulado", fecha_estado: marcaRecierre, motivo_estado: "QA recierre" })
      .eq("cierre_mensual_id", periodo.id)
      .eq("estado", "activo")
      .select("id");
    ok(
      "al recerrar, el snapshot anterior se ANULA (no se borra)",
      (anulados ?? []).length === 1,
      `${(anulados ?? []).length} anulado(s)`,
    );

    const { data: snapNuevo, error: eSnapNuevo } = await cliente
      .from("patrimonio_snapshots")
      .insert({
        espacio_id: espacioId,
        fecha_corte: "2026-08-31",
        total_activos: "2000.00",
        total_pasivos: "0.00",
        detalle: [],
        cierre_mensual_id: periodo.id,
      })
      .select("id")
      .single();
    ok(
      "y entra un snapshot NUEVO con la misma fecha de corte",
      !eSnapNuevo && !!snapNuevo?.id && snapNuevo.id !== snapViejo?.id,
      eSnapNuevo?.message ?? "",
    );

    const { data: ambos } = await cliente
      .from("patrimonio_snapshots")
      .select("estado,total_activos::text")
      .eq("cierre_mensual_id", periodo.id);
    const activosDelPeriodo = (ambos ?? []).filter((x) => x.estado === "activo");
    ok(
      "queda UN solo snapshot activo, y es el nuevo",
      activosDelPeriodo.length === 1 && activosDelPeriodo[0].total_activos === "2000.00",
      JSON.stringify(ambos),
    );
    ok(
      "el anulado sigue siendo consultable: el historico no se pierde",
      (ambos ?? []).some((x) => x.estado === "anulado" && x.total_activos === "1000.00"),
    );

    // ── Checklist Kakeibo del cierre (5.19 paso 2) ──
    //
    // `kakeibo_reflexion` es jsonb libre. Lo que hay que comprobar contra la
    // base REAL es lo que Vitest no puede: que la columna existe, que la RLS
    // deja escribirla, y que lo escrito vuelve tal cual. `normalizarReflexion`
    // recorta antes de llegar aqui, pero un jsonb que no se puede releer es
    // otra forma de guardar en verde y no guardar nada.
    const { error: eReflexion } = await cliente
      .from("periodos_cierre")
      .update({
        kakeibo_reflexion: {
          tengo: "45 mil entre las dos cuentas",
          mejorar: "Cocinar los domingos",
        },
      })
      .eq("id", periodo.id);
    ok("se guarda la reflexion Kakeibo del periodo", !eReflexion, eReflexion?.message ?? "");

    const { data: conReflexion } = await cliente
      .from("periodos_cierre")
      .select("kakeibo_reflexion")
      .eq("id", periodo.id)
      .single();
    ok(
      "y vuelve a leerse tal cual se escribio",
      conReflexion?.kakeibo_reflexion?.mejorar === "Cocinar los domingos",
      JSON.stringify(conReflexion?.kakeibo_reflexion),
    );

    // Contestar solo algunas preguntas es valido: el cierre es sugerido, no
    // forzoso, y el checklist tambien.
    ok(
      "las preguntas sin contestar no ocupan sitio",
      conReflexion?.kakeibo_reflexion?.ahorrar === undefined,
    );

    // El interruptor de 5.19 ("si esta activo") vive en el catalogo, no cableado.
    const { data: paramChecklist } = await cliente
      .from("parametros_catalogo")
      .select("clave,tipo_dato,valor_default")
      .eq("clave", "cierre.kakeibo.checklist")
      .maybeSingle();
    ok(
      "el checklist Kakeibo es un parametro configurable, no un numero magico",
      !!paramChecklist && paramChecklist.tipo_dato === "booleano",
      JSON.stringify(paramChecklist),
    );

    // ─────────────────── ELIMINACIÓN DE CUENTA (destructivo) ───────────
    seccion("Eliminación de la cuenta de usuario");

    const filasAntes = await contar("movimientos");
    ok("el espacio tiene datos antes de borrar", filasAntes > 0, `${filasAntes} movimientos`);

    const { error: eBorrarUsuario } = await admin.auth.admin.deleteUser(usuarioId);
    ok("se elimina la identidad de Auth", !eBorrarUsuario, eBorrarUsuario?.message ?? "");
    usuarioId = null;

    const { rows: authRestante } = await pg.query(
      "select count(*)::int c from auth.users where id=$1",
      [u.id],
    );
    eq("la identidad ya no existe en auth.users", authRestante[0].c, 0);

    // La bitácora sobrevive con `usuario_id` a NULL — el FK es ON DELETE SET
    // NULL desde 20260723192627. Sin eso, borrar la cuenta fallaba para
    // cualquier usuario con al menos un movimiento registrado.
    const { rows: bitacoraViva } = await pg.query(
      "select count(*)::int c from bitacora_cambios where espacio_id=$1",
      [espacioId],
    );
    ok(
      "la bitácora sobrevive al borrado del usuario",
      bitacoraViva[0].c > 0,
      `${bitacoraViva[0].c} entradas conservadas`,
    );
  } catch (e) {
    console.error("\nERROR:", e.message);
    fallos++;
  } finally {
    seccion("Limpieza");
    await limpiarResiduos();
    const despues = await snapshotEspaciosReales(pg, antes.idsReales);
    const dif = compararSnapshots(antes, despues);
    ok("los datos reales quedaron intactos", dif.length === 0, dif.join("; "));
    await pg.end();
  }

  console.log(
    `\n${fallos === 0 ? "VERDE" : "ROJO"} — ${pruebas - fallos}/${pruebas} comprobaciones\n`,
  );
  process.exitCode = fallos === 0 ? 0 : 1;
})();
