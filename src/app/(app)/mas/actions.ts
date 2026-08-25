"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import {
  movimientosACsv,
  cuentasACsv,
  deudasACsv,
  metasACsv,
  presupuestoACsv,
  nombreArchivoExport,
  type FilaMovimientoExportable,
  type FilaCuentaExportable,
  type FilaDeudaExportable,
  type FilaMetaExportable,
  type FilaPresupuestoExportable,
} from "@/lib/exportar-csv";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Exporta los movimientos del espacio a CSV (derecho de Acceso/Portabilidad,
 * Ley 172-13 RD).
 *
 * Devuelve el texto y el nombre de archivo; la descarga la dispara el cliente
 * con un Blob. Se hace así, y no con un Route Handler que devuelva el archivo,
 * porque una Server Action ya viaja con la sesión y la RLS del usuario: no hay
 * que reimplementar la autenticación ni exponer una URL que alguien pueda
 * compartir por accidente con sus movimientos dentro.
 */
export async function exportarMovimientosCsvAction(): Promise<
  { ok: true; csv: string; nombre: string; filas: number } | { ok: false; error: string }
> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  // `monto::text` mantiene el NUMERIC como string exacto: convertirlo a número
  // aquí redondearía centavos en el archivo que el usuario se lleva.
  const { data, error } = await supabase
    .from("movimientos")
    .select(
      `fecha,tipo,descripcion,notas,conciliado,monto::text,
       categorias:categoria_id(nombre),
       origen:cuenta_origen_id(nombre),
       destino:cuenta_destino_id(nombre)`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("fecha", { ascending: false });

  if (error) return { ok: false, error: `No se pudieron leer los movimientos: ${error.message}` };

  const { data: espacio } = await supabase
    .from("espacios")
    .select("currency_code")
    .eq("id", espacioId)
    .maybeSingle();

  const moneda = espacio?.currency_code ?? "DOP";

  type FilaCruda = {
    fecha: string;
    tipo: string;
    descripcion: string | null;
    notas: string | null;
    conciliado: boolean;
    monto: string;
    categorias: { nombre: string } | null;
    origen: { nombre: string } | null;
    destino: { nombre: string } | null;
  };

  const filas: FilaMovimientoExportable[] = ((data ?? []) as unknown as FilaCruda[]).map((m) => ({
    fecha: m.fecha,
    tipo: m.tipo,
    descripcion: m.descripcion,
    categoria: m.categorias?.nombre ?? null,
    // Un ingreso solo tiene destino y un gasto solo origen; una transferencia
    // tiene los dos y se muestran como "origen → destino".
    cuenta:
      m.origen?.nombre && m.destino?.nombre
        ? `${m.origen.nombre} → ${m.destino.nombre}`
        : (m.origen?.nombre ?? m.destino?.nombre ?? null),
    monto: m.monto,
    moneda,
    conciliado: m.conciliado,
    notas: m.notas,
  }));

  return {
    ok: true,
    csv: movimientosACsv(filas),
    nombre: nombreArchivoExport("movimientos", new Date()),
    filas: filas.length,
  };
}

// ── Exportación completa (portabilidad, Ley 172-13 RD) ───────────────────

export interface ArchivoExportado {
  clave: string;
  etiqueta: string;
  nombre: string;
  csv: string;
  filas: number;
}

export type ResultadoExportacion =
  | { ok: true; archivos: ArchivoExportado[] }
  | { ok: false; error: string };

/**
 * Exporta TODAS las entidades del espacio, un CSV por entidad.
 *
 * Un solo archivo con todo no serviría: cuentas, deudas, metas, presupuesto y
 * movimientos tienen columnas distintas, y aplastarlos en una tabla común
 * produciría un archivo con más celdas vacías que datos. Una hoja por entidad
 * es lo que el usuario espera abrir en Excel.
 *
 * Se devuelven juntos en una sola respuesta y no en cinco llamadas: así el
 * usuario obtiene o los cinco archivos o ninguno, sin exportaciones a medias
 * que parecerían completas.
 *
 * No se comprime en ZIP a propósito — añadiría una dependencia solo para
 * empaquetar; el cliente dispara las descargas una tras otra.
 */
