// La meta partida en cuatro, debajo de su barra: qué partes ya se lograron y cuándo tocaría cada
// una de las que faltan. Cada dato termina donde está su marca.
import { fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { View } from 'react-native';

import { Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import type { Hito } from './camino';

export function Hitos({
  hitos,
  moneda,
  hoy,
}: {
  hitos: readonly Hito[];
  moneda: string;
  hoy: Fecha;
}) {
  const t = useTema();
  const sigue = hitos.findIndex((h) => !h.logrado);
  const mes = (f: Fecha) => `${fechas.nombreMesCorto(f)} ${fechas.partes(f).anio}`;
  return (
    <View style={{ flexDirection: 'row' }}>
      {hitos.map((h, k) => {
        const cuando = h.logrado
          ? h.fecha
            ? fechas.corta(h.fecha, hoy)
            : 'Lograda'
          : h.fecha
            ? mes(h.fecha)
            : 'Sin fecha';
        return (
          <View
            key={h.pct}
            accessible
            accessibilityLabel={`${h.pct} %, ${textoMonto(h.monto, moneda, { decimales: false })}: ${h.logrado ? `lograda${h.fecha ? ` el ${cuando}` : ''}` : h.fecha ? `para ${cuando}` : 'sin fecha'}`}
            style={{ flex: 1, minWidth: 0, alignItems: 'flex-end', gap: 1, paddingLeft: 4 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {h.logrado ? (
                <Icono nombre="check" tamano={13} color={t.c.exito} peso="bold" />
              ) : null}
              <Texto
                rol="etiqueta"
                lineas={1}
                tono={h.logrado ? 'exito' : k === sigue ? 'normal' : 'suave'}
              >
                {textoMonto(h.monto, moneda, { decimales: false }).replace(/^\D+/, '')}
              </Texto>
            </View>
            <Texto rol="nota" tono="tenue" lineas={1} alinear="right">
              {cuando}
            </Texto>
          </View>
        );
      })}
    </View>
  );
}
