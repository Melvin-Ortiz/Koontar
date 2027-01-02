// Lo que acompaña al cuadro mientras no hay nada escrito: lo que más se anota, para repetirlo con
// un toque. Cómo se usa está en Guia.tsx.
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { FichasElegir } from '@/ui/formulario';
import type { NombreIcono } from '@/ui/iconos';
import { useVentana } from '@/ui/ventana';

import type { ContextoAnotar } from './borrador';
import { fraseDe, loQueMasAnotas } from './frecuentes';
import { comoDictar } from './voz';

/** null si todavía no hay nada que se repita. */
export function useFrecuentes(ctx: ContextoAnotar | null) {
  const { grande } = useVentana();
  return useMemo(
    () => (ctx ? loQueMasAnotas(ctx.historia, ctx.hoy, grande ? 6 : 4) : []),
    [ctx, grande],
  );
}

export function LoQueMasAnotas({
  ctx,
  alSumar,
}: {
  ctx: ContextoAnotar;
  alSumar: (frase: string) => void;
}) {
  const v = useVentana();
  const { moneda } = useEspacio();
  const lista = useFrecuentes(ctx);
  return (
    <FichasElegir
      etiqueta="Lo que más anotas"
      columnas={v.amplia ? 2 : 1}
      accion
      opciones={lista.map((f) => ({
        valor: f.nombre,
        titulo: f.nombre,
        detalle: textoMonto(f.monto, moneda, { decimales: false }),
        icono: (ctx.categorias.find((c) => c.id === f.categoriaId)?.icono ??
          'receipt') as NombreIcono,
      }))}
      elegidas={[]}
      alElegir={(n) => alSumar(fraseDe(lista.find((f) => f.nombre === n)!))}
    />
  );
}

const PARA_EMPEZAR: { frase: string; titulo: string; detalle: string; icono: NombreIcono }[] = [
  { frase: '500 de comida', titulo: 'Un gasto', detalle: '“500 de comida”', icono: 'basket' },
  { frase: '200 de pasaje', titulo: 'El pasaje', detalle: '“200 de pasaje”', icono: 'bus' },
  {
    frase: 'me pagaron 25,000',
    titulo: 'Lo que cobras',
    detalle: '“me pagaron 25,000”',
    icono: 'briefcase',
  },
  {
    frase: 'le presté 1,500 a Rosa',
    titulo: 'Un préstamo',
    detalle: '“le presté 1,500 a Rosa”',
    icono: 'hand-coins',
  },
];

/** Quien todavía no ha anotado nada toca uno, ve cómo se entiende y lo cambia por el suyo. */
export function ParaEmpezar({ alUsar }: { alUsar: (frase: string) => void }) {
  return (
    <FichasElegir
      etiqueta="Para empezar"
      columnas={2}
      accion
      opciones={PARA_EMPEZAR.map((x) => ({ ...x, valor: x.frase }))}
      elegidas={[]}
      alElegir={alUsar}
    />
  );
}

export function NotaPrivacidad() {
  return (
    <Texto rol="nota" tono="tenue">
      {Platform.OS === 'web' && comoDictar() === 'navegador'
        ? 'Nada se guarda sin tu confirmación, y las fotos no se guardan. La voz la convierte tu navegador.'
        : 'Nada se guarda sin tu confirmación, y las fotos no se guardan.'}
    </Texto>
  );
}
