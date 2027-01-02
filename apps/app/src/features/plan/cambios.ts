// Los gastos de dos meses, categoría por categoría, ordenados por lo que más cambió. Lógica pura.
import { aCentavos, deCentavos, type TextoMonto } from '@koontar/core';

type Linea = {
  categoria_id: string;
  padre_id?: string | null;
  tipo: 'gasto' | 'ingreso';
  total: TextoMonto;
};

export type CambioMes = {
  id: string;
  ahora: TextoMonto;
  antes: TextoMonto;
  /** Sin signo: hacia dónde va lo dice `sube`. */
  cambio: TextoMonto;
  sube: boolean;
};

export function cambiosEntre(
  ahora: readonly Linea[],
  antes: readonly Linea[],
  cuantos: number,
): CambioMes[] {
  const suma = (xs: readonly Linea[]) => {
    const m = new Map<string, bigint>();
    for (const x of xs) {
      if (x.tipo !== 'gasto') continue;
      const id = x.padre_id ?? x.categoria_id;
      m.set(id, (m.get(id) ?? 0n) + aCentavos(x.total));
    }
    return m;
  };
  const a = suma(ahora);
  const b = suma(antes);
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((id) => ({ id, x: a.get(id) ?? 0n, y: b.get(id) ?? 0n }))
    .map(({ id, x, y }) => ({ id, x, y, dif: x - y }))
    .filter((c) => c.dif !== 0n)
    .sort((p, q) => {
      const [u, v] = [p.dif < 0n ? -p.dif : p.dif, q.dif < 0n ? -q.dif : q.dif];
      return u < v ? 1 : u > v ? -1 : 0;
    })
    .slice(0, cuantos)
    .map(({ id, x, y, dif }) => ({
      id,
      ahora: deCentavos(x),
      antes: deCentavos(y),
      cambio: deCentavos(dif < 0n ? -dif : dif),
      sube: dif > 0n,
    }));
}
