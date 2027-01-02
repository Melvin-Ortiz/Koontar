// Montos redondos ya convertidos, en los dos sentidos: lo que se quiere saber de un vistazo en una
// tienda. Se cambia de moneda arriba.
import { convertir } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Divisor, Seccion, Segmentado, Texto } from '@/ui/componentes';
import { simbolo, textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

import { useCambio } from '../ajustes/tasa';
import { redondosPara } from './logica';

export function Equivalencias({
  monedas,
  cuantos = 6,
}: {
  monedas: readonly string[];
  cuantos?: number;
}) {
  const t = useTema();
  const { moneda: base } = useEspacio();
  const { tasaDe } = useCambio();
  const otras = [...new Set(monedas)].filter((m) => m !== base && tasaDe(m)).slice(0, 4);
  const [elegida, setElegida] = useState<string | null>(null);
  const m = otras.find((x) => x === elegida) ?? otras[0];
  if (!m) return null;
  const tasa = tasaDe(m)!;
  const lados = [
    {
      de: m,
      a: base,
      montos: redondosPara('1').slice(-cuantos),
      conv: (x: string) => convertir(x, tasa, '1'),
    },
    {
      de: base,
      a: m,
      montos: redondosPara(tasa).slice(0, cuantos),
      conv: (x: string) => convertir(x, '1', tasa),
    },
  ];
  return (
    <Seccion titulo="De un vistazo">
      {otras.length > 1 ? (
        <View style={{ padding: t.esp.lg, paddingBottom: 0 }}>
          <Segmentado
            etiqueta="Moneda"
            ancho
            valor={m}
            alCambiar={setElegida}
            opciones={otras.map((x) => ({ valor: x, etiqueta: `${simbolo(x)} ${x}` }))}
          />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', padding: t.esp.lg, gap: t.esp.lg, flexGrow: 1 }}>
        {lados.map((l, n) => (
          <View
            key={l.de}
            style={{
              flex: 1,
              minWidth: 0,
              justifyContent: 'space-between',
              ...(n
                ? { borderLeftWidth: 1, borderLeftColor: t.c.divisor, paddingLeft: t.esp.lg }
                : null),
            }}
          >
            {l.montos.map((x, k) => (
              <View key={x}>
                {k ? <Divisor /> : null}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: t.esp.sm,
                    minHeight: 40,
                  }}
                >
                  <Texto rol="apoyo" tono="suave">
                    {textoMonto(x, l.de, { decimales: false })}
                  </Texto>
                  <Texto rol="cifra">
                    {textoMonto(l.conv(x), l.a, { decimales: l.a !== base })}
                  </Texto>
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>
    </Seccion>
  );
}
