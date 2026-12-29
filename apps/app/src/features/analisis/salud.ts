// Qué significa cada dimensión de la salud financiera y qué hacer para mejorarla.
// Los puntos y las frases con cifras salen de calcularSalud (@koontar/core).
import type { Dimension, Salud } from '@koontar/core';

export type Guia = {
  icono: string;
  explicacion: string;
  mejorar: string;
  bien: string;
  accion: { etiqueta: string; ruta: string; params?: Record<string, string> };
};

export const GUIA_SALUD: Record<Dimension['clave'], Guia> = {
  ahorro: {
    icono: 'piggy-bank',
    explicacion: 'Lo que entra menos lo que gastas.',
    mejorar: 'Aparta el 5 % apenas cobres.',
    bien: 'Sigue apartando apenas cobras.',
    accion: { etiqueta: 'Revisar mi presupuesto', ruta: '/presupuesto' },
  },
  deuda: {
    icono: 'bank',
    explicacion: 'Lo sano: cuotas por debajo del 35 % de tu ingreso.',
    mejorar: 'Paga primero la de tasa más alta.',
    bien: 'Mantén tus cuotas así.',
    accion: { etiqueta: 'Ver mis deudas', ruta: '/patrimonio' },
  },
  emergencia: {
    icono: 'shield-check',
    explicacion: 'Cuántos meses de gastos cubres.',
    mejorar: 'Aporta a tu fondo en cada cobro. La meta: tres meses.',
    bien: 'Úsalo solo para imprevistos.',
    accion: {
      etiqueta: 'Crear mi fondo de emergencia',
      ruta: '/meta/nueva',
      params: { tipo: 'emergencia' },
    },
  },
  credito: {
    icono: 'credit-card',
    explicacion: 'Cuánto usas de tu límite.',
    mejorar: 'Baja del 30 % de tu límite.',
    bien: 'Sigue pagando el total al corte.',
    accion: { etiqueta: 'Ver mis tarjetas', ruta: '/patrimonio' },
  },
  constancia: {
    icono: 'calendar',
    explicacion: 'Mientras más anotes, más preciso.',
    mejorar: 'Anota tus gastos cada día.',
    bien: 'Vas al día.',
    accion: { etiqueta: 'Anotar un gasto', ruta: '/registrar' },
  },
};

export const TEXTO_NIVEL: Record<
  Salud['nivel'],
  { titulo: string; tono: 'peligro' | 'aviso' | 'entrada' | 'exito' }
> = {
  débil: { titulo: 'Débil', tono: 'peligro' },
  'en camino': { titulo: 'En camino', tono: 'aviso' },
  sana: { titulo: 'Sana', tono: 'entrada' },
  fuerte: { titulo: 'Fuerte', tono: 'exito' },
};

export const TEXTO_CONFIANZA: Record<Salud['confianza'], string> = {
  baja: 'Primera idea, con pocos datos.',
  media: 'Más preciso con tres meses.',
  alta: 'Basado en tus últimos tres meses.',
};

/** ¿La dimensión ya tiene todos sus puntos (o casi)? */
export function estaBien(d: Dimension): boolean {
  return d.puntos >= d.maximo * 0.8;
}
