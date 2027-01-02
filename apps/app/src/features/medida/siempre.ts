// Los pagos que casi todo el mundo tiene: se marcan de una lista en vez de escribirlos uno por uno.
import { aCentavos, fechas, leerEntrada, sumar, type Fecha, type TextoMonto } from '@koontar/core';

import type { NombreIcono } from '@/ui/iconos';

export type PagoComun = {
  clave: string;
  nombre: string;
  icono: NombreIcono;
  /** Cómo empieza el nombre de su categoría. */
  categoria: string;
};

export const COMUNES: readonly PagoComun[] = [
  { clave: 'casa', nombre: 'Alquiler', icono: 'house', categoria: 'Alquiler' },
  { clave: 'luz', nombre: 'Luz', icono: 'lightning', categoria: 'Luz' },
  { clave: 'agua', nombre: 'Agua', icono: 'drop', categoria: 'Agua' },
  { clave: 'internet', nombre: 'Internet', icono: 'wifi-high', categoria: 'Internet' },
  { clave: 'celular', nombre: 'Celular', icono: 'device-mobile', categoria: 'Recargas' },
  { clave: 'colegio', nombre: 'Colegio', icono: 'graduation-cap', categoria: 'Colegio' },
  { clave: 'seguro', nombre: 'Seguro', icono: 'shield-check', categoria: 'Seguros' },
  { clave: 'gimnasio', nombre: 'Gimnasio', icono: 'barbell', categoria: 'Gimnasio' },
  { clave: 'netflix', nombre: 'Netflix', icono: 'play-circle', categoria: 'Suscripciones' },
  { clave: 'musica', nombre: 'Música', icono: 'play-circle', categoria: 'Suscripciones' },
  { clave: 'ayuda', nombre: 'Ayuda a la familia', icono: 'hand-heart', categoria: 'Ayuda' },
  { clave: 'limpieza', nombre: 'Limpieza', icono: 'couch', categoria: 'Hogar' },
];

const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/** Los de la lista que todavía no tiene programados, ni por nombre ni con otro parecido. */
export function sinTener(
  tiene: readonly { nombre: string; categoria: string | null }[],
): PagoComun[] {
  return COMUNES.filter(
    (c) =>
      !tiene.some((x) => {
        const n = plano(x.nombre);
        if (n.includes(plano(c.nombre))) return true;
        // Con una suscripción puesta puede tener otras; con la luz puesta, ya está.
        return (
          c.categoria !== 'Suscripciones' &&
          !!x.categoria &&
          plano(x.categoria).startsWith(plano(c.categoria))
        );
      }),
  );
}

/** La próxima vez que cae ese día del mes: hoy cuenta, y el 31 de un mes corto es el último. */
export function proximaDelDia(dia: number, hoy: Fecha): Fecha {
  const { anio, mes } = fechas.partes(hoy);
  const en = (a: number, m: number) => fechas.crear(a, m, Math.min(dia, fechas.diasDelMes(a, m)));
  const este = en(anio, mes);
  return este >= hoy ? este : mes === 12 ? en(anio + 1, 1) : en(anio, mes + 1);
}

export type Elegido = {
  clave: string;
  nombre: string;
  icono: NombreIcono;
  monto: string;
  dia: number;
  categoriaId: string | null;
  cuentaId: string | null;
  /** Uno que ya se vio en sus movimientos trae su ritmo y su fecha. */
  visto?: { frecuencia: 'semanal' | 'quincenal' | 'mensual' | 'anual'; proxima: Fecha };
};

const vale = (x: Elegido) => {
  const m = leerEntrada(x.monto);
  return m && aCentavos(m) > 0n ? m : null;
};

/** El primero al que le falta el monto. */
export const sinMonto = (xs: readonly Elegido[]) => xs.find((x) => !vale(x)) ?? null;

export const totalElegidos = (xs: readonly Elegido[]): TextoMonto =>
  sumar(xs.map((x) => vale(x) ?? '0'));
