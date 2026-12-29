// Viajes: cada uno con lo gastado en la moneda del destino.
import { router } from 'expo-router';
import { View } from 'react-native';

import { rangoFechas } from '@/features/viajes/logica';
import { TarjetaViaje } from '@/features/viajes/TarjetaViaje';
import { useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Boton, Divisor, Esqueleto, Fila, Seccion } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const nuevo = () => router.push('/viaje/nuevo' as never);

export default function Viajes() {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const q = useViajes();
  const cabecera = (
    <Cabecera
      titulo="Viajes"
      volver
      acciones={
        v.amplia ? (
          <Boton etiqueta="Nuevo viaje" icono="plus" tamano="sm" alPresionar={nuevo} />
        ) : undefined
      }
    />
  );
  if (q.isPending)
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <Esqueleto alto={170} radio={t.radio.lg} />
      </Pantalla>
    );
  if (q.isError)
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  if (q.data.length === 0)
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoVacio
          icono="airplane"
          titulo="¿A dónde vas?"
          texto="Pon un presupuesto en la moneda del destino y mira cuánto te queda por día."
          accion={{ etiqueta: 'Nuevo viaje', icono: 'plus', alPresionar: nuevo }}
        />
      </Pantalla>
    );
  const vivos = q.data.filter((x) => x.hasta >= hoy).reverse();
  const pasados = q.data.filter((x) => x.hasta < hoy);
  return (
    <Pantalla
      ancho="lectura"
      alRefrescar={() => void q.refetch()}
      pie={
        v.amplia ? undefined : (
          <Boton etiqueta="Nuevo viaje" icono="plus" ancho tamano="lg" alPresionar={nuevo} />
        )
      }
    >
      {cabecera}
      {vivos.map((x) => (
        <TarjetaViaje key={x.id} v={x} />
      ))}
      {pasados.length > 0 ? (
        <Seccion titulo="Pasados">
          {pasados.map((x, i) => (
            <View key={x.id}>
              {i > 0 ? <Divisor sangria={52} /> : null}
              <Fila
                icono="airplane"
                titulo={x.nombre}
                subtitulo={rangoFechas(x.desde, x.hasta, hoy)}
                valor={<Monto valor={x.gastado} moneda={x.moneda} decimales={false} />}
                alPresionar={() => router.push(`/viaje/${x.id}` as never)}
              />
            </View>
          ))}
        </Seccion>
      ) : null}
    </Pantalla>
  );
}
