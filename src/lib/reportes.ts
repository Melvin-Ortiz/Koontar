import {
  numericStringToDinero,
  sumarMontos,
  restarMontos,
  repartirMonto,
  dineroToNumericString,
  ceroMonto,
} from "./money";
import type { CodigoMoneda } from "./format";

/**
 * Reportes (§5.14) — catálogo y motor puro.
 *
 * ── Por qué un catálogo y una ruta, y no diez pantallas ──────────────────
 *
 * §5.14 cierra con una regla que vale más que la lista de reportes:
 *
 *   "todo reporte es exportable (imagen/PDF/CSV) y filtrable por rango de
 *    fechas, cuenta y moneda"
 *
 * Con diez pantallas independientes, esa regla se implementa diez veces y se
 * rompe en la undécima: alguien añade un reporte, olvida el selector de rango,
 * y el usuario descubre que ese —y solo ese— no se puede exportar. Con un
 * catálogo y una ruta `[slug]`, el rango y la exportación se construyen una vez
 * y ningún reporte puede nacer sin ellos.
 *
 * Este archivo no toca la base de datos: define QUÉ reportes existen y la
 * aritmética que comparten. Los datos los trae `queries/reportes.ts`.
 */

export type SlugReporte =
  | "flujo-mensual"
  | "gastos-por-categoria"
  | "tendencia-categoria"
  | "comparativa-periodos"
  | "evolucion-patrimonial"
  | "progreso-deudas"
  | "presupuesto-vs-real"
  | "gasto-hormiga"
  | "metas"
  | "inversiones";

export interface DefinicionReporte {
  slug: SlugReporte;
  titulo: string;
  /** La pregunta que responde, textual de §5.14. Es lo que se muestra de subtítulo. */
  pregunta: string;
  icono: string;
  color: string;
}

/** Los diez reportes de §5.14, en el orden en que la tabla los lista. */
export const REPORTES: DefinicionReporte[] = [
  {
    slug: "flujo-mensual",
    titulo: "Flujo mensual",
    pregunta: "¿Entró más de lo que salió?",
    icono: "BarChart3",
    color: "chart-2",
  },
  {
    slug: "gastos-por-categoria",
    titulo: "Gastos por categoría",
    pregunta: "¿A dónde se va el dinero?",
    icono: "LayoutGrid",
    color: "chart-6",
  },
  {
    slug: "tendencia-categoria",
    titulo: "Tendencia de categoría",
    pregunta: "¿Este gasto crece?",
    icono: "TrendingUp",
    color: "chart-1",
  },
  {
    slug: "comparativa-periodos",
    titulo: "Comparativa de periodos",
    pregunta: "¿Este mes contra el anterior?",
    icono: "ArrowRightLeft",
    color: "chart-7",
  },
  {
    slug: "evolucion-patrimonial",
    titulo: "Evolución patrimonial",
    pregunta: "¿Estoy construyendo riqueza?",
    icono: "TrendingUp",
    color: "chart-1",
  },
  {
    slug: "progreso-deudas",
    titulo: "Progreso de deudas",
    pregunta: "¿Cuánto falta y cuánto he pagado de interés?",
    icono: "Scale",
    color: "chart-3",
  },
  {
    slug: "presupuesto-vs-real",
    titulo: "Presupuesto vs real",
    pregunta: "¿Cumplí el plan?",
    icono: "PieChart",
    color: "chart-4",
  },
  {
    slug: "gasto-hormiga",
    titulo: "Gasto hormiga",
    pregunta: "¿Cuánto suma lo pequeño?",
    icono: "Bug",
    color: "chart-8",
  },
  {
    slug: "metas",
    titulo: "Metas",
    pregunta: "¿Voy a llegar?",
    icono: "Target",
    color: "chart-5",
  },
  {
    slug: "inversiones",
    titulo: "Inversiones",
    pregunta: "¿Cómo va el portafolio?",
    icono: "LineChart",
    color: "chart-2",
  },
];

export function definicionReporte(slug: string): DefinicionReporte | undefined {
  return REPORTES.find((r) => r.slug === slug);
}

// ── Rango de fechas ───────────────────────────────────────────────────────

export interface RangoFechas {
  /** YYYY-MM-DD, inclusive. */
  desde: string;
  /** YYYY-MM-DD, inclusive. */
  hasta: string;
}

export type PresetRango = "mes-actual" | "mes-anterior" | "trimestre" | "anio" | "12-meses";

/**
 * Traduce un preset a fechas concretas.
 *
 * ── Por qué recibe un string y no un `Date` ───────────────────────────────
 *
 * La versión anterior tomaba un `Date` y leía `getUTCFullYear()` /
 * `getUTCMonth()`. Eso hace que "este mes" sea el mes en UTC: el día 31 a las
 * 20:00 en República Dominicana, UTC ya cree que es el día 1 del mes siguiente
 * y el selector elige el rango equivocado — el usuario abre "Este mes" por la
 * noche del último día y ve el mes que todavía no ha empezado.
 *
 * Ahora recibe la fecha de calendario que es HOY en la zona del espacio,
 * calculada con `hoyEnZona()`. Un string `YYYY-MM-DD` no tiene zona horaria
 * que interpretar mal, y de paso los tests dejan de depender del reloj.
 */
