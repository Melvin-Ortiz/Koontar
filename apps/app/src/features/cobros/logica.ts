// Encuentra lo que se cobra siempre (suscripciones, luz, internet, seguros) mirando la
// historia: mismo comercio, cada cierto tiempo, por un monto parecido. Lógica pura.
import {
  aCentavos,
  deCentavos,
  fechas,
  type Fecha,
  type Frecuencia,
  type TextoMonto,
} from '@koontar/core';

import type { Hecho } from '../historia/datos';
import { nombreComercio } from '../historia/nombre';
import { comercioDe } from '../importar/preparar';
import { normal } from '../importar/lectura/valores';
import { tipoDeCosto } from '../costos/logica';

export type CobroFijo = {
  /** Identifica el cobro para poder quitarlo de la lista: comercio y moneda. */
  clave: string;
  nombre: string;
  frecuencia: Frecuencia;
  esSuscripcion: boolean;
  /** Lo último que cobró, sin signo, en la moneda de la cuenta. */
  monto: TextoMonto;
  /** El monto cambia de una vez a otra (la luz, el agua). */
  variable: boolean;
  /** Lo que pesa cada mes, en la moneda principal. */
  alMes: TextoMonto;
  veces: number;
  primera: Fecha;
  ultima: Fecha;
  proxima: Fecha;
  /** El cambio de precio más reciente, si fue en los últimos tres cobros. */
  cambio: { antes: TextoMonto; ahora: TextoMonto; fecha: Fecha } | null;
  /** Debió llegar y no llegó: puede que ya no se pague. */
  parado: boolean;
  cuentaId: string;
  categoriaId: string | null;
  programado: boolean;
  /** El movimiento más reciente, para abrirlo. */
  movimientoId: string;
};

const RE_SUSCRIPCION =
  /netflix|spotify|disney|\bhbo\b|\bmax\b|prime video|amazon prime|youtube|icloud|apple ?com|\bapple\b|google (?:one|storage|play)|openai|chatgpt|microsoft|office 365|adobe|canva|crunchyroll|paramount|playstation|xbox|nintendo|github|godaddy|hosting|dropbox|notion|zoom|audible|kindle|duolingo|vix|gimnasio|\bgym\b|smart ?fit|membresia|suscripcion|patreon|twitch|tidal|deezer/;
/** Cobros que cambian de monto cada mes y aun así son fijos. */
const RE_SERVICIO =
  /edesur|edenorte|edeeste|\bcepm\b|caasd|coraasan|\binapa\b|\bcoraa|\bclaro\b|altice|\bviva\b|tricom|wind telecom|starlink|seguro|\bars\b|colegio|universidad|utesa|alquiler|hipoteca|condominio|mantenimiento|\bcuota\b|electric|internet|telefono|\bluz\b|\bagua\b|\bgas\b/;
/** Se repite, pero porque la persona vuelve, no porque se lo cobren. */
const RE_COMPRA =
  /supermercado|jumbo|\bbravo\b|la sirena|\bole\b|colmado|combustible|gasolina|\bshell\b|texaco|\besso\b|\bcafe\b|restaurant|pizz|\bbar\b|\buber\b|\bdidi\b|indrive|peaje|parqueo|panaderia|cajero|retiro|\batm\b/;

type Ritmo = { frecuencia: Frecuencia; dias: number; holgura: number; minimo: number };
const RITMOS: Ritmo[] = [
  { frecuencia: 'semanal', dias: 7, holgura: 1, minimo: 5 },
  { frecuencia: 'quincenal', dias: 15, holgura: 3, minimo: 4 },
  { frecuencia: 'mensual', dias: 30.4, holgura: 6, minimo: 3 },
  { frecuencia: 'anual', dias: 365, holgura: 20, minimo: 2 },
];

type Pago = { h: Hecho; c: bigint; base: bigint };
const positivo = (n: bigint) => (n < 0n ? -n : n);
const parecidos = (a: bigint, b: bigint, pct: number) => {
  const mayor = a > b ? a : b;
  const menor = a > b ? b : a;
  return mayor === 0n || (mayor - menor) * 100n <= mayor * BigInt(pct);
};

