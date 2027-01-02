// Qué cambió de un mes al anterior: las categorías que más subieron y las que más bajaron.
import { aCentavos, deCentavos, type TextoMonto } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useCategorias, useResumen } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Divisor, Esqueleto, Fila, Seccion, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

import { cambiosEntre } from './cambios';
import { finPeriodo, inicioPeriodo, moverPeriodo, nombrePeriodo } from './logica';

export function CambiosDelMes({ periodo }: { periodo: string }) {
  const t = useTema();
  const { moneda } = useEspacio();
  const antes = moverPeriodo(periodo, -1);
  const a = useResumen(inicioPeriodo(periodo), finPeriodo(periodo));
  const b = useResumen(inicioPeriodo(antes), finPeriodo(antes));
  const cats = useCategorias();
  if (a.isPending || b.isPending) return <Esqueleto alto={220} radio={t.radio.lg} />;
  if (!a.data || !b.data || b.data.movimientos === 0) return null;
  const cambios = cambiosEntre(a.data.categorias, b.data.categorias, 5);
  const por = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const d = (m: TextoMonto) => textoMonto(m, moneda, { decimales: false });
  const total = aCentavos(a.data.gastos) - aCentavos(b.data.gastos);
  const nombre = nombrePeriodo(antes).toLowerCase();
  return (
    <Seccion
      titulo="Qué cambió"
      pie={
        total === 0n
          ? `Gastaste lo mismo que en ${nombre}.`
          : `En total, ${d(deCentavos(total < 0n ? -total : total))} ${total < 0n ? 'menos' : 'más'} que en ${nombre}.`
      }
    >
      {cambios.map((c, k) => (
        <View key={c.id}>
          {k ? <Divisor sangria={70} /> : null}
          <Fila
            icono={por.get(c.id)?.icono ?? 'tag'}
            titulo={por.get(c.id)?.nombre ?? 'Categoría'}
            subtitulo={`De ${d(c.antes)} a ${d(c.ahora)}`}
            valor={
              <Texto rol="cifra" tono={c.sube ? 'aviso' : 'exito'}>
                {`${c.sube ? '+' : '-'}${d(c.cambio)}`}
              </Texto>
            }
            alPresionar={() =>
              router.push({
                pathname: '/movimientos',
                params: {
                  categoria: c.id,
                  desde: inicioPeriodo(periodo),
                  hasta: finPeriodo(periodo),
                },
              })
            }
          />
        </View>
      ))}
    </Seccion>
  );
}
