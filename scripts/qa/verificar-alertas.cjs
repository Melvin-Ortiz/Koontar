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

    // Y con push, desde `20260906180000`.
    //
    // Antes nacian todas con `{in_app}` a secas, asi que un usuario podia
    // conceder el permiso del navegador, registrar su dispositivo y no recibir
    // NUNCA una notificacion: el despachador solo busca dispositivos si el canal
    // de la regla incluye `push`. Cada pieza reportaba exito y el conjunto no
    // hacia nada.
    //
    // El canal no es la puerta del consentimiento —esa es el permiso del
    // navegador, que no se puede conceder por codigo—; es lo que decide que pasa
    // DESPUES de que el usuario diga que si.
    comprobar(
      (reglas ?? []).every((r) => Array.isArray(r.canal) && r.canal.includes("push")),
      "y con el canal push, para que conceder el permiso baste",
      JSON.stringify((reglas ?? [])[0]?.canal),
    );

    // El correo NO, y es deliberado: falta el dominio remitente, y
    // `alertas_generadas.canal` es historico. Encenderlo ahora dejaria filas
    // afirmando que debieron salir por un canal que no existia.
    comprobar(
      (reglas ?? []).every((r) => Array.isArray(r.canal) && !r.canal.includes("correo")),
      "pero NO con correo: todavia no hay remitente configurado",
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

    // ...pero la comprobacion de arriba pasa por el DEFAULT de la columna.
    //
    // `alertas_generadas.canal` tiene `default '{in_app}'`, asi que "no esta
    // vacio" seguiria siendo cierto aunque el evaluador dejara de copiar el
    // canal de la regla. Verde que no prueba nada, otra vez. Lo unico que lo
    // prueba es poner en una regla un canal que el default NO tiene y buscarlo
    // en el aviso que genere.
    const reglaCanal = (reglas ?? []).find((r) => r.codigo === "pago_prestamo_proximo");
    if (!reglaCanal) {
      comprobar(false, "existe la regla pago_prestamo_proximo para probar el canal");
    } else {
      await pg.query("delete from alertas_generadas where espacio_id = $1", [a.espacioId]);
      await pg.query(
        `update reglas_alerta set canal = '{in_app,push,correo}'::text[] where id = $1`,
        [reglaCanal.id],
      );
      await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });

      const { data: avisoCanal } = await a.cliente
        .from("alertas_generadas").select("canal")
        .eq("espacio_id", a.espacioId).eq("codigo", "pago_prestamo_proximo").limit(1).maybeSingle();
      comprobar(
        Array.isArray(avisoCanal?.canal) && avisoCanal.canal.includes("correo"),
        "el canal del aviso sale de SU regla, no del default de la columna",
        JSON.stringify(avisoCanal?.canal),
      );

      await pg.query(`update reglas_alerta set canal = '{in_app}'::text[] where id = $1`, [
        reglaCanal.id,
      ]);
    }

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

    // ══ Lo que la pantalla de reglas necesita del cliente ════════════════
    //
    // `/configuracion/alertas` edita `reglas_alerta` con la sesion del usuario,
    // no por `pg`. Todo lo de arriba se monta con superusuario, asi que ninguna
    // de esas comprobaciones dice si la pantalla puede escribir de verdad.
    //
    // Y hay una trampa concreta: un `update` de PostgREST que la RLS filtra a
    // cero filas devuelve `error: null`. Es la misma forma de los cuatro fallos
    // de `DESIGN-produccion-v3.md` 0 — algo devuelve verde y no hace nada—,
    // asi que aqui NUNCA se comprueba el codigo de retorno: se relee la fila.

    // (1) El embed con el que la pantalla trae etiqueta y `parametros_schema`.
    //     Si el nombre de la FK cambia, la pantalla se queda sin formulario y
    //     esto es lo unico que lo dice.
    const conCatalogo = await a.cliente
      .from("reglas_alerta")
      .select(
        "id,codigo,parametros,canal,activa," +
          "catalogo:alerta_condiciones!reglas_alerta_codigo_fkey(etiqueta,parametros_schema,orden)",
      )
      .eq("espacio_id", a.espacioId)
      .eq("estado", "activo");
    comprobar(
      !conCatalogo.error && (conCatalogo.data ?? []).length > 0,
      "el cliente puede traer cada regla con su condicion del catalogo",
      conCatalogo.error?.message?.slice(0, 80),
    );
    comprobar(
      (conCatalogo.data ?? []).every(
        (r) => r.catalogo && typeof r.catalogo.etiqueta === "string" && r.catalogo.parametros_schema,
      ),
      "y cada una trae su etiqueta y su parametros_schema",
    );

    // (2) El usuario edita SU regla: umbral, canal e interruptor.
    //
    // Si `saldo_bajo` no estuviera, lo que seguia era un `.eq("id", undefined)`
    // y un TypeError opaco en la linea siguiente: el bloque que existe para
    // diagnosticar reventaba sin decir que faltaba. Se dice.
    const reglaEditable = (conCatalogo.data ?? []).find((r) => r.codigo === "saldo_bajo");
    if (!reglaEditable) {
      comprobar(false, "existe la regla saldo_bajo para probar la edicion desde el cliente");
      throw new Error("sin regla saldo_bajo no hay nada que editar; revisa la siembra del catalogo");
    }
    await a.cliente
      .from("reglas_alerta")
      // Se manda como STRING, que es lo que escribe la pantalla desde que el
      // umbral de dinero dejo de pasar por `number` de JS. `fn_param_regla` lee
      // con `->>`, asi que le da igual — pero conviene que el QA pruebe la forma
      // que la aplicacion usa de verdad, no una comoda.
      .update({ parametros: { monto: "2500.50" }, canal: ["in_app", "push"], activa: false })
      .eq("id", reglaEditable.id);

    const { data: releida } = await a.cliente
      .from("reglas_alerta")
      .select("parametros,canal,activa")
      .eq("id", reglaEditable.id)
      .single();
    comprobar(
      String(releida?.parametros?.monto) === "2500.50",
      "el usuario puede cambiar el umbral de su regla desde el cliente",
      JSON.stringify(releida?.parametros),
    );
    comprobar(
      Array.isArray(releida?.canal) && releida.canal.includes("push"),
      "y anadir el canal push",
      JSON.stringify(releida?.canal),
    );
    comprobar(releida?.activa === false, "y apagarla");

    // (3) La contraprueba de 9.4: prohibido para el vecino, permitido para el
    //     dueno. Sin el paso (2), esta asercion tambien pasaria si la tabla
    //     estuviera cerrada a todo el mundo — y entonces la pantalla no serviria.
    await b.cliente
      .from("reglas_alerta")
      .update({ activa: true, parametros: { monto: "999999" } })
      .eq("id", reglaEditable.id);

    const { data: traselVecino } = await a.cliente
      .from("reglas_alerta")
      .select("parametros,activa")
      .eq("id", reglaEditable.id)
      .single();
    comprobar(
      traselVecino?.activa === false && String(traselVecino?.parametros?.monto) === "2500.50",
      "otro usuario NO puede tocar la regla de este espacio",
      JSON.stringify(traselVecino),
    );

    // (4) El catalogo es de solo lectura: se elige entre lo que el producto
    //     sabe vigilar, no se inventan condiciones.
    const catalogoEscrito = await a.cliente
      .from("alerta_condiciones")
      .update({ etiqueta: "Reescrita por QA" })
      .eq("codigo", "saldo_bajo");
    const { data: catalogoTras } = await a.cliente
      .from("alerta_condiciones")
      .select("etiqueta")
      .eq("codigo", "saldo_bajo")
      .single();
    comprobar(
      catalogoTras?.etiqueta !== "Reescrita por QA",
      "el catalogo de condiciones no se puede reescribir desde el cliente",
      catalogoEscrito.error?.message?.slice(0, 60) ?? "sin error, pero no cambio",
    );

    // Se deja la regla como estaba para no alterar lo que sigue.
    await a.cliente
      .from("reglas_alerta")
      .update({ parametros: { monto: "1000" }, canal: ["in_app"], activa: true })
      .eq("id", reglaEditable.id);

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
