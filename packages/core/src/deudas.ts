/**
 * Préstamos, tarjetas y planes de salida.
 *
 * Los importes entran y salen como texto decimal; por dentro se trabaja en centavos
 * enteros (`number`, seguro hasta 90 billones) y se redondea en cada periodo, igual que
 * hace un banco. Las tasas son porcentajes anuales nominales ("24" = 24 %).
 */
import { aCentavos, deCentavos, type TextoMonto } from './monto';
import { sumarMeses, type Fecha } from './fechas';

const c = (t: TextoMonto) => Number(aCentavos(t));
const t = (n: number) => deCentavos(BigInt(Math.round(n)));

export type Cuota = {
  numero: number;
  fecha: Fecha;
  cuota: TextoMonto;
  interes: TextoMonto;
  capital: TextoMonto;
  saldo: TextoMonto;
};

/** Cuota fija (sistema francés) para un capital, tasa anual y plazo en meses. */
export function cuotaFija(capital: TextoMonto, tasaAnual: number, meses: number): TextoMonto {
  const P = c(capital);
  if (meses <= 0) throw new Error('Plazo inválido');
  const i = tasaAnual / 100 / 12;
  if (i === 0) return t(Math.ceil(P / meses));
  return t((P * i) / (1 - Math.pow(1 + i, -meses)));
}

/** Tabla de amortización con cuota fija. La última cuota ajusta el redondeo. */
export function tablaAmortizacion(
  capital: TextoMonto,
  tasaAnual: number,
  meses: number,
  inicio: Fecha,
  cuota?: TextoMonto,
): Cuota[] {
  const i = tasaAnual / 100 / 12;
  const q = c(cuota ?? cuotaFija(capital, tasaAnual, meses));
  let saldo = c(capital);
  const filas: Cuota[] = [];
  for (let n = 1; n <= Math.max(meses, 1) * 3 && saldo > 0; n++) {
    const interes = Math.round(saldo * i);
    let pago = q;
    if (pago <= interes) throw new Error('La cuota no cubre el interés');
    let capitalPagado = pago - interes;
    if (capitalPagado >= saldo || n === meses) {
      capitalPagado = saldo;
      pago = saldo + interes;
    }
    saldo -= capitalPagado;
    filas.push({
      numero: n,
      fecha: sumarMeses(inicio, n - 1),
      cuota: t(pago),
      interes: t(interes),
      capital: t(capitalPagado),
      saldo: t(saldo),
    });
  }
  return filas;
}

/**
 * Cómo se reparte un pago de préstamo entre interés y capital, dado el saldo actual.
 * Para el formulario de "Pago de préstamo": propone el interés del mes.
 */
export function repartoPago(saldo: TextoMonto, tasaAnual: number, pago: TextoMonto) {
  const interes = Math.round(Math.abs(c(saldo)) * (tasaAnual / 100 / 12));
  const p = c(pago);
  const i = Math.min(interes, Math.max(p - 1, 0));
  return { interes: t(i), capital: t(p - i) };
}

/**
 * Préstamo informal con "rédito": se paga un porcentaje del capital cada periodo. Si
 * lo que se paga no supera el rédito, el capital no baja nunca: eso es lo que hay que avisar.
 */
export function redito(capital: TextoMonto, reditoPct: number, pagoPorPeriodo: TextoMonto) {
  const r = Math.round(c(capital) * (reditoPct / 100));
  const p = c(pagoPorPeriodo);
  return {
    redito: t(r),
    abonoCapital: t(Math.max(p - r, 0)),
    capitalNoBaja: p <= r,
  };
}

/**
 * El piso del pago mínimo de una tarjeta, en su propia moneda: RD$ 500 en pesos, 10 en dólares
 * o euros. En otra moneda no se inventa uno.
 */
export function pisoDelMinimo(moneda: string): TextoMonto {
  return { DOP: '500', USD: '10', EUR: '10' }[moneda] ?? '0';
}

/** Lo menos que un banco en RD pide bajar de una tarjeta cada mes: la parte 36 de lo que se debe. */
export const CAPITAL_MINIMO_PCT = 100 / 36;

/**
 * Lo que cobra en promedio una tarjeta en RD, en porcentaje anual (Banco Central, septiembre de
 * 2026). Solo se usa mientras la persona no ponga la suya, y la app lo dice.
 */