export function rangoDesdePreset(preset: PresetRango, hoyLocal: string): RangoFechas {
  const [anioStr, mesStr] = hoyLocal.split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr) - 1;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  // Día 0 del mes siguiente = último día de este mes. Evita la tabla de
  // 28/30/31 y los bisiestos.
  const finDeMes = (a: number, m: number) => new Date(Date.UTC(a, m + 1, 0));

  switch (preset) {
    case "mes-actual":
      return { desde: iso(new Date(Date.UTC(anio, mes, 1))), hasta: iso(finDeMes(anio, mes)) };
    case "mes-anterior":
      return {
        desde: iso(new Date(Date.UTC(anio, mes - 1, 1))),
        hasta: iso(finDeMes(anio, mes - 1)),
      };
    case "trimestre":
      return { desde: iso(new Date(Date.UTC(anio, mes - 2, 1))), hasta: iso(finDeMes(anio, mes)) };
    case "anio":
      return { desde: iso(new Date(Date.UTC(anio, 0, 1))), hasta: iso(finDeMes(anio, 11)) };
    case "12-meses":
      return { desde: iso(new Date(Date.UTC(anio, mes - 11, 1))), hasta: iso(finDeMes(anio, mes)) };
  }
}

/**
 * Una fecha que existe de verdad, no solo que tiene la forma.
 *
 * La regex sola acepta `2026-13-45`: pasaba la validación, llegaba tal cual a
 * PostgREST y reventaba la consulta, así que una URL escrita a mano tumbaba la
 * página con un error de Postgres en la cara.
 *
 * Se comprueba con el viaje de ida y vuelta: si `Date` normaliza la cadena a
 * otra distinta, la fecha no existía. Es más barato y más difícil de equivocar
 * que una tabla de días por mes con su excepción de años bisiestos.
 */
