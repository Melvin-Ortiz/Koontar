/**
 * Verificación CRUD del núcleo: movimientos.
 *
 * Se ejecuta con la sesión de un usuario desechable y atraviesa la RLS real. La
 * comprobación NO se hace releyendo con el mismo cliente que escribió, sino por
 * SQL directo: si la capa de lectura tuviera un bug, releer con ella
 * confirmaría su propio error.
 *
 *   node scripts/qa/crud-movimientos.cjs
 */
const {
  conectarPg,
  crearUsuarioConEspacioListo,
  limpiarResiduos,
  snapshotEspaciosReales,
  compararSnapshots,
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

(async () => {
  const pg = await conectarPg();
  // Se limpia ANTES de fijar la linea base: si una corrida anterior murio a
  // mitad, sus residuos entrarian al snapshot como si fueran datos reales y el
  // invariante final compararia contra una base contaminada.
  await limpiarResiduos({ verboso: false });
  const antes = await snapshotEspaciosReales(pg);

  try {
    const u = await crearUsuarioConEspacioListo({ etiqueta: "mov", saldoInicial: "50000.00" });
    const { cliente, espacioId } = u;

    const saldo = async (cuentaId) =>
      (await pg.query("select saldo_actual::text s from cuentas where id=$1", [cuentaId])).rows[0].s;

    const { rows: cuentas } = await pg.query(
      "select id, nombre from cuentas where espacio_id=$1",
      [espacioId],
    );
    const principal = cuentas[0].id;

    const { rows: cats } = await pg.query(
      `select id, nombre, tipo from categorias
       where espacio_id=$1 and categoria_padre_id is not null limit 50`,
      [espacioId],
    );
    const catGasto = cats.find((c) => c.tipo === "gasto");
    const catIngreso = cats.find((c) => c.tipo === "ingreso");

    console.log("\n── Tipo: ingreso ──");
    const { data: ingreso, error: eIngreso } = await cliente
      .from("movimientos")
      .insert({
        espacio_id: espacioId,
        tipo: "ingreso",
        fecha: "2026-08-10",
        descripcion: "Salario QA",
        monto: "12000.00",
        cuenta_destino_id: principal,
        categoria_id: catIngreso?.id ?? null,
      })
      .select("id")
      .single();
    ok("se inserta un ingreso", !eIngreso, eIngreso?.message ?? "");
    eq("el trigger suma al saldo (50000 + 12000)", await saldo(principal), "62000.00");

    console.log("\n── Tipo: gasto ──");
    const { data: gasto, error: eGasto } = await cliente
      .from("movimientos")
      .insert({
        espacio_id: espacioId,
        tipo: "gasto",
        fecha: "2026-08-11",
        descripcion: "Supermercado QA",
        monto: "2500.50",
        cuenta_origen_id: principal,
        categoria_id: catGasto?.id ?? null,
      })
      .select("id")
      .single();
    ok("se inserta un gasto", !eGasto, eGasto?.message ?? "");
    eq("el trigger resta del saldo (62000 - 2500.50)", await saldo(principal), "59499.50");

    console.log("\n── Tipo: transferencia interna ──");
    const { data: segunda, error: eCuenta } = await cliente
      .from("cuentas")
      .insert({
        espacio_id: espacioId,
        nombre: "Ahorros QA",
        tipo: "bancaria",
        saldo_actual: "0",
        moneda_id: (
          await pg.query("select moneda_id from cuentas where id=$1", [principal])
        ).rows[0].moneda_id,
      })
      .select("id")
      .single();
    ok("se crea una segunda cuenta", !eCuenta, eCuenta?.message ?? "");

    const { error: eTransf } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "transferencia_interna",
      fecha: "2026-08-12",
      descripcion: "A ahorros QA",
      monto: "5000.00",
      cuenta_origen_id: principal,
      cuenta_destino_id: segunda.id,
    });
    ok("se inserta una transferencia interna", !eTransf, eTransf?.message ?? "");
    eq("sale de la cuenta origen", await saldo(principal), "54499.50");
    eq("entra a la cuenta destino", await saldo(segunda.id), "5000.00");

    // Regla del proyecto: una transferencia interna NUNCA es un gasto.
    const { rows: gastosDelMes } = await pg.query(
      `select coalesce(sum(monto),0)::text t from movimientos
       where espacio_id=$1 and tipo='gasto' and estado='activo'`,
      [espacioId],
    );
    eq("la transferencia NO cuenta como gasto", gastosDelMes[0].t, "2500.50");

    console.log("\n── Tipo: ajuste ──");
    // El ajuste NO sigue la semántica de los otros cuatro tipos, y es
    // deliberado:
    //   · `chk_movimientos_ajuste_cuenta` exige cuenta_origen_id y prohíbe
    //     destino, así que hay exactamente una ranura de cuenta.
    //   · `chk_movimientos_monto_positivo` EXIME al ajuste: es el único tipo
    //     que admite monto negativo o cero.
    //   · `fn_movimientos_actualizar_saldo_cuentas` tiene una rama propia
    //     (`when tipo = 'ajuste' then new.monto`) que SUMA, mientras gasto,
    //     transferencia y pago_deuda usan `-new.monto`.
    // Conclusión: en un ajuste, `monto` es un delta CON SIGNO aplicado a la
    // cuenta, y `cuenta_origen_id` es simplemente "la cuenta ajustada", no un
    // origen de dinero. Positivo sube el saldo; negativo lo baja.
    const { error: eAjusteAlza } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "ajuste",
      fecha: "2026-08-13",
      descripcion: "Arqueo QA: sobraba efectivo",
      monto: "100.00",
      cuenta_origen_id: principal,
    });
    ok("se inserta un ajuste al alza", !eAjusteAlza, eAjusteAlza?.message ?? "");
    eq("un ajuste positivo SUMA al saldo", await saldo(principal), "54599.50");

    const { error: eAjusteBaja } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "ajuste",
      fecha: "2026-08-13",
      descripcion: "Arqueo QA: faltaba efectivo",
      monto: "-200.00",
      cuenta_origen_id: principal,
    });
    ok("se inserta un ajuste a la baja (monto negativo)", !eAjusteBaja, eAjusteBaja?.message ?? "");
    eq("un ajuste negativo RESTA del saldo", await saldo(principal), "54399.50");

    const { error: eAjusteDestino } = await cliente.from("movimientos").insert({
      espacio_id: espacioId,
      tipo: "ajuste",
      fecha: "2026-08-13",
      descripcion: "Ajuste mal formado QA",
      monto: "50.00",
      cuenta_destino_id: principal,
    });
    ok(
      "un ajuste con cuenta_destino es rechazado por el CHECK",
      !!eAjusteDestino,
      eAjusteDestino ? "rechazado correctamente" : "SE ACEPTÓ, no debería",
    );

    console.log("\n── Edición ──");
    const { error: eEdit } = await cliente
      .from("movimientos")
      .update({ monto: "3000.00", descripcion: "Supermercado QA (corregido)" })
      .eq("id", gasto.id);
    ok("se edita el monto de un gasto", !eEdit, eEdit?.message ?? "");
    // El trigger revierte el efecto viejo (+2500.50) y aplica el nuevo (-3000).
    eq("el trigger recalcula el saldo al editar", await saldo(principal), "53900.00");

    console.log("\n── Anulación (soft delete) ──");
    const { error: eAnular } = await cliente
      .from("movimientos")
      .update({ estado: "anulado" })
      .eq("id", gasto.id);
    ok("se anula un movimiento", !eAnular, eAnular?.message ?? "");
    eq("el saldo se revierte al anular", await saldo(principal), "56900.00");

    const { rows: sigueEnBd } = await pg.query(
      "select estado from movimientos where id=$1",
      [gasto.id],
    );
    ok(
      "el movimiento anulado NO se borra de la base (soft delete)",
      sigueEnBd.length === 1 && sigueEnBd[0].estado === "anulado",
    );

    console.log("\n── Restauración desde la papelera ──");
    const { error: eRestaurar } = await cliente
      .from("movimientos")
      .update({ estado: "activo" })
      .eq("id", gasto.id);
    ok("se restaura un movimiento anulado", !eRestaurar, eRestaurar?.message ?? "");
    eq("el saldo vuelve a aplicar el gasto", await saldo(principal), "53900.00");

    console.log("\n── Auditoría ──");
    const { rows: bitacora } = await pg.query(
      `select count(*)::int c from bitacora_cambios
       where registro_id = $1`,
      [gasto.id],
    );
    ok(
      "cada cambio queda en bitacora_cambios",
      bitacora[0].c >= 3,
      `${bitacora[0].c} entradas (insert + edicion + anulacion + restauracion)`,
    );

    console.log("\n── Invariantes de dinero ──");
    const { rows: tipos } = await pg.query(
      `select data_type from information_schema.columns
       where table_schema='public' and table_name='movimientos' and column_name='monto'`,
    );
    eq("`monto` es NUMERIC, nunca float", tipos[0].data_type, "numeric");

    const { rows: centavos } = await pg.query(
      `select monto::text m from movimientos where id=$1`,
      [ingreso.id],
    );
    eq("el monto conserva los centavos exactos", centavos[0].m, "12000.00");

    console.log("\n── Aislamiento ──");
    const { data: ajenos } = await cliente
      .from("movimientos")
      .select("id")
      .neq("espacio_id", espacioId);
    ok("no puede leer movimientos de otro espacio", (ajenos ?? []).length === 0);

    const { error: eBorradoDuro } = await cliente
      .from("movimientos")
      .delete()
      .eq("id", ingreso.id);
    const { rows: sigueVivo } = await pg.query(
      "select count(*)::int c from movimientos where id=$1",
      [ingreso.id],
    );
    ok(
      "el borrado físico está prohibido (soft delete universal)",
      sigueVivo[0].c === 1,
      eBorradoDuro ? `rechazado: ${eBorradoDuro.message}` : "sin policy de DELETE, no borró nada",
    );
  } catch (e) {
    console.error("\nERROR:", e.message);
    fallos++;
  } finally {
    console.log("\n── Limpieza ──");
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