export const TASA_TARJETA_USUAL = 58;

/**
 * Pago mínimo de una tarjeta que ya cobra intereses: los del mes más la parte 36 del saldo, o el
 * porcentaje de la cuenta si es mayor. Con menos que eso la deuda casi no baja.
 */
export function minimoTarjeta(
  saldo: TextoMonto,
  tasaAnual: number,
  pct: number,
  piso: TextoMonto = '0',
): TextoMonto {
  const s = Math.abs(c(saldo));
  const conIntereses = s * (tasaAnual / 1200) + (s * CAPITAL_MINIMO_PCT) / 100;
  return t(Math.max(tasaAnual > 0 ? conIntereses : 0, (s * pct) / 100, Math.min(c(piso), s)));
}

/**
 * Lo que cuesta pagar solo el mínimo de una tarjeta: meses hasta saldarla e intereses
 * totales. El mínimo se modela como los intereses del mes más `minimoPct` del saldo,
 * con un piso de `minimoFijo` (así lo calculan los bancos en RD).
 */
export function costoDelMinimo(
  saldo: TextoMonto,
  tasaAnual: number,
  minimoPct = CAPITAL_MINIMO_PCT,
  minimoFijo: TextoMonto = '500',
): { meses: number; intereses: TextoMonto; nunca: boolean } {
  let s = Math.abs(c(saldo));
  const i = tasaAnual / 100 / 12;
  const piso = c(minimoFijo);
  let intereses = 0;
  let meses = 0;
  while (s > 0 && meses < 600) {
    const int = Math.round(s * i);
    const pago = Math.min(Math.max(int + Math.round(s * (minimoPct / 100)), piso), s + int);
    if (pago <= int) return { meses: 0, intereses: t(0), nunca: true };
    intereses += int;
    s = s + int - pago;
    meses++;
  }
  return { meses, intereses: t(intereses), nunca: meses >= 600 };
}

export type DeudaPlan = {
  id: string;
  nombre: string;
  saldo: TextoMonto;
  tasaAnual: number;
  minimo: TextoMonto;
};

export type Estrategia = 'avalancha' | 'bola_de_nieve';

export type ResultadoPlan = {
  meses: number;
  libreEn: Fecha | null;
  intereses: TextoMonto;
  orden: string[];
  porDeuda: { id: string; mesSaldada: number }[];
  /** Lo que se paga cada mes entre todas: los mínimos más el extra. */
  alMes: TextoMonto;
  /** Cómo se reparte el pago del primer mes. */
  primerMes: { id: string; pago: TextoMonto }[];
};

/**
 * Plan de salida: cada mes se paga el mínimo de todas y lo que sobra (extra) va a la
 * primera según la estrategia. Avalancha: tasa más alta primero (paga menos interés).
 * Bola de nieve: saldo más pequeño primero (se ven victorias antes).
 */
export function planDeSalida(
  deudas: readonly DeudaPlan[],
  estrategia: Estrategia,
  extraMensual: TextoMonto,
  hoy: Fecha,
): ResultadoPlan {
  const vivas = deudas
    .map((d) => ({ ...d, s: Math.abs(c(d.saldo)), m: c(d.minimo), i: d.tasaAnual / 100 / 12 }))
    .filter((d) => d.s > 0);
  const orden = [...vivas]
    .sort((a, b) =>
      estrategia === 'avalancha'
        ? b.tasaAnual - a.tasaAnual || a.s - b.s
        : a.s - b.s || b.tasaAnual - a.tasaAnual,
    )
    .map((d) => d.id);
  const presupuesto = vivas.reduce((acc, d) => acc + d.m, 0) + c(extraMensual);
  let intereses = 0;
  let mes = 0;
  const saldadas: { id: string; mesSaldada: number }[] = [];
  const primero = new Map<string, number>(vivas.map((d) => [d.id, 0]));
  while (vivas.some((d) => d.s > 0) && mes < 600) {
    mes++;
    for (const d of vivas) {
      if (d.s <= 0) continue;
      const int = Math.round(d.s * d.i);
      d.s += int;
      intereses += int;
    }
    let disponible = presupuesto;
    for (const d of vivas) {
      if (d.s <= 0) continue;
      const p = Math.min(d.m, d.s, disponible);
      d.s -= p;
      disponible -= p;
      if (mes === 1) primero.set(d.id, p);
    }
    for (const id of orden) {
      const d = vivas.find((x) => x.id === id);
      if (!d || d.s <= 0 || disponible <= 0) continue;
      const p = Math.min(d.s, disponible);
      d.s -= p;
      disponible -= p;
      if (mes === 1) primero.set(id, primero.get(id)! + p);
    }
    for (const d of vivas) {
      if (d.s <= 0 && !saldadas.some((x) => x.id === d.id))
        saldadas.push({ id: d.id, mesSaldada: mes });
    }
    if (presupuesto <= 0) break;
  }
  const libre = vivas.every((d) => d.s <= 0);
  return {
    meses: mes,
    libreEn: libre ? sumarMeses(hoy, mes) : null,
    intereses: t(intereses),
    orden,
    porDeuda: saldadas,
    alMes: t(presupuesto),
    primerMes: orden.map((id) => ({ id, pago: t(primero.get(id)!) })),
  };
}