function fechaReal(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

export function rangoValido(rango: RangoFechas): boolean {
  return fechaReal(rango.desde) && fechaReal(rango.hasta) && rango.desde <= rango.hasta;
}

// ── Aritmética compartida ─────────────────────────────────────────────────

export interface FilaConMonto {
  /** Clave de agrupación: un mes "YYYY-MM", una categoría, lo que toque. */
  clave: string;
  /** String NUMERIC exacto. */
  monto: string;
}

export interface Agregado {
  clave: string;
  total: string;
  /** Porcentaje sobre el total del conjunto, redondeado. */
  porcentaje: number;
}

/**
 * Agrupa y ordena de mayor a menor, con su porcentaje sobre el total.
 *
 * El porcentaje se calcula sobre enteros de unidades menores (centavos) y no
 * sobre floats: con veinte categorías, los redondeos de coma flotante hacen que
 * la suma de porcentajes dé 99 o 101 y la dona no cierre.
 */
export function agregarPorClave(
  filas: FilaConMonto[],
  moneda: CodigoMoneda = "DOP",
): { items: Agregado[]; total: string } {
  const porClave = new Map<string, string[]>();
  for (const f of filas) {
    porClave.set(f.clave, [...(porClave.get(f.clave) ?? []), f.monto]);
  }

  const totalesD = [...porClave.entries()].map(([clave, montos]) => ({
    clave,
    dinero: sumarMontos(montos.map((m) => numericStringToDinero(m, moneda))),
  }));

  const totalD = totalesD.length
    ? sumarMontos(totalesD.map((t) => t.dinero))
    : ceroMonto(moneda);
  const centavosTotal = totalD.toJSON().amount;

  const items = totalesD
    .map((t) => ({
      clave: t.clave,
      total: dineroToNumericString(t.dinero),
      porcentaje:
        centavosTotal === 0 ? 0 : Math.round((t.dinero.toJSON().amount / centavosTotal) * 100),
      _centavos: t.dinero.toJSON().amount,
    }))
    .sort((a, b) => b._centavos - a._centavos)
    .map(({ _centavos, ...resto }) => {
      void _centavos;
      return resto;
    });

  return { items, total: dineroToNumericString(totalD) };
}

export interface Varianza {
  actual: string;
  anterior: string;
  /** actual − anterior. Negativo = bajó. */
  diferencia: string;
  /** Porcentaje de cambio. `null` cuando no hay base con la que comparar. */
  variacionPct: number | null;
}

/**
 * Compara dos periodos.
 *
 * `variacionPct` es `null` y no `0` cuando el periodo anterior fue cero: pasar
 * de 0 a 5.000 no es "un 0% de aumento" ni "un 100%", es un cambio sin base de
 * comparación. Devolver un número ahí sería inventarse una tendencia.
 */
export function calcularVarianza(
  actual: string,
  anterior: string,
  moneda: CodigoMoneda = "DOP",
): Varianza {
  const actualD = numericStringToDinero(actual, moneda);
  const anteriorD = numericStringToDinero(anterior, moneda);
  const diferenciaD = restarMontos(actualD, anteriorD);

  const centavosAnterior = anteriorD.toJSON().amount;
  const variacionPct =
    centavosAnterior === 0
      ? null
      : Math.round((diferenciaD.toJSON().amount / Math.abs(centavosAnterior)) * 1000) / 10;

  return {
    actual: dineroToNumericString(actualD),
    anterior: dineroToNumericString(anteriorD),
    diferencia: dineroToNumericString(diferenciaD),
    variacionPct,
  };
}

/**
 * Media móvil de una serie mensual (§5.14, "línea 12 meses con media móvil").
 *
 * Los primeros puntos no tienen ventana completa. Se devuelve `null` en vez de
 * promediar lo que hay: una media de "3 meses" calculada sobre uno solo dibuja
 * una línea que parece suavizada y no lo está.
 */
export function mediaMovil(
  serie: FilaConMonto[],
  ventana: number,
  moneda: CodigoMoneda = "DOP",
): { clave: string; valor: string; media: string | null }[] {
  return serie.map((punto, i) => {
    if (i + 1 < ventana) return { clave: punto.clave, valor: punto.monto, media: null };

    const tramo = serie.slice(i + 1 - ventana, i + 1);
    const sumaD = sumarMontos(tramo.map((p) => numericStringToDinero(p.monto, moneda)));

    // La media se MUESTRA como importe, así que es dinero y no puede salir de
    // `Number(...) / ventana`. `repartirMonto` divide en centavos enteros y
    // reparte el resto, que es exactamente lo que hace un banco al prorratear:
    // ninguna moneda se inventa ni se pierde por el camino.
    const media = dineroToNumericString(
      repartirMonto(sumaD, new Array(ventana).fill(1))[0],
    );

    return { clave: punto.clave, valor: punto.monto, media };
  });
}

// ── Gasto hormiga: las equivalencias ──────────────────────────────────────

export interface Equivalencia {
  descripcion: string;
  cantidad: number;
}

/**
 * Catálogo de equivalencias del gasto hormiga (§5.14).
 *
 * El documento pone como ejemplo "= 1.4 pasajes a Punta Cana". La gracia del
 * reporte no es el total, que el usuario ya sabe que es pequeño: es traducirlo
 * a algo que le duela reconocer.
 *
 * ── Qué vive aquí y qué en la base ───────────────────────────────────────
 *
 * Aquí solo la DESCRIPCIÓN y la clave del parámetro. Los precios están en
 * `parametros_catalogo` (migración `20260905009000`), porque son umbrales y la
 * regla del proyecto no admite números mágicos en código: un tanque de gasolina
 * no cuesta lo mismo dentro de dos años, y un usuario fuera de RD no reconoce
 * ninguna de las cuatro referencias. Con el precio como parámetro hereda la
 * precedencia entera —default global, override por espacio— sin tocar esto.
 *
 * Las descripciones se quedan en código a propósito: son copia de interfaz, no
 * umbrales. Meter texto de pantalla en la tabla de parámetros la convertiría en
 * un sistema de traducción a medias.
 *
 * Los `precio` de aquí son el ÚLTIMO respaldo, para que el motor puro siga
 * siendo testeable sin base de datos y para que el reporte no se quede mudo si
 * alguien borra un parámetro.
 */
export const REFERENCIAS_HORMIGA: { clave: string; descripcion: string; precio: number }[] = [
  { clave: "hormiga.referencia.internet", descripcion: "meses de internet", precio: 1800 },
  { clave: "hormiga.referencia.gasolina", descripcion: "tanques de gasolina", precio: 3500 },
  { clave: "hormiga.referencia.despensa", descripcion: "compras de despensa", precio: 6000 },
  { clave: "hormiga.referencia.viaje", descripcion: "pasajes a Punta Cana", precio: 12000 },
];

/**
 * A cuántas cosas reconocibles equivale el gasto hormiga del periodo.
 *
 * Solo se devuelven las equivalencias que dan al menos 1: decirle a alguien que
 * gastó "0.3 tanques de gasolina" no comunica nada. Si ninguna llega a 1, se
 * devuelve la más barata para que el reporte nunca quede mudo.
 */
export function equivalenciasHormiga(
  totalHormiga: string,
  // Solo pide lo que usa: la capa de lectura le pasa las referencias con el
  // precio ya resuelto desde `parametros_espacio`, sin la clave del parámetro.
  referencias: { descripcion: string; precio: number }[] = REFERENCIAS_HORMIGA,
): Equivalencia[] {
  const total = Number(totalHormiga);
  if (!Number.isFinite(total) || total <= 0) return [];

  const todas = referencias
    .filter((r) => r.precio > 0)
    .map((r) => ({
      descripcion: r.descripcion,
      cantidad: Math.round((total / r.precio) * 10) / 10,
    }));

  const utiles = todas.filter((e) => e.cantidad >= 1);
  if (utiles.length > 0) return utiles;

  const masBarata = [...referencias].sort((a, b) => a.precio - b.precio)[0];
  return masBarata
    ? [
        {
          descripcion: masBarata.descripcion,
          cantidad: Math.round((total / masBarata.precio) * 100) / 100,
        },
      ]
    : [];
}
