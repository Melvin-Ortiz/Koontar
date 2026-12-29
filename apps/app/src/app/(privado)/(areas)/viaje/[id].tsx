// Un viaje: cuánto queda, en qué se ha ido y sus gastos.
import { aMensaje, esCero, proporcion } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FilaMovimiento, useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { estadoViaje, rangoFechas } from '@/features/viajes/logica';
import { useAccion, useMovimientos, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import {
  Barra,
  Boton,
  BotonIcono,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const abs = (m: string) => m.replace('-', '');

export default function DetalleViaje() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { hoy, moneda: base } = useEspacio();
  const q = useViajes(id);
  const movs = useMovimientos({ viaje_id: id });
  const cat = useCatalogos();
  const [borrando, setBorrando] = useState(false);
  const borrar = useAccion(() => rpc<void>('borrar_viaje', { p_id: id }));

  if (q.isPending)
    return (
      <Pantalla ancho="lectura">
        <Cabecera titulo="Viaje" volver />
        <Esqueleto alto={190} radio={t.radio.xl} />
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Pantalla>
    );
  if (q.isError)
    return (
      <Pantalla ancho="lectura">
        <Cabecera titulo="Viaje" volver />
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  const x = q.data[0];
  if (!x)
    return (
      <Pantalla ancho="lectura">
        <Cabecera titulo="Viaje" volver />
        <EstadoVacio
          icono="airplane"
          titulo="Este viaje ya no existe"
          texto="Sus gastos siguen en Movimientos."
          accion={{
            etiqueta: 'Ver viajes',
            alPresionar: () => router.replace('/viajes' as never),
          }}
        />
      </Pantalla>
    );

  const e = estadoViaje(x, hoy);
  const filas = movs.data?.pages.flatMap((p) => p.filas) ?? [];
  const registrar = () =>
    router.push({ pathname: '/registrar', params: { tipo: 'gasto', viaje: x.id } } as never);
  const mayor = x.categorias[0]?.total ?? '0';

  return (
    <Pantalla
      ancho="lectura"
      alRefrescar={() => {
        void q.refetch();
        void movs.refetch();
      }}
      pie={
        v.amplia || e.fase === 'despues' ? undefined : (
          <Boton
            etiqueta="Registrar gasto"
            icono="plus"
            ancho
            tamano="lg"
            alPresionar={registrar}
          />
        )
      }
    >
      <Cabecera
        titulo={x.nombre}
        subtitulo={rangoFechas(x.desde, x.hasta, hoy)}
        volver
        acciones={
          <>
            {v.amplia ? (
              <Boton etiqueta="Registrar gasto" icono="plus" tamano="sm" alPresionar={registrar} />
            ) : null}
            <BotonIcono
              icono="pencil"
              etiqueta="Editar viaje"
              alPresionar={() =>
                router.push({ pathname: '/viaje/nuevo', params: { id: x.id } } as never)
              }
            />
          </>
        }
      />
      <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
        <Texto rol="etiqueta" tono="sobreTintaSuave">
          {!e.queda ? 'Llevas gastado' : e.pasado ? 'Te pasaste por' : 'Te quedan'}
        </Texto>
        <Monto
          valor={e.queda ? abs(e.queda) : x.gastado}
          moneda={x.moneda}
          rol="cifraHeroe"
          ajustar
          estilo={{ color: e.pasado ? t.c.peligroSobreTinta : t.c.sobreTinta }}
        />
        {e.uso !== null ? (
          <Barra
            valor={e.uso}
            sobreTinta
            etiqueta={`Usaste ${Math.round(e.uso * 100)} % del presupuesto`}
          />
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            gap: v.amplia ? t.esp.xxl : t.esp.md,
            justifyContent: v.amplia ? 'flex-start' : 'space-between',
          }}
        >
          {e.queda ? (
            <Dato
              etiqueta="Gastado"
              valor={textoMonto(x.gastado, x.moneda, { decimales: false })}
            />
          ) : null}
          {e.porDia ? (
            <Dato
              etiqueta={e.dias === 1 && e.fase === 'durante' ? 'Para hoy' : 'Por día'}
              valor={textoMonto(e.porDia, x.moneda, { decimales: false })}
            />
          ) : null}
          {x.moneda !== base && !esCero(x.gastado_base) ? (
            <Dato
              etiqueta={`En ${base}`}
              valor={textoMonto(x.gastado_base, base, { decimales: false })}
            />
          ) : null}
        </View>
      </Tarjeta>

      {x.categorias.length > 0 ? (
        <Seccion titulo="En qué se ha ido">
          {x.categorias.map((c, i) => {
            const k = cat.categorias.get(c.categoria_id);
            return (
              <View key={c.categoria_id}>
                {i > 0 ? <Divisor sangria={70} /> : null}
                <Fila
                  icono={k?.icono ?? 'tag'}
                  titulo={k?.nombre ?? 'Categoría'}
                  valor={<Monto valor={c.total} moneda={x.moneda} />}
                />
                <View style={{ paddingLeft: 70, paddingRight: t.esp.lg, paddingBottom: t.esp.md }}>
                  <Barra valor={proporcion(c.total, mayor)} alto={4} etiqueta={k?.nombre ?? ''} />
                </View>
              </View>
            );
          })}
        </Seccion>
      ) : null}

      <Seccion titulo="Gastos">
        {filas.length === 0 && !movs.isPending ? (
          <Fila icono="receipt" titulo="Todavía no hay gastos" alPresionar={registrar} />
        ) : (
          filas.map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <FilaMovimiento
                m={m}
                cat={cat}
                alPresionar={() => router.push(`/movimiento/${m.id}` as never)}
              />
            </View>
          ))
        )}
      </Seccion>
      {movs.hasNextPage ? (
        <Enlace etiqueta="Ver más" alPresionar={() => void movs.fetchNextPage()} />
      ) : null}
      {x.sin_tasa > 0 ? (
        <Texto rol="nota" tono="aviso">
          {`${x.sin_tasa === 1 ? 'Un gasto no suma' : `${x.sin_tasa} gastos no suman`}: falta la tasa de ${x.moneda}.`}
        </Texto>
      ) : null}
      <View style={{ alignItems: 'flex-start' }}>
        <Boton
          variante="borrar"
          icono="trash"
          etiqueta="Borrar viaje"
          alPresionar={() => setBorrando(true)}
        />
      </View>

      <Hoja
        corta
        visible={borrando}
        alCerrar={() => setBorrando(false)}
        titulo={`Borrar ${x.nombre}`}
        pie={
          <Boton
            variante="peligro"
            etiqueta="Borrar viaje"
            ancho
            cargando={borrar.isPending}
            alPresionar={() =>
              borrar.mutate(undefined, {
                onSuccess: () => {
                  emergente('Viaje borrado');
                  router.replace('/viajes' as never);
                },
                onError: (er) => emergente(aMensaje(er), { error: true }),
              })
            }
          />
        }
      >
        <Texto>Tus gastos se quedan en Movimientos.</Texto>
      </Hoja>
    </Pantalla>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="nota" tono="sobreTintaSuave">
        {etiqueta}
      </Texto>
      <Texto rol="cifra" tono="sobreTinta">
        {valor}
      </Texto>
    </View>
  );
}
