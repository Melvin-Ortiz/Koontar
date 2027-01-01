// Lo que toca en los próximos días, para que un aviso nunca sea la primera noticia.
import { fechas } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useEventos } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { Evento } from '@/lib/tipos';
import { Divisor, Esqueleto, Fila, Seccion, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

const ICONO: Record<Evento['tipo'], NombreIcono> = {
  cobro: 'briefcase',
  recurrente: 'repeat',
  corte_tarjeta: 'calendar',
  pago_tarjeta: 'credit-card',
  cuota_prestamo: 'percent',
  cuota_san: 'users-three',
  turno_san: 'hand-coins',
  meta: 'target',
  vence_certificado: 'vault',
  programado: 'clock',
  por_confirmar: 'check-circle',
};

const DIAS = 21;

export function LoQueViene({ cuantos = 5 }: { cuantos?: number }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const q = useEventos(hoy, fechas.sumarDias(hoy, DIAS));
  if (q.isPending) return <Esqueleto alto={260} radio={t.radio.lg} />;
  if (q.isError) return null;
  const lista = [...q.data].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).slice(0, cuantos);
  return (
    <Seccion titulo="Lo que viene" pie={`De hoy a ${DIAS} días.`}>
      {lista.length === 0 ? (
        <View style={{ padding: t.esp.lg }}>
          <Texto rol="apoyo" tono="suave">
            Nada que pagar ni cobrar en estos días.
          </Texto>
        </View>
      ) : (
        lista.map((e, k) => (
          <View key={`${e.tipo}-${e.fecha}-${e.titulo}`}>
            {k > 0 ? <Divisor sangria={70} /> : null}
            <Fila
              icono={ICONO[e.tipo]}
              titulo={e.titulo}
              subtitulo={fechas.relativa(e.fecha, hoy)}
              valor={
                e.monto ? <Monto valor={e.monto} moneda={e.moneda} decimales={false} /> : undefined
              }
              alPresionar={
                e.tipo === 'por_confirmar'
                  ? () =>
                      router.push({
                        pathname: '/movimientos',
                        params: { por_confirmar: '1' },
                      } as never)
                  : undefined
              }
            />
          </View>
        ))
      )}
    </Seccion>
  );
}
