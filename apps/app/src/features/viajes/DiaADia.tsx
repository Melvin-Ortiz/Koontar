// El viaje día por día: cuánto se fue cada uno y cuál fue el más caro.
import { convertir, fechas } from '@koontar/core';

import { useCambio } from '@/features/ajustes/tasa';
import { useEspacio } from '@/lib/espacio';
import type { MovimientoFila, Viaje } from '@/lib/tipos';
import { Seccion, Tarjeta } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { GraficoBarras } from '@/ui/graficos';
import { useTema } from '@/ui/tema';

import { gastoPorDiaDeViaje } from './dias';

export function DiaADia({ viaje, gastos }: { viaje: Viaje; gastos: readonly MovimientoFila[] }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const { tasaDe } = useCambio();
  const tasa = tasaDe(viaje.moneda);
  const dias = gastoPorDiaDeViaje(
    gastos.filter((g) => g.estado === 'confirmado' && !g.borrado_en),
    viaje,
    hoy,
    (base) => (tasa ? convertir(base, '1', tasa) : null),
  );
  if (dias.length < 2 || dias.every((d) => Number(d.monto) === 0)) return null;
  return (
    <Seccion titulo="Día por día" sinCaja>
      <Tarjeta>
        <GraficoBarras
          etiquetas={dias.map((d) => String(fechas.partes(d.fecha).dia))}
          largas={dias.map((d) => fechas.larga(d.fecha))}
          series={[{ nombre: 'Gastaste', color: t.c.primario }]}
          valores={[dias.map((d) => d.monto)]}
          formato={(m) => textoMonto(m, viaje.moneda, { decimales: false })}
          cada="día"
          alto={170}
          resumen={`Lo gastado cada día en ${viaje.nombre}.`}
        />
      </Tarjeta>
    </Seccion>
  );
}
