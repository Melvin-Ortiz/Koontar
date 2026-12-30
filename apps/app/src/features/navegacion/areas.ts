import type { NombreIcono } from '@/ui/iconos';

/** Cinco áreas sin duplicados. Ajustes y perfil se abren desde el avatar; "Más" no existe. */
export const AREAS: {
  ruta: string;
  nombre: 'index' | 'movimientos' | 'plan' | 'patrimonio' | 'analisis';
  etiqueta: string;
  icono: NombreIcono;
}[] = [
  { ruta: '/', nombre: 'index', etiqueta: 'Inicio', icono: 'house' },
  { ruta: '/movimientos', nombre: 'movimientos', etiqueta: 'Movimientos', icono: 'list' },
  { ruta: '/plan', nombre: 'plan', etiqueta: 'Plan', icono: 'target' },
  { ruta: '/patrimonio', nombre: 'patrimonio', etiqueta: 'Patrimonio', icono: 'scales' },
  { ruta: '/analisis', nombre: 'analisis', etiqueta: 'Análisis', icono: 'chart-bar' },
];

/** El área a la que pertenece una ruta de detalle (para marcarla en la navegación). */
export function areaDeRuta(nombre: string): string {
  if (['index', 'avisos', 'traer'].includes(nombre)) return 'index';
  if (nombre.startsWith('movimiento') || ['importar', 'recurrentes', 'anotar'].includes(nombre))
    return 'movimientos';
  if (
    nombre.startsWith('meta') ||
    nombre.startsWith('san') ||
    nombre === 'plan' ||
    nombre === 'presupuesto' ||
    nombre === 'cierre' ||
    nombre.startsWith('herramientas/regalia')
  )
    return 'plan';
  if (
    ['cuenta', 'deuda', 'me-deben', 'viaje'].some((x) => nombre.startsWith(x)) ||
    nombre === 'monedas' ||
    nombre === 'patrimonio'
  )
    return 'patrimonio';
  if (
    ['analisis', 'salud', 'cobros', 'costos'].includes(nombre) ||
    nombre.startsWith('herramientas')
  )
    return 'analisis';
  return '';
}

export const ES_AREA = new Set(AREAS.map((a) => a.nombre as string));
