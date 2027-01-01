// Lo último que usó la persona va primero en cada lista donde se elige algo: categorías, cuentas,
// personas, monedas y etiquetas. Sale de sus movimientos, así que es igual en todos sus equipos.
import { useCallback, useMemo } from 'react';

import { usePendientes, type Pendiente } from '@/lib/cola';
import { useEspacio } from '@/lib/espacio';
import { useQuery } from '@/lib/lectura';
import { supabase } from '@/lib/supabase';

/** De dónde salió el dinero y a dónde llegó no es lo mismo: cada lista mira lo suyo. */
export type Papel = 'sale' | 'entra';

export type Uso = {
  cuando: string;
  sale: string | null;
  entra: string | null;
  categorias: string[];
  etiquetas: string[];
  moneda: string | null;
};

/** Cuándo se usó por última vez cada cosa. Una cuenta lleva además su papel: "id@sale". */
export type Ultimos = ReadonlyMap<string, string>;

const CUANTOS = 200;

export function hacerUltimos(usos: readonly Uso[]): Ultimos {
  const m = new Map<string, string>();
  const ver = (clave: string | null | undefined, cuando: string) => {
    if (clave && cuando > (m.get(clave) ?? '')) m.set(clave, cuando);
  };
  for (const u of usos) {
    for (const papel of ['sale', 'entra'] as const) {
      if (!u[papel]) continue;
      ver(u[papel], u.cuando);
      ver(`${u[papel]}@${papel}`, u.cuando);
    }
    for (const x of [...u.categorias, ...u.etiquetas, u.moneda]) ver(x, u.cuando);
  }
  return m;
}

/**
 * Lo último usado, primero; lo que nunca se ha usado se queda detrás, en su orden de siempre. Una
 * cuenta que nunca tuvo ese papel va después de las que sí, por su último uso en cualquier otro.
 */
export function primeroLoUltimo<T>(
  lista: readonly T[],
  ultimos: Ultimos,
  clave: (x: T) => string,
  papel?: Papel,
): T[] {
  const fila = lista.map((x, i) => {
    const k = clave(x);
    return {
      x,
      i,
      suyo: (papel && ultimos.get(`${k}@${papel}`)) || '',
      otro: ultimos.get(k) ?? '',
    };
  });
  const masNuevo = (a: string, b: string) => (a === b ? 0 : a > b ? -1 : 1);
  return fila
    .sort((a, b) => masNuevo(a.suyo, b.suyo) || masNuevo(a.otro, b.otro) || a.i - b.i)
    .map((f) => f.x);
}

type Fila = {
  creado_en: string;
  moneda_original: string | null;
  partidas: { cuenta_id: string; importe: string }[];
  movimiento_categorias: { categoria_id: string }[];
  movimiento_etiquetas: { etiqueta_id: string }[];
};

export function deFila(f: Fila): Uso {
  const con = (signo: boolean) =>
    f.partidas.find((p) => p.importe.startsWith('-') === signo)?.cuenta_id ?? null;
  return {
    cuando: new Date(f.creado_en).toISOString(),
    sale: con(true),
    entra: con(false),
    categorias: f.movimiento_categorias.map((c) => c.categoria_id),
    etiquetas: f.movimiento_etiquetas.map((e) => e.etiqueta_id),
    moneda: f.moneda_original,
  };
}

/** Lo anotado sin internet también cuenta: es lo último que hizo. */
export function dePendiente(p: Pendiente): Uso {
  const c = p.cuerpo;
  const texto = (x: unknown) => (typeof x === 'string' && x ? x : null);
  const lista = (x: unknown) => (Array.isArray(x) ? (x as unknown[]) : []);
  const ingreso = c.tipo === 'ingreso';
  return {
    cuando: p.creado,
    sale: ingreso ? null : texto(c.cuenta_id),
    entra: ingreso ? texto(c.cuenta_id) : texto(c.cuenta_destino_id),
    categorias: [
      texto(c.categoria_id),
      ...lista(c.divisiones).map((x) => texto((x as { categoria_id?: unknown }).categoria_id)),
    ].filter((x) => x !== null),
    etiquetas: lista(c.etiquetas).flatMap((x) => texto(x) ?? []),
    moneda: texto(c.moneda_original),
  };
}

/** Los últimos que anotó a mano: lo programado y lo que trajo del banco no lo eligió ahí. */
function useUltimos() {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['movimientos', espacio.id, 'ultimos'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Uso[]> => {
      const { data, error } = await supabase
        .from('movimientos')
        .select(
          'creado_en, moneda_original, partidas(cuenta_id, importe::text), movimiento_categorias(categoria_id), movimiento_etiquetas(etiqueta_id)',
        )
        .eq('espacio_id', espacio.id)
        .is('borrado_en', null)
        .is('recurrente_id', null)
        .is('importacion_id', null)
        .in('tipo', ['gasto', 'ingreso', 'transferencia', 'pago_deuda'])
        .order('creado_en', { ascending: false })
        .limit(CUANTOS);
      if (error) throw error;
      return (data as unknown as Fila[]).map(deFila);
    },
  });
}

/** `ordenar` pone primero lo último usado. Mientras carga, cada lista va en su orden de siempre. */
export function useRecientes() {
  const q = useUltimos();
  const pendientes = usePendientes();
  const { espacio } = useEspacio();
  const ultimos = useMemo(
    () =>
      hacerUltimos([
        ...(q.data ?? []),
        ...pendientes.filter((p) => p.espacio_id === espacio.id).map(dePendiente),
      ]),
    [q.data, pendientes, espacio.id],
  );
  const ordenar = useCallback(
    <T extends { id: string; sistema?: string | null }>(lista: readonly T[], papel?: Papel) =>
      // «Sin categoría» la pone la app cuando no se elige ninguna: no es algo que la persona use.
      primeroLoUltimo(lista, ultimos, (x) => (x.sistema === 'sin_categoria' ? '' : x.id), papel),
    [ultimos],
  );
  return { ultimos, ordenar, cargando: q.isLoading };
}
