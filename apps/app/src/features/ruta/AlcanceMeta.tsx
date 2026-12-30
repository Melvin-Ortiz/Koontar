// "¿Te alcanza?" para una meta con fecha: lo que hay que apartar al mes frente a lo que queda libre.
import { fechaConAporte, type Fecha, type TextoMonto } from '@koontar/core';

import { useEspacio } from '@/lib/espacio';

import { Alcance, medir } from './Alcance';
import { useRuta } from './datos';

export function AlcanceMeta({
  meta,
  aporte,
  falta,
  alCambiarFecha,
}: {
  /** La meta que se mira, para no restarla dos veces. Sin ella, es una nueva. */
  meta?: string;
  aporte: TextoMonto;
  falta: TextoMonto;
  alCambiarFecha: (f: Fecha) => void;
}) {
  const { hoy } = useEspacio();
  const ruta = useRuta({ meta });
  const a = medir(ruta, aporte);
  const fecha = a?.estado === 'no' ? fechaConAporte(falta, a.maximo, hoy) : null;
  return (
    <Alcance
      ruta={ruta}
      a={a}
      que="meta"
      posible={fecha ? { fecha, usar: () => alCambiarFecha(fecha) } : null}
    />
  );
}
