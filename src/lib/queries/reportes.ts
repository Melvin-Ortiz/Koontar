"use server";

import { createClient } from "@/lib/supabase/server";
import { getEspacioId, getZonaHorariaEspacio } from "./espacio";
import { limitesUtcDelRango } from "@/lib/zona-horaria";
import {
  agregarPorClave,
  calcularVarianza,
  mediaMovil,
  equivalenciasHormiga,
  definicionReporte,
  REFERENCIAS_HORMIGA,
  type RangoFechas,
  type SlugReporte,
} from "@/lib/reportes";
import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  dineroToNumericString,
  ceroMonto,
} from "@/lib/money";

/**
 * Datos de los diez reportes de §5.14.
 *
 * ── Un solo contrato de salida ───────────────────────────────────────────
 *
 * Todos devuelven `DatosReporte`: cabeceras, filas, cifras destacadas y —si el
 * reporte lo pide— una serie para el gráfico. No es uniformidad por gusto: la
 * regla de §5.14 dice que *todo* reporte es exportable y filtrable, y con una
 * forma común la exportación a CSV y el selector de rango se construyen UNA vez.
 * Con diez formas distintas, el undécimo reporte nacería sin exportación y
 * nadie lo notaría hasta que un usuario lo pidiera.
 *
 * ── El dinero, como siempre ──────────────────────────────────────────────
 *
 * Todas las columnas monetarias se piden con `::text` y viajan como string
 * exacto hasta la capa de presentación. PostgREST serializa `NUMERIC` como
 * float por defecto, y eso está prohibido: una exportación que redondea
 * centavos es peor que no exportar, porque el usuario la abre en una hoja de
 * cálculo y la trata como verdad.
 */

export interface Destacado {
  etiqueta: string;
  valor: string;
  tipo: "dinero" | "texto" | "porcentaje";
}

export interface PuntoSerie {
  clave: string;
  valor: number;
  valor2?: number;
  media?: number | null;
}

export interface DatosReporte {
  slug: SlugReporte;
  titulo: string;
  pregunta: string;
  rango: RangoFechas;
  columnas: string[];
  /** Las columnas monetarias van como string exacto, nunca como número. */
  filas: (string | null)[][];
  destacados: Destacado[];
  serie?: PuntoSerie[];
  tipoGrafico?: "barras" | "linea" | "area";
  /** Qué falta para que este reporte diga algo. Se muestra tal cual. */
  aviso?: string;
}

const MESES_CORTOS = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

/** "2026-03" → "mar 26". */
function etiquetaMes(mes: string): string {
  const [anio, m] = mes.split("-");
  return `${MESES_CORTOS[Number(m) - 1]} ${anio.slice(2)}`;
}

interface MovimientoReporte {
  fecha: string;
  tipo: string;
  monto: string;
  es_hormiga: boolean;
  descripcion: string | null;
  categoria: { nombre: string; categoria_padre_id: string | null } | null;
}

/**
 * Los movimientos del rango, con su categoría. Base de casi todos los reportes.
 *
 * ── Los límites van en la zona del ESPACIO, no en UTC ────────────────────
 *
 * `movimientos.fecha` es `timestamptz` y el rango son fechas de calendario.
 * La versión anterior pedía `fecha <= '2026-03-31T23:59:59.999Z'`, que en
 * República Dominicana (UTC−4) son las 19:59 del día 31: **un gasto anotado esa
 * misma noche a las 21:00 desaparecía del reporte de marzo**. Y el límite
 * inferior metía las últimas cuatro horas del día anterior.
 *
 * Es el mismo fallo que `fn_evaluar_alertas` tuvo hasta `20260824000000`, con
 * la misma causa: tratar una fecha de calendario como si fuera un instante UTC.
 * `limitesUtcDelRango` es el arreglo compartido para que no haya una tercera vez.
 */
