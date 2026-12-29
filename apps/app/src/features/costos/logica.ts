// Lo que se va en el banco: comisiones, intereses, mora, seguros de la tarjeta e impuestos a
// las transferencias. Se reconoce por el texto que imprimen los bancos. Lógica pura.
import { aCentavos, deCentavos, type Fecha, type TextoMonto } from '@koontar/core';

import type { Hecho } from '../historia/datos';
import { normal } from '../importar/lectura/valores';

export type TipoCosto = 'interes' | 'comision' | 'impuesto' | 'mora' | 'seguro';

export const NOMBRE_COSTO: Record<TipoCosto, string> = {
  interes: 'Intereses',
  comision: 'Comisiones y cargos',
  impuesto: 'Impuesto a transferencias',
  mora: 'Mora y sobregiros',
  seguro: 'Seguros del banco',
};

const REGLAS: [TipoCosto, RegExp][] = [
  ['mora', /\bmora\b|pago tardio|sobregiro|penalidad|exceso de limite|sobre ?limite/],
  [
    'impuesto',
    /0?\.15 ?%?|\bimp\.? ?(?:art|transf|ley|dgii)|impuesto (?:art|ley|transf|sobre|a las? transf|por transf|cheque)|cobro art|reten\.? ?ley|retencion ley|ley 288/,
  ],
  [
    'seguro',
    /seguro (?:de )?(?:proteccion|tarjeta|saldo|deuda|desgravamen|fraude|vida deudor|plastico|asalto|contra (?:robo|fraude))|prot(?:eccion)?\.? (?:de )?(?:fraude|tarjeta)/,
  ],
  [
    'interes',
    /interes(?:es)? (?:corriente|financ|por financ|de financ|bonific|del? (?:mes|periodo|prestamo|tarjeta)|avance|cobrad|cargad|sobre)|cargos? (?:por|de) financ|financiamiento|int\.? (?:corriente|financ)/,
  ],
  [
    'comision',
    /comision|\bcom\.? ?(?:por|serv|ret|transf|ach|lbtr|cajero|emision)|cargo (?:mensual|por|servicio|serv|fijo|bajo|emision|manejo)|manejo de cuenta|(?:costo|cargo) (?:de )?(?:emision|renovacion|membresia|reposicion)|bajo balance|balance minimo|cargo servicio/,
  ],
];
const RE_DEVUELTO = /revers|devol|reembol|ajuste a favor|bonificacion/;

/** Qué cargo del banco es, o null si es una compra normal. */
export function tipoDeCosto(nombre: string): TipoCosto | null {
  const t = normal(nombre);
  for (const [tipo, re] of REGLAS) if (re.test(t)) return tipo;
  return null;
}

export type Costo = {
  id: string;
  fecha: Fecha;
  nombre: string;
  tipo: TipoCosto;
  cuentaId: string;
  /** En la moneda principal. Negativo: el banco lo devolvió. */
  base: TextoMonto;
};

/**
 * Los cargos del banco en la historia. `interesesId` es la categoría de sistema donde queda
 * el interés que se separa al pagar un préstamo.
 */
export function buscarCostos(
  historia: readonly Hecho[],
  interesesId: string | null,
  esDelBanco: (cuentaId: string) => boolean,
): Costo[] {
  const salida: Costo[] = [];
  for (const h of historia) {
    if (h.tipo === 'pago_deuda') {
      const i = h.categorias.find((c) => c.id === interesesId);
      if (i) {
        salida.push({
          id: h.id,
          fecha: h.fecha,
          nombre: h.nombre || 'Interés de un préstamo',
          tipo: 'interes',
          cuentaId: h.otraCuentaId ?? h.cuentaId,
          base: i.base,
        });
      }
      continue;
    }
    if ((h.tipo !== 'gasto' && h.tipo !== 'ingreso') || !esDelBanco(h.cuentaId)) continue;
    const tipo = tipoDeCosto(h.nombre);
    if (!tipo) continue;
    if (h.tipo === 'ingreso' && !RE_DEVUELTO.test(normal(h.nombre))) continue;
    const c = aCentavos(h.base);
    salida.push({
      id: h.id,
      fecha: h.fecha,
      nombre: h.nombre,
      tipo,
      cuentaId: h.cuentaId,
      // Un gasto viene en negativo; una devolución, en positivo: aquí se suma lo que costó.
      base: deCentavos(-c),
    });
  }
  return salida;
}

export type ResumenCostos = {
  total: TextoMonto;
  porTipo: { tipo: TipoCosto; total: TextoMonto; veces: number }[];
  porCuenta: { cuentaId: string; total: TextoMonto }[];
  porMes: { mes: Fecha; total: TextoMonto }[];
};

export function resumir(costos: readonly Costo[], meses: readonly Fecha[]): ResumenCostos {
  const suma = <K>(clave: (c: Costo) => K) => {
    const m = new Map<K, { c: bigint; n: number }>();
    for (const x of costos) {
      const k = clave(x);
      const v = m.get(k) ?? { c: 0n, n: 0 };
      m.set(k, { c: v.c + aCentavos(x.base), n: v.n + 1 });
    }
    return [...m.entries()].sort((a, b) => (a[1].c < b[1].c ? 1 : -1));
  };
  const mes = new Map(suma((c) => `${c.fecha.slice(0, 7)}-01`));
  return {
    total: deCentavos(costos.reduce((s, c) => s + aCentavos(c.base), 0n)),
    porTipo: suma((c) => c.tipo).map(([tipo, v]) => ({ tipo, total: deCentavos(v.c), veces: v.n })),
    porCuenta: suma((c) => c.cuentaId).map(([cuentaId, v]) => ({
      cuentaId,
      total: deCentavos(v.c),
    })),
    porMes: meses.map((m) => ({ mes: m, total: deCentavos(mes.get(m)?.c ?? 0n) })),
  };
}

/** Qué hacer para pagar menos, solo con lo que se vio. */
export function consejos(costos: readonly Costo[]): { titulo: string; texto: string }[] {
  const de = (re: RegExp) => costos.filter((c) => re.test(normal(c.nombre)));
  const hay = (t: TipoCosto) => costos.some((c) => c.tipo === t);
  const salida: { titulo: string; texto: string }[] = [];
  if (hay('interes')) {
    salida.push({
      titulo: 'Paga la tarjeta completa',
      texto:
        'Si pagas todo lo del corte antes de la fecha límite, no te cobran intereses por tus compras.',
    });
  }
  if (hay('mora')) {
    salida.push({
      titulo: 'Activa el aviso de pago',
      texto: 'Koontar te avisa tres días antes de la fecha límite para que no pagues mora.',
    });
  }
  if (de(/cajero|\batm\b|\bath\b|retiro/).filter((c) => c.tipo === 'comision').length > 1) {
    salida.push({
      titulo: 'Usa los cajeros de tu banco',
      texto: 'Retirar en el cajero de otro banco casi siempre tiene comisión.',
    });
  }
  if (de(/avance/).length > 0) {
    salida.push({
      titulo: 'Evita los avances de efectivo',
      texto: 'Cobran comisión al momento y sus intereses empiezan a correr el mismo día.',
    });
  }
  if (hay('seguro')) {
    salida.push({
      titulo: 'Revisa el seguro de tu tarjeta',
      texto: 'Pregunta en tu banco si es obligatorio. Algunos se pueden cancelar.',
    });
  }
  return salida;
}
