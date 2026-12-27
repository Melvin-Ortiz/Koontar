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
    explicacion:
      'Compara lo que entra con lo que gastas en los últimos tres meses. Lo que no gastas es lo que ahorras.',
    mejorar:
      'Aparta una parte apenas cobras, antes de gastar. Empieza con el 5 % y sube poco a poco hasta el 20 %.',
    bien: 'Sigue apartando apenas cobras para que el ahorro no dependa de lo que sobre.',
    accion: { etiqueta: 'Revisar mi presupuesto', ruta: '/presupuesto' },
  },
  deuda: {
    icono: 'bank',
    explicacion:
      'Mide qué parte de tu ingreso se va en cuotas de préstamos cada mes. Lo sano es que no pase del 35 %.',
    mejorar:
      'Paga primero la deuda con la tasa más alta y evita tomar préstamos nuevos hasta bajar tus cuotas.',
    bien: 'Mantén tus cuotas por debajo del 35 % de lo que ganas antes de tomar una deuda nueva.',
    accion: { etiqueta: 'Ver mis deudas', ruta: '/patrimonio' },
  },
  emergencia: {
    icono: 'shield-check',
    explicacion:
      'Cuenta cuántos meses de gastos podrías cubrir con lo que tienes en efectivo, banco, ahorros y tu fondo de emergencia.',
    mejorar:
      'Crea un fondo de emergencia y apórtale algo en cada cobro, aunque sea poco. La meta son tres meses de gastos.',
    bien: 'Guarda tu fondo en una cuenta aparte y úsalo solo para imprevistos de verdad.',
    accion: {
      etiqueta: 'Crear mi fondo de emergencia',
      ruta: '/meta/nueva',
      params: { tipo: 'emergencia' },
    },
  },
  credito: {
    icono: 'credit-card',
    explicacion:
      'Mide cuánto de tu límite de tarjetas estás usando. Usar mucho del límite cuesta intereses y afecta tu historial.',
    mejorar: 'Paga el total al corte cuando puedas y trata de no usar más del 30 % de tu límite.',
    bien: 'Sigue pagando el total al corte para no pagar intereses.',
    accion: { etiqueta: 'Ver mis tarjetas', ruta: '/patrimonio' },
  },
  constancia: {
    icono: 'calendar',
    explicacion:
      'Mientras más meses anotes, más preciso es este puntaje y mejor te entiende Koontar.',
    mejorar: 'Anota tus gastos cada día. Toma menos de un minuto y puedes activar un recordatorio.',
    bien: 'Llevas tus cuentas al día. Sigue así.',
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
  baja: 'Aún hay pocos datos: el puntaje es una primera idea.',
  media: 'Con tres meses de datos, el puntaje será más preciso.',
  alta: 'Basado en tus últimos tres meses.',
};

/** ¿La dimensión ya tiene todos sus puntos (o casi)? */
export function estaBien(d: Dimension): boolean {
  return d.puntos >= d.maximo * 0.8;
}
