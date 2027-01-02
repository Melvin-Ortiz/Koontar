// Viajes: cada uno con lo gastado en la moneda del destino.
import { convertir } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Convertidor } from '@/features/monedas/Convertidor';
import { Equivalencias } from '@/features/monedas/Equivalencias';
import { useCambio } from '@/features/ajustes/tasa';
import { rangoFechas } from '@/features/viajes/logica';
import { TarjetaViaje } from '@/features/viajes/TarjetaViaje';
import { ViajeGrande } from '@/features/viajes/ViajeGrande';
import { useMonedas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { porPaginaDe } from '@/lib/paginas';
import { type Viaje } from '@/lib/tipos';
import { Boton, Divisor, Esqueleto, Fila, Seccion, Sello, Texto } from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const nuevo = () => router.push('/viaje/nuevo' as never);

export default function Viajes() {
  const t = useTema();
  const v = useVentana();
  const { hoy, moneda } = useEspacio();
  const { tasaDe } = useCambio();
  const q = useViajes();
  const cabecera = (
    <Cabecera
      titulo="Viajes"
      volver
      acciones={
        // Sin viajes, el botón ya está en el centro.
        v.amplia && q.data?.length ? (
          <Boton etiqueta="Nuevo viaje" icono="plus" tamano="sm" alPresionar={nuevo} />
        ) : undefined
      }
    />
  );
  if (q.isPending)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <Esqueleto alto={170} radio={t.radio.lg} />
      </Pantalla>
    );
  if (q.isError)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  if (q.data.length === 0)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoVacio
          icono="airplane"
          titulo="¿A dónde vas?"
          texto="Mira cuánto te queda por día, en su moneda."
          accion={{ etiqueta: 'Nuevo viaje', icono: 'plus', alPresionar: nuevo }}
        />
      </Pantalla>
    );
  const vivos = q.data.filter((x) => x.hasta >= hoy).reverse();
  const enFila = (lista: readonly Viaje[]) => {
    const tarjetas = lista.map((x) =>
      v.grande ? <ViajeGrande key={x.id} v={x} /> : <TarjetaViaje key={x.id} v={x} />,
    );
    return v.grande && lista.length > 1 ? (
      <Parejas
        partes={[1, 1]}
        izquierda={tarjetas.filter((_, i) => i % 2 === 0)}
        derecha={tarjetas.filter((_, i) => i % 2 === 1)}
      />
    ) : (
      <View style={{ gap: t.esp.lg }}>{tarjetas}</View>
    );
  };
  const ajenas = [...new Set(vivos.map((x) => x.moneda))].filter((m) => m !== moneda && tasaDe(m));
  // Sin un viaje a la vista, el dólar: sirve para ir haciendo cuentas.
  const monedas = ajenas.length ? ajenas : [moneda === 'USD' ? 'EUR' : 'USD'];
  const pasados = q.data.filter((x) => x.hasta < hoy);
  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'lectura'}
      alRefrescar={() => void q.refetch()}
      pie={
        v.amplia ? undefined : (
          <Boton etiqueta="Nuevo viaje" icono="plus" ancho tamano="lg" alPresionar={nuevo} />
        )
      }
    >
      {cabecera}
      {vivos.length > 4 ? (
        // Con muchos por delante, los más próximos; el resto, por páginas.
        <ListaPaginas items={vivos} porPagina={4} que="viajes" enCaja={false} juntos={enFila} />
      ) : (
        enFila(vivos)
      )}
      {v.grande ? (
        <Parejas
          partes={[1, 1]}
          izquierda={[
            ajenas.length ? <MonedasDeViaje key="tasas" codigos={ajenas} /> : null,
            <Equivalencias key="vistazo" monedas={monedas} cuantos={4} />,
          ]}
          derecha={[<Convertidor key="convertidor" primera={monedas[0]} />]}
        />
      ) : (
        <>
          <Equivalencias monedas={monedas} />
          <Convertidor primera={monedas[0]} />
        </>
      )}
      {pasados.length > 0 ? (
        <Seccion titulo="Pasados">
          <ListaPaginas
            items={pasados}
            porPagina={porPaginaDe(pasados.length, 6)}
            que="viajes"
            pintar={(x, primero) => (
              <View key={x.id}>
                {primero ? null : <Divisor sangria={70} />}
                <Fila
                  icono="airplane"
                  titulo={x.nombre}
                  subtitulo={rangoFechas(x.desde, x.hasta, hoy)}
                  valor={<Monto valor={x.gastado} moneda={x.moneda} decimales={false} />}
                  alPresionar={() => router.push(`/viaje/${x.id}` as never)}
                />
              </View>
            )}
          />
        </Seccion>
      ) : null}
    </Pantalla>
  );
}

/** A cómo está hoy la moneda de cada destino: es lo que se mira antes de salir. */
function MonedasDeViaje({ codigos }: { codigos: string[] }) {
  const { moneda } = useEspacio();
  const { tasaDe, origenDe } = useCambio();
  const catalogo = useMonedas();
  const suyas = [...new Set(codigos)].filter((c) => c !== moneda && tasaDe(c));
  if (suyas.length === 0) return null;
  return (
    <Seccion
      titulo="A cómo está su moneda"
      accion={{ etiqueta: 'Convertir', alPresionar: () => router.push('/monedas') }}
    >
      {suyas.map((c, i) => (
        <View key={c}>
          {i > 0 ? <Divisor sangria={70} /> : null}
          <Fila
            inicio={<Sello texto={simbolo(c)} />}
            titulo={catalogo.data?.find((m) => m.codigo === c)?.nombre ?? c}
            subtitulo={origenDe(c) ?? undefined}
            valor={
              <Texto rol="cifra">{`1 ${c} = ${textoMonto(convertir('1', tasaDe(c)!, '1'), moneda)}`}</Texto>
            }
          />
        </View>
      ))}
    </Seccion>
  );
}
