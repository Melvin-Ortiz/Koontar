// Cuánto vale tu hora y cuánto te deben por las que trabajas de más.
import { useState } from 'react';
import { View } from 'react-native';

import { BotonIcono, Divisor, Kpi, Reparto, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

import { pagoHoras, valorHora, type Horas } from './horas';

const CUALES: { clave: keyof Horas; titulo: string; nota: string }[] = [
  { clave: 'extra', titulo: 'Horas extra', nota: 'Después de 44 en la semana: 35 % más' },
  { clave: 'doble', titulo: 'En tu día libre o feriado', nota: 'Se pagan al doble' },
  { clave: 'noche', titulo: 'De noche', nota: 'De 9 PM a 7 AM: 15 % más' },
];

export function HorasExtra({ bruto }: { bruto: string | null }) {
  const t = useTema();
  const [horas, setHoras] = useState<Horas>({ extra: 10, doble: 0, noche: 0 });
  const base = bruto ?? '0.00';
  return (
    <Seccion
      titulo="Horas extra"
      sinCaja
      pie="Pasadas 68 horas en la semana, cada una va al doble."
    >
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'space-between' }}>
        <Reparto>
          <Kpi etiqueta="Tu hora vale" valor={<Monto valor={valorHora(base)} moneda="DOP" />} />
          <Kpi
            etiqueta="Te tocan de más"
            valor={<Monto valor={pagoHoras(base, horas)} moneda="DOP" tipo="entrada" />}
            nota="Antes de descuentos"
          />
        </Reparto>
        {CUALES.map((c) => {
          const n = horas[c.clave];
          const poner = (x: number) =>
            setHoras((h) => ({ ...h, [c.clave]: Math.max(0, Math.min(200, x)) }));
          return (
            <View key={c.clave} style={{ gap: t.esp.md }}>
              <Divisor />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texto>{c.titulo}</Texto>
                  <Texto rol="nota" tono="suave">
                    {c.nota}
                  </Texto>
                </View>
                <BotonIcono
                  icono="minus"
                  etiqueta={`Quitar una hora: ${c.titulo}`}
                  alPresionar={() => poner(n - 1)}
                />
                <View style={{ minWidth: 44 }} accessibilityLiveRegion="polite">
                  <Texto rol="cifra" alinear="center">{`${n} h`}</Texto>
                </View>
                <BotonIcono
                  icono="plus"
                  etiqueta={`Sumar una hora: ${c.titulo}`}
                  alPresionar={() => poner(n + 1)}
                />
              </View>
            </View>
          );
        })}
      </Tarjeta>
    </Seccion>
  );
}
