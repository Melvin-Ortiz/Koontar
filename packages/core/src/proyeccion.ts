/**
 * "¿Llego a fin de mes?": el disponible de hoy y lo que viene, día a día.
 */
import { aCentavos, deCentavos, multiplicar, type TextoMonto } from './monto';
import { sumarDias, type Fecha } from './fechas';

export type Evento = {
  fecha: Fecha;
  tipo: string;
  titulo: string;
  monto: TextoMonto | null;
  moneda: string;
};

export type PuntoFlujo = { fecha: Fecha; saldo: TextoMonto; eventos: Evento[] };

/**
 * Proyecta el saldo diario desde `hoy` hasta `hasta`. Los eventos en otra moneda se
 * convierten con `tasas` (moneda → tasa en texto); sin tasa no se cuentan.
 */
export function proyectar(
  saldoHoy: TextoMonto,
  eventos: readonly Evento[],
  hoy: Fecha,
  hasta: Fecha,
  monedaBase: string,
  tasas: Record<string, string> = {},
): { puntos: PuntoFlujo[]; minimo: TextoMonto; fechaMinimo: Fecha; quedaNegativo: boolean } {
  let saldo = aCentavos(saldoHoy);
  const puntos: PuntoFlujo[] = [];
  let minimo = saldo;
  let fechaMinimo = hoy;
  for (let d = hoy; d <= hasta; d = sumarDias(d, 1)) {
    const del = eventos.filter((e) => e.fecha === d);
    for (const e of del) {
      if (!e.monto) continue;
      let m: string | null = e.monto;
      if (e.moneda !== monedaBase) {
        const tasa = tasas[e.moneda];
        m = tasa ? multiplicar(e.monto, tasa) : null;
      }
      if (m) saldo += aCentavos(m);
    }
    if (saldo < minimo) {
      minimo = saldo;
      fechaMinimo = d;
    }
    puntos.push({ fecha: d, saldo: deCentavos(saldo), eventos: del });
  }
  return { puntos, minimo: deCentavos(minimo), fechaMinimo, quedaNegativo: minimo < 0n };
}