export async function exportarTodoCsvAction(): Promise<ResultadoExportacion> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  const { data: espacio } = await supabase
    .from("espacios")
    .select("currency_code")
    .eq("id", espacioId)
    .maybeSingle();
  const monedaBase = espacio?.currency_code ?? "DOP";

  const hoy = new Date();
  const archivos: ArchivoExportado[] = [];

  // ── Movimientos ──
  const movimientos = await exportarMovimientosCsvAction();
  if (!movimientos.ok) return { ok: false, error: movimientos.error };
  archivos.push({
    clave: "movimientos",
    etiqueta: "Movimientos",
    nombre: movimientos.nombre,
    csv: movimientos.csv,
    filas: movimientos.filas,
  });

  // ── Cuentas ──
  // `saldo_actual::text` por la misma razón que `monto::text`: PostgREST
  // serializa NUMERIC como float y eso redondearía centavos en el archivo.
  const { data: cuentasRaw, error: errCuentas } = await supabase
    .from("cuentas")
    .select(
      `nombre,tipo,saldo_actual::text,fecha_ultima_conciliacion,
       moneda:moneda_id(codigo_iso),
       banco:banco_id(nombre),
       padre:cuenta_padre_id(nombre)`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("nombre");
  if (errCuentas) return { ok: false, error: `Cuentas: ${errCuentas.message}` };

  type CuentaCruda = {
    nombre: string;
    tipo: string;
    saldo_actual: string;
    fecha_ultima_conciliacion: string | null;
    moneda: { codigo_iso: string } | null;
    banco: { nombre: string } | null;
    padre: { nombre: string } | null;
  };

  const filasCuentas: FilaCuentaExportable[] = ((cuentasRaw ?? []) as unknown as CuentaCruda[]).map(
    (c) => ({
      nombre: c.nombre,
      tipo: c.tipo,
      banco: c.banco?.nombre ?? null,
      moneda: c.moneda?.codigo_iso ?? monedaBase,
      saldoActual: c.saldo_actual,
      cuentaPadre: c.padre?.nombre ?? null,
      fechaUltimaConciliacion: c.fecha_ultima_conciliacion,
    }),
  );
  archivos.push({
    clave: "cuentas",
    etiqueta: "Cuentas",
    nombre: nombreArchivoExport("cuentas", hoy),
    csv: cuentasACsv(filasCuentas),
    filas: filasCuentas.length,
  });

  // ── Deudas ──
  const { data: deudasRaw, error: errDeudas } = await supabase
    .from("deudas")
    .select(
      `nombre,tipo,entidad_acreedora,monto_principal_original::text,saldo_actual::text,
       tasa_valor::text,tasa_tipo,sistema_amortizacion,plazo_meses,cuota_fija::text,dia_pago,
       moneda:moneda_id(codigo_iso)`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("nombre");
  if (errDeudas) return { ok: false, error: `Deudas: ${errDeudas.message}` };

  type DeudaCruda = {
    nombre: string;
    tipo: string;
    entidad_acreedora: string | null;
    monto_principal_original: string;
    saldo_actual: string;
    tasa_valor: string | null;
    tasa_tipo: string | null;
    sistema_amortizacion: string | null;
    plazo_meses: number | null;
    cuota_fija: string | null;
    dia_pago: number | null;
    moneda: { codigo_iso: string } | null;
  };

  const filasDeudas: FilaDeudaExportable[] = ((deudasRaw ?? []) as unknown as DeudaCruda[]).map(
    (d) => ({
      nombre: d.nombre,
      tipo: d.tipo,
      acreedor: d.entidad_acreedora,
      moneda: d.moneda?.codigo_iso ?? monedaBase,
      montoOriginal: d.monto_principal_original,
      saldoActual: d.saldo_actual,
      tasaValor: d.tasa_valor,
      tasaTipo: d.tasa_tipo,
      sistemaAmortizacion: d.sistema_amortizacion,
      plazoMeses: d.plazo_meses,
      cuotaFija: d.cuota_fija,
      diaPago: d.dia_pago,
    }),
  );
  archivos.push({
    clave: "deudas",
    etiqueta: "Deudas",
    nombre: nombreArchivoExport("deudas", hoy),
    csv: deudasACsv(filasDeudas),
    filas: filasDeudas.length,
  });

  // ── Metas ──
  // El acumulado no es una columna: es el saldo del bolsillo vinculado
  // (decisión de modelado de 0008). Se lee de ahí, no se inventa un caché.
  const { data: metasRaw, error: errMetas } = await supabase
    .from("objetivos_ahorro")
    .select(
      `nombre,tipo,para_que,monto_objetivo::text,fecha_objetivo,prioridad,
       bolsillo:bolsillo_cuenta_id(nombre,saldo_actual::text,moneda:moneda_id(codigo_iso))`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("prioridad", { nullsFirst: false });
  if (errMetas) return { ok: false, error: `Metas: ${errMetas.message}` };

  type MetaCruda = {
    nombre: string;
    tipo: string;
    para_que: string | null;
    monto_objetivo: string | null;
    fecha_objetivo: string | null;
    prioridad: number | null;
    bolsillo: {
      nombre: string;
      saldo_actual: string;
      moneda: { codigo_iso: string } | null;
    } | null;
  };

  const filasMetas: FilaMetaExportable[] = ((metasRaw ?? []) as unknown as MetaCruda[]).map((m) => ({
    nombre: m.nombre,
    tipo: m.tipo,
    paraQue: m.para_que,
    moneda: m.bolsillo?.moneda?.codigo_iso ?? monedaBase,
    montoObjetivo: m.monto_objetivo,
    // Sin bolsillo vinculado todavía no se ha acumulado nada; "0.00" es exacto,
    // no una estimación.
    acumulado: m.bolsillo?.saldo_actual ?? "0.00",
    fechaObjetivo: m.fecha_objetivo,
    prioridad: m.prioridad,
    bolsillo: m.bolsillo?.nombre ?? null,
  }));
  archivos.push({
    clave: "metas",
    etiqueta: "Metas",
    nombre: nombreArchivoExport("metas", hoy),
    csv: metasACsv(filasMetas),
    filas: filasMetas.length,
  });

  // ── Presupuesto ──
  // Una fila por LÍNEA, con el periodo repetido: es lo que permite filtrar y
  // hacer tablas dinámicas en la hoja de cálculo. Un CSV jerárquico no lo es.
  const { data: presRaw, error: errPres } = await supabase
    .from("presupuestos")
    .select(
      `fecha_inicio,fecha_fin,periodo,cerrado,
       lineas:presupuesto_lineas(
         modo_asignacion,monto_fijo::text,porcentaje::text,rollover,estado,
         categoria:categoria_id(nombre),
         objetivo:objetivo_ahorro_id(nombre))`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("fecha_inicio", { ascending: false });
  if (errPres) return { ok: false, error: `Presupuesto: ${errPres.message}` };

  type PresupuestoCrudo = {
    fecha_inicio: string;
    fecha_fin: string;
    periodo: string;
    cerrado: boolean;
    lineas: Array<{
      modo_asignacion: string;
      monto_fijo: string | null;
      porcentaje: string | null;
      rollover: boolean;
      estado: string;
      categoria: { nombre: string } | null;
      objetivo: { nombre: string } | null;
    }> | null;
  };

  const filasPresupuesto: FilaPresupuestoExportable[] = (
    (presRaw ?? []) as unknown as PresupuestoCrudo[]
  ).flatMap((p) =>
    (p.lineas ?? [])
      // El filtro de estado va aquí y no en el select: PostgREST no filtra la
      // tabla incrustada con `.eq()` del padre, y sin esto se exportarían
      // líneas ya anuladas como si siguieran vigentes.
      .filter((l) => l.estado === "activo")
      .map((l) => ({
        periodoInicio: p.fecha_inicio,
        periodoFin: p.fecha_fin,
        periodicidad: p.periodo,
        cerrado: p.cerrado,
        destino: l.categoria?.nombre ?? l.objetivo?.nombre ?? null,
        destinoTipo: (l.objetivo ? "Meta" : "Categoría") as "Meta" | "Categoría",
        modoAsignacion: l.modo_asignacion,
        montoFijo: l.monto_fijo,
        porcentaje: l.porcentaje,
        rollover: l.rollover,
      })),
  );
  archivos.push({
    clave: "presupuesto",
    etiqueta: "Presupuesto",
    nombre: nombreArchivoExport("presupuesto", hoy),
    csv: presupuestoACsv(filasPresupuesto),
    filas: filasPresupuesto.length,
  });

  return { ok: true, archivos };
}