async function movimientosDelRango(
  espacioId: string,
  rango: RangoFechas,
): Promise<MovimientoReporte[]> {
  const supabase = await createClient();
  const limites = limitesUtcDelRango(rango.desde, rango.hasta, await getZonaHorariaEspacio());

  const { data, error } = await supabase
    .from("movimientos")
    .select(
      "fecha, tipo, monto::text, es_hormiga, descripcion, categoria:categorias(nombre, categoria_padre_id)",
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .gte("fecha", limites.desde)
    .lte("fecha", limites.hasta)
    .order("fecha", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MovimientoReporte[];
}

const mesDe = (fechaISO: string) => fechaISO.slice(0, 7);

// ─────────────────────────────────────────────────────────────────────────

export async function getDatosReporte(
  slug: SlugReporte,
  rango: RangoFechas,
): Promise<DatosReporte | null> {
  const definicion = definicionReporte(slug);
  const espacioId = await getEspacioId();
  if (!definicion || !espacioId) return null;

  const base = {
    slug,
    titulo: definicion.titulo,
    pregunta: definicion.pregunta,
    rango,
  };

  switch (slug) {
    case "flujo-mensual":
      return { ...base, ...(await flujoMensual(espacioId, rango)) };
    case "gastos-por-categoria":
      return { ...base, ...(await gastosPorCategoria(espacioId, rango)) };
    case "tendencia-categoria":
      return { ...base, ...(await tendenciaCategoria(espacioId, rango)) };
    case "comparativa-periodos":
      return { ...base, ...(await comparativaPeriodos(espacioId, rango)) };
    case "evolucion-patrimonial":
      return { ...base, ...(await evolucionPatrimonial(espacioId, rango)) };
    case "progreso-deudas":
      return { ...base, ...(await progresoDeudas(espacioId, rango)) };
    case "presupuesto-vs-real":
      return { ...base, ...(await presupuestoVsReal(espacioId, rango)) };
    case "gasto-hormiga":
      return { ...base, ...(await gastoHormiga(espacioId, rango)) };
    case "metas":
      return { ...base, ...(await reporteMetas(espacioId)) };
    case "inversiones":
      return { ...base, ...(await reporteInversiones(espacioId)) };
  }
}

type Cuerpo = Omit<DatosReporte, "slug" | "titulo" | "pregunta" | "rango">;

// ── 1. Flujo mensual ──────────────────────────────────────────────────────

async function flujoMensual(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const movimientos = await movimientosDelRango(espacioId, rango);

  const meses = [...new Set(movimientos.map((m) => mesDe(m.fecha)))].sort();
  const filas: (string | null)[][] = [];
  const serie: PuntoSerie[] = [];

  for (const mes of meses) {
    const delMes = movimientos.filter((m) => mesDe(m.fecha) === mes);
    const ingresosD = sumarDe(delMes, "ingreso");
    const gastosD = sumarDe(delMes, "gasto");
    const balanceD = restarMontos(ingresosD, gastosD);

    filas.push([
      etiquetaMes(mes),
      dineroToNumericString(ingresosD),
      dineroToNumericString(gastosD),
      dineroToNumericString(balanceD),
    ]);
    serie.push({
      clave: etiquetaMes(mes),
      valor: Number(dineroToNumericString(ingresosD)),
      valor2: Number(dineroToNumericString(gastosD)),
    });
  }

  const ingresosTotalD = sumarDe(movimientos, "ingreso");
  const gastosTotalD = sumarDe(movimientos, "gasto");

  return {
    columnas: ["Mes", "Ingresos", "Gastos", "Balance"],
    filas,
    serie,
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Ingresos", valor: dineroToNumericString(ingresosTotalD), tipo: "dinero" },
      { etiqueta: "Gastos", valor: dineroToNumericString(gastosTotalD), tipo: "dinero" },
      {
        etiqueta: "Balance",
        valor: dineroToNumericString(restarMontos(ingresosTotalD, gastosTotalD)),
        tipo: "dinero",
      },
    ],
    aviso: meses.length === 0 ? "No hay movimientos en este rango." : undefined,
  };
}

function sumarDe(movimientos: MovimientoReporte[], tipo: string) {
  const montos = movimientos.filter((m) => m.tipo === tipo).map((m) => numericStringToDinero(m.monto, "DOP"));
  return montos.length ? sumarMontos(montos) : ceroMonto("DOP");
}

// ── 2. Gastos por categoría ───────────────────────────────────────────────

async function gastosPorCategoria(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const movimientos = await movimientosDelRango(espacioId, rango);
  const gastos = movimientos.filter((m) => m.tipo === "gasto");

  const { items, total } = agregarPorClave(
    gastos.map((m) => ({ clave: m.categoria?.nombre ?? "Sin categoría", monto: m.monto })),
  );

  return {
    columnas: ["Categoría", "Total", "% del gasto"],
    filas: items.map((i) => [i.clave, i.total, `${i.porcentaje}`]),
    serie: items.slice(0, 8).map((i) => ({ clave: i.clave, valor: Number(i.total) })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Gasto total", valor: total, tipo: "dinero" },
      { etiqueta: "Categorías", valor: String(items.length), tipo: "texto" },
      {
        etiqueta: "La que más pesa",
        valor: items[0] ? `${items[0].clave} (${items[0].porcentaje}%)` : "—",
        tipo: "texto",
      },
    ],
    aviso: items.length === 0 ? "No hay gastos en este rango." : undefined,
  };
}

// ── 3. Tendencia de categoría ─────────────────────────────────────────────

async function tendenciaCategoria(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const movimientos = await movimientosDelRango(espacioId, rango);
  const gastos = movimientos.filter((m) => m.tipo === "gasto");

  // Se sigue la categoría que más pesa: es la que responde "¿este gasto crece?"
  // sin obligar al usuario a elegir antes de ver nada.
  const { items } = agregarPorClave(
    gastos.map((m) => ({ clave: m.categoria?.nombre ?? "Sin categoría", monto: m.monto })),
  );
  const categoria = items[0]?.clave;

  if (!categoria) {
    return {
      columnas: ["Mes", "Gasto", "Media móvil (3)"],
      filas: [],
      destacados: [],
      aviso: "No hay gastos en este rango.",
    };
  }

  const deLaCategoria = gastos.filter((m) => (m.categoria?.nombre ?? "Sin categoría") === categoria);
  const meses = [...new Set(deLaCategoria.map((m) => mesDe(m.fecha)))].sort();

  const serieMensual = meses.map((mes) => {
    const delMes = deLaCategoria.filter((m) => mesDe(m.fecha) === mes);
    return { clave: mes, monto: dineroToNumericString(sumarDe(delMes, "gasto")) };
  });

  const conMedia = mediaMovil(serieMensual, 3);

  return {
    columnas: ["Mes", `Gasto en ${categoria}`, "Media móvil (3 meses)"],
    filas: conMedia.map((p) => [etiquetaMes(p.clave), p.valor, p.media]),
    serie: conMedia.map((p) => ({
      clave: etiquetaMes(p.clave),
      valor: Number(p.valor),
      media: p.media === null ? null : Number(p.media),
    })),
    tipoGrafico: "linea",
    destacados: [
      { etiqueta: "Categoría seguida", valor: categoria, tipo: "texto" },
      { etiqueta: "Meses con datos", valor: String(meses.length), tipo: "texto" },
    ],
    aviso:
      meses.length < 3
        ? "Con menos de tres meses no hay media móvil: se necesita la ventana completa para no dibujar una línea que parece suavizada y no lo está."
        : undefined,
  };
}

// ── 4. Comparativa de periodos ────────────────────────────────────────────

async function comparativaPeriodos(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const movimientos = await movimientosDelRango(espacioId, rango);
  const meses = [...new Set(movimientos.map((m) => mesDe(m.fecha)))].sort();

  if (meses.length < 2) {
    return {
      columnas: ["Concepto", "Periodo actual", "Periodo anterior", "Diferencia", "Variación %"],
      filas: [],
      destacados: [],
      aviso: "Hacen falta al menos dos meses con movimientos para comparar. Amplía el rango.",
    };
  }

  const actual = meses[meses.length - 1];
  const anterior = meses[meses.length - 2];
  const deMes = (mes: string) => movimientos.filter((m) => mesDe(m.fecha) === mes);

  const conceptos: { etiqueta: string; tipo: string }[] = [
    { etiqueta: "Ingresos", tipo: "ingreso" },
    { etiqueta: "Gastos", tipo: "gasto" },
  ];

  const filas = conceptos.map((c) => {
    const v = calcularVarianza(
      dineroToNumericString(sumarDe(deMes(actual), c.tipo)),
      dineroToNumericString(sumarDe(deMes(anterior), c.tipo)),
    );
    return [
      c.etiqueta,
      v.actual,
      v.anterior,
      v.diferencia,
      // `null` y no "0%": sin base anterior no hay porcentaje que dar.
      v.variacionPct === null ? null : `${v.variacionPct}`,
    ];
  });

  const varianzaGasto = calcularVarianza(
    dineroToNumericString(sumarDe(deMes(actual), "gasto")),
    dineroToNumericString(sumarDe(deMes(anterior), "gasto")),
  );

  return {
    columnas: ["Concepto", etiquetaMes(actual), etiquetaMes(anterior), "Diferencia", "Variación %"],
    filas,
    serie: conceptos.map((c) => ({
      clave: c.etiqueta,
      valor: Number(dineroToNumericString(sumarDe(deMes(actual), c.tipo))),
      valor2: Number(dineroToNumericString(sumarDe(deMes(anterior), c.tipo))),
    })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Comparando", valor: `${etiquetaMes(actual)} vs ${etiquetaMes(anterior)}`, tipo: "texto" },
      {
        etiqueta: "Gasto",
        valor: varianzaGasto.variacionPct === null ? "sin base" : `${varianzaGasto.variacionPct}%`,
        tipo: "texto",
      },
    ],
  };
}

// ── 5. Evolución patrimonial ──────────────────────────────────────────────

async function evolucionPatrimonial(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("patrimonio_snapshots")
    .select("fecha_corte, total_activos::text, total_pasivos::text, patrimonio_neto::text")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .gte("fecha_corte", rango.desde)
    .lte("fecha_corte", rango.hasta)
    .order("fecha_corte", { ascending: true });

  const filas = (data ?? []) as unknown as {
    fecha_corte: string;
    total_activos: string;
    total_pasivos: string;
    patrimonio_neto: string;
  }[];

  return {
    columnas: ["Corte", "Activos", "Pasivos", "Patrimonio neto"],
    filas: filas.map((f) => [f.fecha_corte, f.total_activos, f.total_pasivos, f.patrimonio_neto]),
    serie: filas.map((f) => ({
      clave: etiquetaMes(f.fecha_corte.slice(0, 7)),
      valor: Number(f.patrimonio_neto),
      valor2: Number(f.total_activos),
    })),
    tipoGrafico: "area",
    destacados: [
      {
        etiqueta: "Patrimonio actual",
        valor: filas.length ? filas[filas.length - 1].patrimonio_neto : "0.00",
        tipo: "dinero",
      },
      { etiqueta: "Cortes en el rango", valor: String(filas.length), tipo: "texto" },
    ],
    aviso:
      filas.length === 0
        ? "El patrimonio se archiva al cerrar un mes. Cierra un mes en /patrimonio para empezar la serie."
        : undefined,
  };
}

// ── 6. Progreso de deudas ─────────────────────────────────────────────────

async function progresoDeudas(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const supabase = await createClient();
  const limitesPagos = limitesUtcDelRango(rango.desde, rango.hasta, await getZonaHorariaEspacio());

  const [deudasRes, pagosRes] = await Promise.all([
    supabase
      .from("deudas")
      .select("id, nombre, monto_principal_original::text, saldo_actual::text")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo"),
    supabase
      .from("movimientos")
      .select("deuda_id, monto_interes::text, monto_capital::text")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .eq("tipo", "pago_deuda")
      .gte("fecha", limitesPagos.desde)
      .lte("fecha", limitesPagos.hasta),
  ]);

  const deudas = (deudasRes.data ?? []) as unknown as {
    id: string;
    nombre: string;
    monto_principal_original: string;
    saldo_actual: string;
  }[];
  const pagos = (pagosRes.data ?? []) as unknown as {
    deuda_id: string | null;
    monto_interes: string | null;
    monto_capital: string | null;
  }[];

  const sumaPara = (deudaId: string, campo: "monto_interes" | "monto_capital") => {
    const montos = pagos
      .filter((p) => p.deuda_id === deudaId && p[campo])
      .map((p) => numericStringToDinero(p[campo] as string, "DOP"));
    return montos.length ? sumarMontos(montos) : ceroMonto("DOP");
  };

  const filas = deudas.map((d) => {
    const pagado = restarMontos(
      numericStringToDinero(d.monto_principal_original, "DOP"),
      numericStringToDinero(d.saldo_actual, "DOP"),
    );
    return [
      d.nombre,
      d.monto_principal_original,
      d.saldo_actual,
      dineroToNumericString(pagado),
      dineroToNumericString(sumaPara(d.id, "monto_capital")),
      // El interés es el dato que el usuario nunca ve y que más le cuesta:
      // §5.4 lo separa del capital precisamente por esto.
      dineroToNumericString(sumaPara(d.id, "monto_interes")),
    ];
  });

  const interesTotal = deudas.length
    ? sumarMontos(deudas.map((d) => sumaPara(d.id, "monto_interes")))
    : ceroMonto("DOP");
  const saldoTotal = deudas.length
    ? sumarMontos(deudas.map((d) => numericStringToDinero(d.saldo_actual, "DOP")))
    : ceroMonto("DOP");

  return {
    columnas: [
      "Deuda",
      "Original",
      "Saldo actual",
      "Amortizado",
      "Capital pagado (rango)",
      "Interés pagado (rango)",
    ],
    filas,
    serie: deudas.map((d) => ({ clave: d.nombre, valor: Number(d.saldo_actual) })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Deuda viva", valor: dineroToNumericString(saldoTotal), tipo: "dinero" },
      {
        etiqueta: "Interés pagado en el rango",
        valor: dineroToNumericString(interesTotal),
        tipo: "dinero",
      },
    ],
    aviso: deudas.length === 0 ? "No tienes deudas activas registradas." : undefined,
  };
}

// ── 7. Presupuesto vs real ────────────────────────────────────────────────

async function presupuestoVsReal(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const supabase = await createClient();

  const { data: presupuestos } = await supabase
    .from("presupuestos")
    .select("id, fecha_inicio, fecha_fin")
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .lte("fecha_inicio", rango.hasta)
    .gte("fecha_fin", rango.desde);

  const ids = (presupuestos ?? []).map((p) => p.id);
  if (ids.length === 0) {
    return {
      columnas: ["Categoría", "Presupuestado", "Real", "Varianza"],
      filas: [],
      destacados: [],
      aviso: "No hay ningún presupuesto que solape con este rango.",
    };
  }

  const { data } = await supabase
    .from("v_presupuesto_lineas_ejecucion")
    .select(
      "monto_presupuestado::text, monto_real::text, varianza::text, categoria:categorias(nombre)",
    )
    .in("presupuesto_id", ids);

  const filas = (data ?? []) as unknown as {
    monto_presupuestado: string;
    monto_real: string;
    varianza: string;
    categoria: { nombre: string } | null;
  }[];

  return {
    columnas: ["Categoría", "Presupuestado", "Real", "Varianza"],
    filas: filas.map((f) => [
      f.categoria?.nombre ?? "Sin categoría",
      f.monto_presupuestado,
      f.monto_real,
      f.varianza,
    ]),
    serie: filas.map((f) => ({
      clave: f.categoria?.nombre ?? "Sin categoría",
      valor: Number(f.monto_presupuestado),
      valor2: Number(f.monto_real),
    })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Líneas", valor: String(filas.length), tipo: "texto" },
      {
        etiqueta: "Excedidas",
        valor: String(filas.filter((f) => Number(f.varianza) < 0).length),
        tipo: "texto",
      },
    ],
  };
}

// ── 8. Gasto hormiga ──────────────────────────────────────────────────────

async function gastoHormiga(espacioId: string, rango: RangoFechas): Promise<Cuerpo> {
  const movimientos = await movimientosDelRango(espacioId, rango);
  const hormigas = movimientos.filter((m) => m.tipo === "gasto" && m.es_hormiga);

  const totalD = hormigas.length
    ? sumarMontos(hormigas.map((m) => numericStringToDinero(m.monto, "DOP")))
    : ceroMonto("DOP");
  const totalGastoD = sumarDe(movimientos, "gasto");
  const total = dineroToNumericString(totalD);

  const { items } = agregarPorClave(
    hormigas.map((m) => ({ clave: m.descripcion ?? "Sin descripción", monto: m.monto })),
  );

  const centavosGasto = totalGastoD.toJSON().amount;
  const pctDelGasto =
    centavosGasto === 0 ? 0 : Math.round((totalD.toJSON().amount / centavosGasto) * 100);

  const equivalencias = equivalenciasHormiga(total, await referenciasHormiga(espacioId));

  return {
    columnas: ["Concepto", "Total", "% del gasto hormiga"],
    filas: items.slice(0, 20).map((i) => [i.clave, i.total, `${i.porcentaje}`]),
    serie: items.slice(0, 8).map((i) => ({ clave: i.clave, valor: Number(i.total) })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Gasto hormiga", valor: total, tipo: "dinero" },
      { etiqueta: "Del gasto total", valor: `${pctDelGasto}%`, tipo: "porcentaje" },
      {
        // La traducción que hace que el número duela. §5.14 la pide por su
        // nombre: "= 1.4 pasajes a Punta Cana".
        etiqueta: "Equivale a",
        valor: equivalencias.length
          ? `${equivalencias[0].cantidad} ${equivalencias[0].descripcion}`
          : "—",
        tipo: "texto",
      },
    ],
    aviso:
      hormigas.length === 0
        ? "No hay gastos marcados como hormiga en este rango. Se marcan al registrar el movimiento."
        : undefined,
  };
}

/**
 * Los precios de referencia del gasto hormiga, con la precedencia del sistema.
 *
 * Se leen las dos tablas y se resuelven aquí en vez de llamar a
 * `fn_parametro_numero`: esa función es `SECURITY DEFINER` y quedó revocada
 * para el cliente (`20260905006000`) porque leía `parametros_espacio` de
 * cualquier espacio. Leyendo las tablas directamente, la RLS hace el trabajo.
 *
 * El valor cableado de `REFERENCIAS_HORMIGA` es el último respaldo, no la
 * fuente: cubre el caso de que alguien borre un parámetro del catálogo.
 */
async function referenciasHormiga(espacioId: string) {
  const supabase = await createClient();
  const claves = REFERENCIAS_HORMIGA.map((r) => r.clave);

  const [catalogoRes, espacioRes] = await Promise.all([
    supabase.from("parametros_catalogo").select("clave, valor_default").in("clave", claves),
    supabase
      .from("parametros_espacio")
      .select("parametro_clave, valor")
      .eq("espacio_id", espacioId)
      .eq("estado", "activo")
      .in("parametro_clave", claves),
  ]);

  const global = new Map(
    ((catalogoRes.data ?? []) as { clave: string; valor_default: unknown }[]).map((f) => [
      f.clave,
      Number(f.valor_default),
    ]),
  );
  const propios = new Map(
    ((espacioRes.data ?? []) as { parametro_clave: string; valor: unknown }[]).map((f) => [
      f.parametro_clave,
      Number(f.valor),
    ]),
  );

  return REFERENCIAS_HORMIGA.map((r) => {
    const candidato = propios.get(r.clave) ?? global.get(r.clave);
    return {
      descripcion: r.descripcion,
      // Un parámetro con un valor absurdo (0, negativo, no numérico) no puede
      // dividir: se cae al respaldo en vez de producir "Infinity pasajes".
      precio: Number.isFinite(candidato) && (candidato as number) > 0 ? (candidato as number) : r.precio,
    };
  });
}

// ── 9. Metas ──────────────────────────────────────────────────────────────

async function reporteMetas(espacioId: string): Promise<Cuerpo> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_objetivos_ahorro_progreso")
    .select("nombre, monto_objetivo::text, monto_acumulado::text, porcentaje_avance::text, fecha_objetivo")
    .eq("espacio_id", espacioId);

  const filas = (data ?? []) as unknown as {
    nombre: string;
    monto_objetivo: string;
    monto_acumulado: string;
    porcentaje_avance: string;
    fecha_objetivo: string | null;
  }[];

  return {
    columnas: ["Meta", "Objetivo", "Acumulado", "Avance %", "Fecha objetivo"],
    filas: filas.map((f) => [
      f.nombre,
      f.monto_objetivo,
      f.monto_acumulado,
      f.porcentaje_avance,
      f.fecha_objetivo,
    ]),
    serie: filas.map((f) => ({ clave: f.nombre, valor: Number(f.porcentaje_avance) })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Metas activas", valor: String(filas.length), tipo: "texto" },
      {
        etiqueta: "Acumulado total",
        valor: filas.length
          ? dineroToNumericString(
              sumarMontos(filas.map((f) => numericStringToDinero(f.monto_acumulado, "DOP"))),
            )
          : "0.00",
        tipo: "dinero",
      },
    ],
    // El rango NO se aplica y hay que decirlo: una meta es una foto del estado
    // actual, no un agregado de un periodo. Sin este aviso el usuario cambia el
    // selector, ve los mismos números y concluye que el filtro está roto.
    aviso:
      filas.length === 0
        ? "Todavía no tienes metas de ahorro."
        : "Este reporte muestra el estado actual de tus metas: el rango de fechas no lo afecta.",
  };
}

