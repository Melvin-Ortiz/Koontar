// Tus monedas: cuánto tienes en cada una, todo junto en la que elijas y un convertidor.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import { Convertidor } from '@/features/monedas/Convertidor';
import { Equivalencias } from '@/features/monedas/Equivalencias';
import { ElegirMoneda } from '@/features/monedas/ElegirMoneda';
import { porMoneda, totalEn } from '@/features/monedas/logica';
import { useCuentas, useMonedas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Boton, Divisor, Esqueleto, Fila, Seccion, Sello, Tarjeta, Texto } from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function TusMonedas() {
  const t = useTema();
  const v = useVentana();
  const { moneda } = useEspacio();
  const cuentas = useCuentas();
  const catalogo = useMonedas();
  const { tasaDe } = useCambio();
  const [ver, setVer] = useState(moneda);
  const [eligiendo, setEligiendo] = useState(false);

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
          alPresionar={() => setEligiendo(true)}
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
  // Sin otra moneda propia, el dólar: es la que casi siempre se quiere saber.
  const vistazo = (
    <Equivalencias
      key="vistazo"
      monedas={[...lista.map((m) => m.moneda), ver, moneda === 'USD' ? 'EUR' : 'USD']}
    />
  );
  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'} alRefrescar={() => void cuentas.refetch()}>
      {cabecera}
      {v.grande ? (
        <Parejas
          izquierda={[junto, tienes]}
          derecha={[<Convertidor key="convertidor" />, vistazo]}
        />
      ) : (
        <>
          {junto}
          {tienes}
          <Convertidor />
          {vistazo}
        </>
      )}

      <ElegirMoneda
        visible={eligiendo}
        alCerrar={() => setEligiendo(false)}
        elegida={ver}
        alElegir={(m) => {
          setVer(m);
          setEligiendo(false);
        }}
      />
    </Pantalla>
  );
}
