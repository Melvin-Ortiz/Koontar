// Cómo se movió una cuenta en los últimos treinta días: lo que entró, lo que salió y su curva.
import { fechas, sumar } from '@koontar/core';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import type { CuentaConSaldo, MovimientoFila, PaginaMovimientos } from '@/lib/tipos';
import { Kpi, Seccion, Tarjeta } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { GraficoLinea } from '@/ui/graficos';
import { useTema } from '@/ui/tema';

import { abs, monto, saldoPorDia } from './logica';

const DIAS = 30;

function useMovimientosRecientes(cuenta: string, desde: string) {
  const { espacio } = useEspacio();
  return useQuery({
    queryKey: ['movimientos', espacio.id, 'recientes', cuenta, desde],
    queryFn: async (): Promise<MovimientoFila[] | null> => {
      const salida: MovimientoFila[] = [];
      let cursor: { fecha: string; creado_en: string; id: string } | undefined;
      for (let i = 0; i < 5; i++) {
        const r = await rpc<PaginaMovimientos>('buscar_movimientos', {
          p_espacio: espacio.id,
          p: { cuenta_id: cuenta, desde, limite: 200, cursor },
        });
        salida.push(...r.filas);
        const ultima = r.filas.at(-1);
        if (!r.hay_mas || !ultima) return salida;
        cursor = { fecha: ultima.fecha, creado_en: ultima.creado_en, id: ultima.id };
      }
      // Más de mil en un mes: la curva saldría a medias, así que no se dibuja.
      return null;
    },
  });
}

export function SaldoReciente({ c }: { c: CuentaConSaldo }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const q = useMovimientosRecientes(c.id, fechas.sumarDias(hoy, 1 - DIAS));
  if (!q.data) return null;
  const movs = q.data.map((m) => ({
    tipo: m.tipo,
    fecha: m.fecha,
    estado: m.estado,
    importe: monto(m.partidas.find((p) => p.cuenta_id === c.id)?.importe),
  }));
  // El saldo con que se abrió la cuenta no es dinero que entró: la curva empieza ese día.
  const apertura = movs.find((m) => m.tipo === 'apertura')?.fecha;
  const cuentan = movs.filter(
    (m) => m.estado === 'confirmado' && m.fecha <= hoy && m.tipo !== 'apertura',
  );
  // Con un solo movimiento no hay recorrido que contar.
  if (cuentan.length < 2) return null;
  const deuda = c.tipo === 'tarjeta' || c.tipo === 'prestamo' || c.tipo === 'otra_deuda';
  const serie = saldoPorDia(monto(c.saldo), movs, hoy, DIAS).filter(
    (x) => !apertura || x.fecha >= apertura,
  );
  if (serie.length < 2) return null;
  const puntos = serie.map((x) => (deuda ? abs(x.saldo) : x.saldo));
  const total = (signo: 1 | -1) =>
    abs(
      sumar(cuentan.filter((m) => m.importe.startsWith('-') === signo < 0).map((m) => m.importe)),
    );
  const nombre = deuda ? 'Debías' : 'Saldo';
  return (
    <Seccion titulo="Últimos 30 días" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        <View style={{ flexDirection: 'row', gap: t.esp.lg }}>
          <View style={{ flex: 1 }}>
            <Kpi
              etiqueta={deuda ? 'Pagaste' : 'Entró'}
              valor={<Monto valor={total(1)} moneda={c.moneda} decimales={false} />}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Kpi
              etiqueta={deuda ? 'Cargaste' : 'Salió'}
              valor={<Monto valor={total(-1)} moneda={c.moneda} decimales={false} />}
            />
          </View>
        </View>
        <GraficoLinea
          puntos={puntos}
          etiquetas={serie.map((x) => fechas.corta(x.fecha, hoy))}
          largas={serie.map((x) => fechas.relativa(x.fecha, hoy))}
          resumen={`${nombre} de ${c.nombre}: de ${textoMonto(puntos[0]!, c.moneda)} a ${textoMonto(puntos.at(-1)!, c.moneda)} en 30 días.`}
          nombre={nombre}
          alto={170}
          subirEsMalo={deuda}
          formato={(m) => textoMonto(m, c.moneda, { decimales: false })}
        />
      </Tarjeta>
    </Seccion>
  );
}
