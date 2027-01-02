// El convertidor: un monto entre dos monedas, con la tasa de la persona o la del día.
import { convertir, leerEntrada } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { useMonedas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Boton, BotonIcono, Campo, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Monto, simbolo } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

import { useCambio } from '../ajustes/tasa';
import { ElegirMoneda } from './ElegirMoneda';
import { tasaLegible } from './logica';

export function Convertidor({
  primera,
}: {
  /** La moneda con la que abre: la del viaje que viene. */
  primera?: string;
} = {}) {
  const t = useTema();
  const { moneda } = useEspacio();
  const catalogo = useMonedas();
  const { tasaDe, origenDe } = useCambio();
  const [eligiendo, setEligiendo] = useState<'de' | 'a' | null>(null);
  const [de, setDe] = useState(
    primera && primera !== moneda ? primera : moneda === 'USD' ? 'DOP' : 'USD',
  );
  const [a, setA] = useState(moneda);
  const [monto, setMonto] = useState('100');
  const nombre = (m: string) => catalogo.data?.find((x) => x.codigo === m)?.nombre ?? m;

  const escrito = leerEntrada(monto);
  const x = tasaDe(de);
  const y = tasaDe(a);
  const resultado = escrito && x && y ? convertir(escrito, x, y) : null;
  const tasa = tasaLegible(de, a, tasaDe);
  // Entre dos monedas que no son la tuya se cruzan dos tasas: se dice la de cada una.
  const origenes = [...new Set([origenDe(de), origenDe(a)].filter((o) => o !== null))];
  const elegir = (m: string) => {
    if (eligiendo === 'de') {
      if (m === a) setA(de);
      setDe(m);
    }
    if (eligiendo === 'a') {
      if (m === de) setDe(a);
      setA(m);
    }
    setEligiendo(null);
  };

  return (
    <Seccion titulo="Convertidor" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        <Campo
          etiqueta="Monto"
          tipo="dinero"
          value={monto}
          onChangeText={(z) => setMonto(z)}
          placeholder="0.00"
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <View style={{ flex: 1 }}>
            <Boton
              ancho
              variante="secundario"
              etiqueta={`${simbolo(de)} ${de}`}
              etiquetaAccesible={`De ${nombre(de)}. Cambiar`}
              alPresionar={() => setEligiendo('de')}
            />
          </View>
          <BotonIcono
            icono="transfer"
            etiqueta="Invertir"
            alPresionar={() => {
              setDe(a);
              setA(de);
            }}
          />
          <View style={{ flex: 1 }}>
            <Boton
              ancho
              variante="secundario"
              etiqueta={`${simbolo(a)} ${a}`}
              etiquetaAccesible={`A ${nombre(a)}. Cambiar`}
              alPresionar={() => setEligiendo('a')}
            />
          </View>
        </View>
        <View style={{ gap: 2 }}>
          {resultado ? (
            <Monto valor={resultado} moneda={a} rol="cifraGrande" ajustar ocultable={false} />
          ) : (
            <Texto rol="cifraGrande" tono="tenue">
              {escrito ? 'Sin tasa' : `${simbolo(a)} 0.00`}
            </Texto>
          )}
          {tasa ? (
            <Texto rol="apoyo" tono="tenue">
              {`1 ${tasa.de} = ${simbolo(tasa.a)} ${tasa.monto}`}
            </Texto>
          ) : null}
          {tasa && origenes.length > 0 ? (
            <Texto rol="nota" tono="tenue">
              {`${origenes.join('. ')}.`}
            </Texto>
          ) : null}
        </View>
      </Tarjeta>
      <ElegirMoneda
        visible={eligiendo !== null}
        alCerrar={() => setEligiendo(null)}
        elegida={eligiendo === 'de' ? de : a}
        alElegir={elegir}
      />
    </Seccion>
  );
}