/**
 * Lo mínimo que hay que poner de más cada mes para quedar libre en `meses`, redondeado hacia arriba
 * a decenas. Cero si los pagos de hoy ya llegan.
 */
export function extraParaPlazo(
  deudas: readonly DeudaPlan[],
  estrategia: Estrategia,
  meses: number,
  hoy: Fecha,
): TextoMonto {
  const llega = (extra: number) => {
    const r = planDeSalida(deudas, estrategia, t(extra), hoy);
    return r.libreEn !== null && r.meses <= meses;
  };
  if (llega(0)) return t(0);
  // Con lo que se debe más un mes de intereses, todo se salda en el primer pago.
  let alto = deudas.reduce(
    (a, d) => a + Math.ceil(Math.abs(c(d.saldo)) * (1 + d.tasaAnual / 1200)) + 100,
    0,
  );
  let bajo = 0;
  while (alto - bajo > 1000) {
    const medio = Math.floor((alto + bajo) / 2000) * 1000;
    if (medio <= bajo) break;
    if (llega(medio)) alto = medio;
    else bajo = medio;
  }
  return t(Math.ceil(alto / 1000) * 1000);
}

/**
 * Juntar las deudas más caras en un préstamo nuevo, pagando cada mes lo mismo que hoy: solo entran
 * las que cobran más que él. Los gastos del préstamo se suman a lo que se debe y al costo.
 */
export function juntarDeudas(
  deudas: readonly DeudaPlan[],
  actual: ResultadoPlan,
  prestamo: { tasaAnual: number; meses: number; gastos: TextoMonto },
  estrategia: Estrategia,
  hoy: Fecha,
): {
  entran: string[];
  cuota: TextoMonto;
  /** Lo que ahorra (o lo que cuesta de más, en negativo) hasta quedar libre. */
  ahorro: TextoMonto;
  /** Cuánto sube el pago del mes si la cuota nueva no cabe en lo que se paga hoy. */
  sube: TextoMonto;
  plan: ResultadoPlan;
} | null {
  const entran = deudas.filter((d) => d.tasaAnual > prestamo.tasaAnual && c(d.saldo) !== 0);
  if (entran.length === 0 || prestamo.meses <= 0) return null;
  const capital = t(entran.reduce((a, d) => a + Math.abs(c(d.saldo)), 0) + c(prestamo.gastos));
  const cuota = cuotaFija(capital, prestamo.tasaAnual, prestamo.meses);
  const quedan = deudas.filter((d) => !entran.includes(d));
  const minimos = quedan.reduce((a, d) => a + c(d.minimo), 0) + c(cuota);
  const extra = Math.max(c(actual.alMes) - minimos, 0);
  const plan = planDeSalida(
    [
      ...quedan,
      { id: 'nuevo', nombre: '', saldo: capital, tasaAnual: prestamo.tasaAnual, minimo: cuota },
    ],
    estrategia,
    t(extra),
    hoy,
  );
  return {
    entran: entran.map((d) => d.id),
    cuota,
    ahorro: t(c(actual.intereses) - c(plan.intereses) - c(prestamo.gastos)),
    sube: t(Math.max(minimos - c(actual.alMes), 0)),
    plan,
  };
}
