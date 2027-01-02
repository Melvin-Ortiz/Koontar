// Los primeros pasos: qué hacer después del registro, en el orden que le sirve a cada quien según
// lo que dijo que quería lograr. Un paso está hecho cuando los datos lo dicen, no cuando se toca.
import type { NombreIcono } from '@/ui/iconos';

export type Paso = {
  id: 'saldo' | 'gasto' | 'sueldo' | 'fijos' | 'limite' | 'meta' | 'deuda';
  icono: NombreIcono;
  titulo: string;
  porque: string;
  accion: string;
  ruta: string;
  hecho: boolean;
};

export type DatosPasos = {
  objetivo: string | null | undefined;
  conSaldo: boolean;
  conGasto: boolean;
  conSueldo: boolean;
  conFijos: boolean;
  conLimite: boolean;
  conMeta: boolean;
  conDeuda: boolean;
  /** La cuenta que se abre para poner el saldo, si solo hay una. */
  cuenta?: string;
  saltados?: readonly string[];
};

export function primerosPasos(d: DatosPasos): Paso[] {
  const p: Record<Paso['id'], Omit<Paso, 'id'>> = {
    saldo: {
      icono: 'wallet',
      titulo: 'Di cuánto tienes hoy',
      porque: 'De ahí sale lo que puedes gastar.',
      accion: 'Poner mi saldo',
      ruta: d.cuenta ? `/cuenta/${d.cuenta}?ajustar=1` : '/patrimonio',
      hecho: d.conSaldo,
    },
    gasto: {
      icono: 'note-pencil',
      titulo: 'Anota tu primer gasto',
      porque: 'Di o escribe "500 de comida" y listo.',
      accion: 'Anotar un gasto',
      ruta: '/anotar',
      hecho: d.conGasto,
    },
    sueldo: {
      icono: 'briefcase',
      titulo: 'Di cuánto ganas',
      porque: 'Para saber si llegas a fin de mes.',
      accion: 'Poner mi sueldo',
      ruta: '/ajustes/perfil?ver=cobro',
      hecho: d.conSueldo,
    },
    fijos: {
      icono: 'repeat',
      titulo: 'Marca lo que pagas siempre',
      porque: 'Luz, internet, alquiler: te avisamos antes.',
      accion: 'Elegir mis pagos',
      ruta: '/recurrentes?siempre=1',
      hecho: d.conFijos,
    },
    limite: {
      icono: 'gauge',
      titulo: 'Ponle un límite al mes',
      porque: 'Te decimos cuánto te queda cada día.',
      accion: 'Poner un límite',
      ruta: '/plan?limite=1',
      hecho: d.conLimite,
    },
    meta: {
      icono: 'target',
      titulo: 'Anota una meta',
      porque: 'Nueva o ya empezada: te decimos cuánto apartar.',
      accion: 'Crear una meta',
      ruta: d.objetivo === 'ahorrar' ? '/meta/nueva' : '/meta/nueva?tipo=emergencia',
      hecho: d.conMeta,
    },
    deuda: {
      icono: 'receipt',
      titulo: 'Anota lo que debes',
      porque: 'Te armamos el plan para salir antes.',
      accion: 'Agregar una deuda',
      ruta: '/cuenta/nueva',
      hecho: d.conDeuda,
    },
  };
  const orden: Paso['id'][] =
    d.objetivo === 'ahorrar'
      ? ['saldo', 'gasto', 'meta', 'sueldo', 'fijos']
      : d.objetivo === 'deudas'
        ? ['saldo', 'deuda', 'gasto', 'sueldo', 'fijos']
        : d.objetivo === 'todo'
          ? ['saldo', 'gasto', 'sueldo', 'fijos', 'limite', 'meta']
          : ['saldo', 'gasto', 'sueldo', 'limite', 'fijos'];
  return orden.map((id) => ({
    id,
    ...p[id],
    hecho: p[id].hecho || !!d.saltados?.includes(id),
  }));
}