// ── 10. Inversiones ───────────────────────────────────────────────────────

async function reporteInversiones(espacioId: string): Promise<Cuerpo> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_inversion_posiciones")
    .select(
      "nombre, clase, cantidad_actual::text, costo_promedio_ponderado::text, ultimo_precio::text, valor_mercado::text, ganancia_perdida_no_realizada::text",
    )
    .eq("espacio_id", espacioId);

  const filas = (data ?? []) as unknown as {
    nombre: string;
    clase: string;
    cantidad_actual: string;
    costo_promedio_ponderado: string;
    ultimo_precio: string | null;
    valor_mercado: string | null;
    ganancia_perdida_no_realizada: string | null;
  }[];

  const conValor = filas.filter((f) => f.valor_mercado !== null);
  const valorTotal = conValor.length
    ? sumarMontos(conValor.map((f) => numericStringToDinero(f.valor_mercado as string, "DOP")))
    : ceroMonto("DOP");

  return {
    columnas: ["Activo", "Clase", "Cantidad", "Costo promedio", "Último precio", "Valor de mercado", "G/P"],
    filas: filas.map((f) => [
      f.nombre,
      f.clase,
      f.cantidad_actual,
      f.costo_promedio_ponderado,
      f.ultimo_precio,
      f.valor_mercado,
      f.ganancia_perdida_no_realizada,
    ]),
    serie: conValor.map((f) => ({
      clave: f.nombre,
      valor: Number(f.valor_mercado),
    })),
    tipoGrafico: "barras",
    destacados: [
      { etiqueta: "Valor de cartera", valor: dineroToNumericString(valorTotal), tipo: "dinero" },
      { etiqueta: "Posiciones", valor: String(filas.length), tipo: "texto" },
    ],
    // Igual que en metas: una posición es el estado de hoy, no un agregado del
    // rango. Se dice en vez de dejar que el selector parezca averiado.
    aviso:
      filas.length === 0
        ? "No hay activos registrados."
        : conValor.length < filas.length
          ? "Algunas posiciones no tienen precio capturado: su valor de mercado queda en blanco en vez de estimarse. El rango de fechas no afecta a este reporte."
          : "Este reporte muestra tu cartera a día de hoy: el rango de fechas no lo afecta.",
  };
}
