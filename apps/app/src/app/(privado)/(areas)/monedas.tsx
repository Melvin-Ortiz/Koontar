// Tus monedas: cuánto tienes en cada una, todo junto en la que elijas y un convertidor.
import { convertir, leerEntrada } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import { ElegirMoneda } from '@/features/monedas/ElegirMoneda';
import { porMoneda, tasaLegible, totalEn } from '@/features/monedas/logica';
import { useCuentas, useMonedas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Boton,
  BotonIcono,
  Campo,
  Divisor,
  Esqueleto,
  Fila,
  Seccion,
  Sello,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Eligiendo = 'total' | 'de' | 'a' | null;

export default function TusMonedas() {
  const t = useTema();
  const v = useVentana();
  const { moneda } = useEspacio();
  const cuentas = useCuentas();
  const catalogo = useMonedas();
  const { tasaDe, origenDe } = useCambio();
  const [ver, setVer] = useState(moneda);
  const [eligiendo, setEligiendo] = useState<Eligiendo>(null);
  const [de, setDe] = useState(moneda === 'USD' ? 'DOP' : 'USD');
  const [a, setA] = useState(moneda);
  const [monto, setMonto] = useState('100');

  const lista = useMemo(() => porMoneda(cuentas.data ?? [], moneda), [cuentas.data, moneda]);
  const total = totalEn(lista, ver, tasaDe);
  const nombre = (m: string) => catalogo.data?.find((x) => x.codigo === m)?.nombre ?? m;

  const cabecera = <Cabecera titulo="Tus monedas" volver />;
  if (cuentas.isPending)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <Esqueleto alto={150} radio={t.radio.xl} />
        <Esqueleto alto={180} radio={t.radio.lg} />
      </Pantalla>
    );
  if (cuentas.isError)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoError error={cuentas.error} alReintentar={() => void cuentas.refetch()} />
      </Pantalla>
    );

  const escrito = leerEntrada(monto);
  const x = tasaDe(de);
  const y = tasaDe(a);
  const resultado = escrito && x && y ? convertir(escrito, x, y) : null;
  const tasa = tasaLegible(de, a, tasaDe);
  // Entre dos monedas que no son la tuya se cruzan dos tasas: se dice la de cada una.
  const origenes = [...new Set([origenDe(de), origenDe(a)].filter((o) => o !== null))];
  const elegir = (m: string) => {
    if (eligiendo === 'total') setVer(m);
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

  const junto = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="apoyo" tono="sobreTintaSuave">
        Todo junto
      </Texto>
      <Monto
        valor={total.total}
        moneda={ver}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: t.c.sobreTinta }}
      />
      <View style={{ flexDirection: 'row' }}>
        <Boton
          variante="tinta"
          tamano="sm"
          icono="coins"
          etiqueta={`Ver en ${ver}`}
          etiquetaAccesible={`Total en ${nombre(ver)}. Cambiar de moneda`}
          alPresionar={() => setEligiendo('total')}
        />
      </View>
      {total.sinTasa.length > 0 ? (
        <Texto rol="nota" tono="sobreTinta">
          {`Falta la tasa de ${total.sinTasa.join(', ')}`}
        </Texto>
      ) : null}
    </Tarjeta>
  );
  const tienes = (
    <Seccion
      titulo="Lo que tienes"
      accion={{ etiqueta: 'Tasas', alPresionar: () => router.push('/ajustes/monedas') }}
    >
      {lista.length === 0 ? (
        <Fila
          icono="wallet"
          titulo="Agrega tu primera cuenta"
          alPresionar={() => router.push('/cuenta/nueva')}
        />
      ) : (
        lista.map((m, i) => {
          const enVer = m.moneda === ver ? null : totalEn([m], ver, tasaDe);
          return (
            <View key={m.moneda}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                unaLinea
                inicio={<Sello texto={simbolo(m.moneda)} />}
                titulo={nombre(m.moneda)}
                subtitulo={m.cuentas === 1 ? '1 cuenta' : `${m.cuentas} cuentas`}
                valor={<Monto valor={m.total} moneda={m.moneda} />}
                valorSub={
                  enVer
                    ? enVer.sinTasa.length
                      ? 'sin tasa'
                      : textoMonto(enVer.total, ver, { decimales: false })
                    : undefined
                }
              />
            </View>
          );
        })
      )}
    </Seccion>
  );
  const convertidor = (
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
    </Seccion>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'} alRefrescar={() => void cuentas.refetch()}>
      {cabecera}
      {v.grande ? (
        <Parejas izquierda={[junto, tienes]} derecha={[convertidor]} />
      ) : (
        <>
          {junto}
          {tienes}
          {convertidor}
        </>
      )}

      <ElegirMoneda
        visible={eligiendo !== null}
        alCerrar={() => setEligiendo(null)}
        elegida={eligiendo === 'de' ? de : eligiendo === 'a' ? a : ver}
        alElegir={elegir}
      />
    </Pantalla>
  );
}
