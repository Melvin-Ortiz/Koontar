// Los cobros que se repiten y son de verdad un pago fijo: la luz sí, el restaurante de siempre no.
import { useMemo } from 'react';

import { useCobros } from '@/features/cobros/datos';
import { useCategorias } from '@/lib/datos';

export function useVistos() {
  const { cobros, cargando } = useCobros();
  const categorias = useCategorias();
  const vistos = useMemo(() => {
    const fijas = new Set(
      (categorias.data ?? [])
        .filter((c) => c.grupo === 'fijo' && c.sistema !== 'intereses')
        .map((c) => c.id),
    );
    return cobros.filter(
      (c) =>
        !c.parado &&
        !c.programado &&
        (c.esSuscripcion || (!!c.categoriaId && fijas.has(c.categoriaId))),
    );
  }, [cobros, categorias.data]);
  return { vistos, cargando: cargando || categorias.isPending };
}
