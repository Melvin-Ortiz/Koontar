// Montos redondos ya convertidos, en los dos sentidos: lo que se quiere saber de un vistazo en una
// tienda. Se cambia de moneda arriba.
import { convertir } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Divisor, Seccion, Segmentado, Texto } from '@/ui/componentes';
import { simbolo, textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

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
  // En el teléfono van uno debajo del otro: los montos largos no caben a la par.
  const lado = useVentana().amplia;
  const tope = lado ? cuantos : 4;
  const { moneda: base } = useEspacio();
  const { tasaDe } = useCambio();
  const otras = [...new Set(monedas)].filter((m) => m !== base && tasaDe(m)).slice(0, 4);
  const [elegida, setElegida] = useState<string | null>(null);
  const m = otras.find((x) => x === elegida) ?? otras[0];
  if (!m) return null;
  const tasa = tasaDe(m)!;
  // De una moneda que vale poco, como el peso colombiano, lo útil son los miles.
  const porUno = Number(tasa) < 0.5 ? convertir('10', '1', tasa) : '1';
  const lados = [
    {
      de: m,
      a: base,
      montos: redondosPara(porUno).slice(-tope),
      conv: (x: string) => convertir(x, tasa, '1'),
    },
    {
      de: base,
      a: m,
      montos: redondosPara(tasa).slice(0, tope),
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
      <View
        style={{
          flexDirection: lado ? 'row' : 'column',
          padding: t.esp.lg,
          gap: lado ? t.esp.xl : t.esp.lg,
          flexGrow: 1,
        }}
      >
        {lado ? (
          <View
            style={{
              position: 'absolute',
              left: '50%',
              top: t.esp.lg,
              bottom: t.esp.lg,
              width: 1,
              backgroundColor: t.c.divisor,
            }}
          />
        ) : null}
        {lados.map((l) => (
          <View
            key={l.de}
            style={{
              flex: lado ? 1 : undefined,
              minWidth: 0,
              justifyContent: 'space-between',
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