function ritmoDe(dias: readonly Fecha[]): Ritmo | null {
  if (dias.length < 2) return null;
  const saltos = dias.slice(1).map((f, i) => fechas.diasEntre(dias[i]!, f));
  for (const r of RITMOS) {
    if (dias.length < r.minimo) continue;
    const justos = saltos.filter((s) => Math.abs(s - r.dias) <= r.holgura).length;
    // Un mes sin cobro (o que faltó importar) no rompe el ritmo.
    const dobles = saltos.filter((s) => Math.abs(s - r.dias * 2) <= r.holgura * 1.5).length;
    if (justos >= Math.max(1, r.minimo - 2) && (justos + dobles) / saltos.length >= 0.75) return r;
  }
  return null;
}

/** Los pagos de un mismo día son uno solo (el cargo y su ajuste). */
function porDia(pagos: readonly Pago[]): Pago[] {
  const m = new Map<Fecha, Pago>();
  for (const p of pagos) {
    const x = m.get(p.h.fecha);
    m.set(p.h.fecha, x ? { h: x.h, c: x.c + p.c, base: x.base + p.base } : p);
  }
  return [...m.values()];
}

const VECES_AL_MES: Record<Frecuencia, [bigint, bigint]> = {
  semanal: [433n, 100n],
  quincenal: [2n, 1n],
  mensual: [1n, 1n],
  anual: [1n, 12n],
};

/** Separa por monto: dos planes del mismo comercio ("Apple") son dos cobros. */
function porMonto(pagos: readonly Pago[]): Pago[][] {
  const grupos: Pago[][] = [];
  for (const p of [...pagos].sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0))) {
    const ultimo = grupos.at(-1);
    if (ultimo && parecidos(ultimo[0]!.c, p.c, 4)) ultimo.push(p);
    else grupos.push([p]);
  }
  return grupos;
}

const enOrden = (g: Pago[]) => [...g].sort((a, b) => (a.h.fecha < b.h.fecha ? -1 : 1));

function hacerCobro(
  clave: string,
  grupo: Pago[],
  ritmo: Ritmo,
  hoy: Fecha,
  programados: ReadonlySet<string>,
): CobroFijo {
  const pagos = enOrden(grupo);
  const ultimo = pagos.at(-1)!;
  const ultimos = pagos.slice(-4);
  const saltos = ultimos.slice(1).filter((p, i) => !parecidos(p.c, ultimos[i]!.c, 8)).length;
  // Un solo salto es un cambio de precio; varios, un cobro que cambia siempre (la luz).
  const variable = saltos >= 2;
  const t = normal(ultimo.h.nombre);
  const recientes = pagos.slice(-3);
  const base = variable
    ? recientes.reduce((s, p) => s + p.base, 0n) / BigInt(recientes.length)
    : ultimo.base;
  const [por, entre] = VECES_AL_MES[ritmo.frecuencia];
  const proxima =
    ritmo.frecuencia === 'quincenal'
      ? fechas.sumarDias(ultimo.h.fecha, 15)
      : fechas.sumarPeriodo(ultimo.h.fecha, ritmo.frecuencia);
  let cambio: CobroFijo['cambio'] = null;
  for (let i = pagos.length - 1; !variable && !cambio && i > 0 && i >= pagos.length - 3; i--) {
    const antes = pagos[i - 1]!;
    const ahora = pagos[i]!;
    if (!parecidos(antes.c, ahora.c, 1)) {
      cambio = { antes: deCentavos(antes.c), ahora: deCentavos(ahora.c), fecha: ahora.h.fecha };
    }
  }
  return {
    clave,
    nombre: nombreComercio(ultimo.h.nombre),
    frecuencia: ritmo.frecuencia,
    esSuscripcion: RE_SUSCRIPCION.test(t),
    monto: deCentavos(ultimo.c),
    variable,
    alMes: deCentavos((base * por) / entre),
    veces: pagos.length,
    primera: pagos[0]!.h.fecha,
    ultima: ultimo.h.fecha,
    proxima,
    cambio,
    parado: fechas.diasEntre(proxima, hoy) > ritmo.holgura + 4,
    cuentaId: ultimo.h.cuentaId,
    categoriaId: ultimo.h.categorias[0]?.id ?? null,
    programado:
      pagos.some((p) => p.h.recurrenteId !== null) ||
      programados.has(comercioDe(nombreComercio(ultimo.h.nombre))),
    movimientoId: ultimo.h.id,
  };
}

