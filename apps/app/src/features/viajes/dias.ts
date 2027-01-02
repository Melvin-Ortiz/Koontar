// Lo gastado cada día de un viaje, en la moneda del destino. Lógica pura.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';

type Gasto = {
  fecha: Fecha;
  partidas: readonly { importe_base: TextoMonto }[];
  moneda_original?: string | null;
  monto_original?: TextoMonto | null;
};

const MAXIMO = 21;

/**
 * Un monto por cada día, del primero (o del primer gasto, si se pagó algo antes) a hoy o al último.
 * `aDestino` pasa de la moneda principal a la del viaje; sin tasa, ese gasto no suma.
 */
export function gastoPorDiaDeViaje(
  gastos: readonly Gasto[],
  viaje: { desde: Fecha; hasta: Fecha; moneda: string },
  hoy: Fecha,
  aDestino: (base: TextoMonto) => TextoMonto | null,
): { fecha: Fecha; monto: TextoMonto }[] {
  const fin = hoy < viaje.hasta ? hoy : viaje.hasta;
  if (fin < viaje.desde) return [];
  const n = Math.min(MAXIMO, fechas.diasEntre(viaje.desde, fin) + 1);
  const desde = fechas.sumarDias(fin, 1 - n);
  const suma = new Map<Fecha, bigint>();
  for (const g of gastos) {
    const m =
      g.moneda_original === viaje.moneda && g.monto_original
        ? g.monto_original
        : aDestino((g.partidas[0]?.importe_base ?? '0').replace('-', ''));
    if (m) suma.set(g.fecha, (suma.get(g.fecha) ?? 0n) + aCentavos(m));
  }
  return Array.from({ length: n }, (_, k) => {
    const fecha = fechas.sumarDias(desde, k);
    return { fecha, monto: deCentavos(suma.get(fecha) ?? 0n) };
  });
}
