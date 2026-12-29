// Lo que entró contra lo que salió: la barra entera es lo que entró y se llena con lo gastado, así
// se ve sin leer cuánto quedó. La usan Inicio, Análisis y el cierre de mes.
import { aCentavos, comparar, deCentavos, type TextoMonto } from '@koontar/core';
import { View } from 'react-native';

import { BRILLO_BARRA, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { useEntrada } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';

export function Balance({
  entro,
  salio,
  moneda,
  nota,
  tonoNota,
}: {
  entro: TextoMonto;
  salio: TextoMonto;
  moneda: string;
  nota?: string;
  tonoNota?: 'suave' | 'aviso' | 'entrada';
}) {
  const t = useTema();
  const x = useEntrada(800, `${entro}|${salio}`);
  const e = aCentavos(entro);
  const s = aCentavos(salio);
  const quedo = deCentavos(e - s);
  // Sin ingresos anotados no hay con qué comparar: se dice lo gastado, sin regañar.
  const sinIngreso = e === 0n;
  const falta = !sinIngreso && comparar(quedo, '0') < 0;
  // Gastar más de lo que entró llena la barra: el exceso se dice en letras.
  const parte = e > 0n ? Math.min(1, Number((s * 1000n) / e) / 1000) : s > 0n ? 1 : 0;
  const punto = (color: string) => (
    <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: color }} />
  );
  const rojo = t.c.series[0]!;
  return (
    <View style={{ gap: t.esp.md }}>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {falta ? null : punto(sinIngreso ? rojo : t.c.entrada)}
          <Texto rol="etiqueta" tono="suave">
            {sinIngreso ? 'Gastaste' : falta ? 'Gastaste de más' : 'Te quedó'}
          </Texto>
        </View>
        <Monto
          valor={sinIngreso ? salio : falta ? quedo.replace('-', '') : quedo}
          moneda={moneda}
          rol="cifraGrande"
          decimales={false}
          tipo={falta ? 'peligro' : 'neutro'}
        />
      </View>
      <View
        accessibilityElementsHidden
        style={{ flexDirection: 'row', height: 14, gap: parte > 0 && parte < 1 ? 3 : 0 }}
      >
        <View
          style={{
            width: `${parte * 100 * x}%`,
            backgroundColor: falta ? t.c.peligro : rojo,
            borderRadius: 7,
            backgroundImage: BRILLO_BARRA,
          }}
        />
        <View
          style={{
            flex: 1,
            backgroundColor: e > 0n ? t.c.entrada : t.c.superficieAlt,
            borderRadius: 7,
            backgroundImage: e > 0n ? BRILLO_BARRA : undefined,
          }}
        />
      </View>
      {sinIngreso ? (
        <Texto rol="nota" tono="suave">
          Anota lo que entra y verás cuánto te queda.
        </Texto>
      ) : (
        <View style={{ flexDirection: 'row', gap: t.esp.lg }}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {punto(falta ? t.c.peligro : rojo)}
              <Texto rol="nota" tono="suave">
                Gastaste
              </Texto>
            </View>
            <Monto valor={salio} moneda={moneda} rol="cifra" decimales={false} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto rol="nota" tono="suave">
              De lo que entró
            </Texto>
            <Monto valor={entro} moneda={moneda} rol="cifra" decimales={false} />
          </View>
        </View>
      )}
      {nota ? (
        <Texto rol="nota" tono={tonoNota ?? 'suave'}>
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}