export function buscarCobros(
  historia: readonly Hecho[],
  monedaDe: (cuentaId: string) => string,
  hoy: Fecha,
  opciones: { ignorados?: ReadonlySet<string>; programados?: ReadonlySet<string> } = {},
): CobroFijo[] {
  const grupos = new Map<string, Pago[]>();
  for (const h of historia) {
    if (h.tipo !== 'gasto' || !h.nombre || h.fecha > hoy) continue;
    const comercio = comercioDe(h.nombre);
    if (comercio.length < 3 || tipoDeCosto(h.nombre)) continue;
    const k = `${comercio}|${monedaDe(h.cuentaId)}`;
    const p = { h, c: positivo(aCentavos(h.importe)), base: positivo(aCentavos(h.base)) };
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }

  const cobros: CobroFijo[] = [];
  for (const [k, pagos] of grupos) {
    if (opciones.ignorados?.has(k)) continue;
    const t = normal(pagos[0]!.h.nombre);
    const conocido = RE_SUSCRIPCION.test(t) || RE_SERVICIO.test(t);
    if (RE_COMPRA.test(t) && !conocido) continue;
    const programados = opciones.programados ?? new Set<string>();
    const probar = (g: Pago[], clave: string): boolean => {
      const dias = porDia(enOrden(g));
      let ritmo = ritmoDe(dias.map((p) => p.h.fecha));
      // Una suscripción conocida se reconoce desde el segundo cobro.
      if (!ritmo && conocido && dias.length === 2) {
        const salto = fechas.diasEntre(dias[0]!.h.fecha, dias[1]!.h.fecha);
        ritmo =
          RITMOS.find((r) => r.frecuencia === 'mensual' && Math.abs(salto - r.dias) <= r.holgura) ??
          null;
      }
      if (!ritmo) return false;
      const estables = dias.slice(1).filter((p, i) => parecidos(p.c, dias[i]!.c, 8)).length;
      const estable = estables / (dias.length - 1) >= 0.5;
      // Lo que cambia de monto solo cuenta si es un servicio de cada mes.
      if (!estable && !(conocido && ritmo.frecuencia === 'mensual')) return false;
      cobros.push(hacerCobro(clave, dias, ritmo, hoy, programados));
      return true;
    };
    const porPrecio = porMonto(pagos).filter((g) => g.length >= 3);
    // Dos precios que conviven en el tiempo son dos planes; uno detrás del otro es un aumento.
    const conviven =
      porPrecio.length > 1 &&
      porPrecio.every((g) => {
        const o = enOrden(g);
        return porPrecio.some((otro) => {
          if (otro === g) return false;
          const x = enOrden(otro);
          return o[0]!.h.fecha < x.at(-1)!.h.fecha && x[0]!.h.fecha < o.at(-1)!.h.fecha;
        });
      });
    if (conviven) {
      porPrecio.forEach((g, i) => probar(g, i === 0 ? k : `${k}|${i + 1}`));
    } else probar(pagos, k);
  }
  return cobros.sort((a, b) => {
    const x = aCentavos(a.alMes);
    const y = aCentavos(b.alMes);
    return x < y ? 1 : x > y ? -1 : a.nombre.localeCompare(b.nombre);
  });
}

/** Lo que suman al mes los que siguen llegando. */
export function totalAlMes(cobros: readonly CobroFijo[]): TextoMonto {
  return deCentavos(cobros.filter((c) => !c.parado).reduce((s, c) => s + aCentavos(c.alMes), 0n));
}
