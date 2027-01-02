// Lo que la persona anota una y otra vez, para que lo repita con un toque.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';

import { tipoDeCosto } from '../costos/logica';
import type { Hecho } from '../historia/datos';

export type Frecuente = {
  nombre: string;
  monto: TextoMonto;
  veces: number;
  categoriaId: string | null;
};

const DIAS = 120;

/** Los gastos sueltos que más se repiten, con lo que costaron la última vez. */
export function loQueMasAnotas(historia: readonly Hecho[], hoy: Fecha, cuantos = 4): Frecuente[] {
  const desde = fechas.sumarDias(hoy, -DIAS);
  const grupos = new Map<string, Frecuente & { ultima: Fecha }>();
  for (const h of historia) {
    // Lo programado llega solo: no hace falta anotarlo.
    if (h.tipo !== 'gasto' || h.recurrenteId || h.devolucion || !h.nombre.trim()) continue;
    // Lo que trae el banco, sus cargos incluidos, tampoco lo escribe la persona.
    if (h.delBanco || tipoDeCosto(h.nombre)) continue;
    if (h.fecha < desde || h.fecha > hoy) continue;
    const clave = h.nombre.trim().toLocaleLowerCase('es');
    const c = aCentavos(h.importe);
    const monto = deCentavos(c < 0n ? -c : c);
    const g = grupos.get(clave);
    if (!g)
      grupos.set(clave, {
        nombre: h.nombre.trim(),
        monto,
        veces: 1,
        ultima: h.fecha,
        categoriaId: h.categorias[0]?.id ?? null,
      });
    else {
      g.veces += 1;
      if (h.fecha > g.ultima) Object.assign(g, { ultima: h.fecha, monto });
    }
  }
  return [...grupos.values()]
    .filter((g) => g.veces >= 2)
    .sort((a, b) => b.veces - a.veces || (a.ultima < b.ultima ? 1 : -1))
    .slice(0, cuantos)
    .map(({ nombre, monto, veces, categoriaId }) => ({ nombre, monto, veces, categoriaId }));
}

/** Cómo se escribiría: "350 de Colmado". Sin comas: así la coma solo separa un gasto de otro. */
export const fraseDe = (f: Pick<Frecuente, 'nombre' | 'monto'>) =>
  `${f.monto.replace(/\.00$/, '')} de ${f.nombre}`;

/** Lo nuevo se suma a lo que ya estaba escrito. */
export const sumarFrase = (texto: string, frase: string) =>
  texto.trim() ? `${texto.trim().replace(/[,.;]$/, '')}, ${frase}` : frase;
