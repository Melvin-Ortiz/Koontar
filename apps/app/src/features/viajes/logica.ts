// Cómo va un viaje: cuánto queda y cuánto se puede gastar por día.
import { aCentavos, deCentavos, fechas, proporcion, restar, type TextoMonto } from '@koontar/core';

import type { Viaje } from '@/lib/tipos';

export type EstadoViaje = {
  fase: 'antes' | 'durante' | 'despues';
  /** Días que faltan: para salir (antes) o de viaje, contando hoy (durante). */
  dias: number;
  queda: TextoMonto | null;
  pasado: boolean;
  /** Lo que queda repartido entre los días que faltan. */
  porDia: TextoMonto | null;
  uso: number | null;
};

export function estadoViaje(v: Viaje, hoy: string): EstadoViaje {
  const fase = hoy < v.desde ? 'antes' : hoy > v.hasta ? 'despues' : 'durante';
  const dias =
    fase === 'antes'
      ? fechas.diasEntre(hoy, v.desde)
      : fase === 'durante'
        ? fechas.diasEntre(hoy, v.hasta) + 1
        : 0;
  if (!v.presupuesto) return { fase, dias, queda: null, pasado: false, porDia: null, uso: null };
  const queda = restar(v.presupuesto, v.gastado);
  const pasado = queda.startsWith('-');
  const paraRepartir = fase === 'antes' ? fechas.diasEntre(v.desde, v.hasta) + 1 : dias;
  return {
    fase,
    dias,
    queda,
    pasado,
    porDia:
      pasado || paraRepartir === 0 ? null : deCentavos(aCentavos(queda) / BigInt(paraRepartir)),
    uso: Math.min(1, proporcion(v.gastado, v.presupuesto)),
  };
}

/** Lo que falta para salir o para volver; ya terminado, nada. */
export function cuandoViaje(e: Pick<EstadoViaje, 'fase' | 'dias'>): string | null {
  if (e.fase === 'antes') return `Sales en ${e.dias} ${e.dias === 1 ? 'día' : 'días'}`;
  if (e.fase === 'durante') return e.dias === 1 ? 'Último día' : `Quedan ${e.dias} días`;
  return null;
}

/** "3 al 10 de enero" o "28 dic al 4 ene". */
export function rangoFechas(desde: string, hasta: string, hoy: string): string {
  return `${fechas.corta(desde, hoy)} al ${fechas.corta(hasta, hoy)}`;
}
