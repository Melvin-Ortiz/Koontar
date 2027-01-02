// Un viaje: cuánto queda, en qué se ha ido y sus gastos.
import { aMensaje, convertir, esCero } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FilaMovimiento, useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { cuandoViaje, estadoViaje, rangoFechas } from '@/features/viajes/logica';
import { useAccion, useMovimientos, useTasas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { rpc } from '@/lib/supabase';
import {
  Barra,
  CifraTexto,
  Boton,
  BotonIcono,
  Divisor,
  Esqueleto,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
  Reparto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { BarrasHorizontales } from '@/ui/graficos';
import { Parejas } from '@/ui/Parejas';
import { DiaADia } from '@/features/viajes/DiaADia';
import { Icono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';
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
  const tasas = useTasas();
  const [borrando, setBorrando] = useState(false);
  const borrar = useAccion(() => rpc<void>('borrar_viaje', { p_id: id }));

  if (q.isPending)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        <Cabecera titulo="Viaje" volver />
        <Esqueleto alto={190} radio={t.radio.xl} />
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Pantalla>
    );
  if (q.isError)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        <Cabecera titulo="Viaje" volver />
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  const x = q.data[0];
  if (!x)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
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
  // Lo que falta por juntar antes de salir, en la moneda de las metas.
  const tasa = (m: string) => (m === base ? '1' : tasas.data?.find((y) => y.moneda === m)?.tasa);
  const de = tasa(x.moneda);
  const porJuntar =
    e.fase === 'antes' && x.presupuesto && e.queda && !e.pasado && !esCero(e.queda) && de
      ? convertir(e.queda, de, '1')
      : null;
  const filas = movs.data?.pages.flatMap((p) => p.filas) ?? [];
  const registrar = () =>
    router.push({ pathname: '/registrar', params: { tipo: 'gasto', viaje: x.id } } as never);

  const queda = (
    <Tarjeta
      tono="tinta"
      panel="viaje"
      estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="apoyo" tono="sobreTintaSuave">
            {!e.queda ? 'Llevas gastado' : e.pasado ? 'Te pasaste por' : 'Te quedan'}
          </Texto>
        </View>
        {cuandoViaje(e) ? (
          <>
            <Icono nombre="airplane" tamano={18} color={t.c.sobreTinta} />
            <Texto rol="etiqueta" tono="sobreTinta">
              {cuandoViaje(e)}
            </Texto>
          </>
        ) : null}
      </View>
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
      <Reparto>
        {e.queda ? (
          <Dato etiqueta="Gastado" valor={textoMonto(x.gastado, x.moneda, { decimales: false })} />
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
      </Reparto>
    </Tarjeta>
  );
  const juntar = porJuntar ? (
    <Seccion>
      <Fila
        icono="piggy-bank"
        titulo="Juntar para este viaje"
        subtitulo="Te decimos cuánto apartar cada mes"
        alPresionar={() =>
          router.push({
            pathname: '/meta/nueva',
            params: { tipo: 'viaje', nombre: x.nombre, objetivo: porJuntar, fecha: x.desde },
          })
        }
      />
    </Seccion>
  ) : null;
  const enQue =
    x.categorias.length > 0 ? (
      <Seccion titulo="En qué se ha ido" sinCaja>
        <Tarjeta>
          <BarrasHorizontales
            formato={(m) => textoMonto(m, x.moneda)}
            filas={x.categorias.map((c) => ({
              clave: c.categoria_id,
              nombre: cat.categorias.get(c.categoria_id)?.nombre ?? 'Categoría',
              categoria: cat.categorias.get(c.categoria_id)?.icono ?? 'tag',
              valor: c.total,
            }))}
          />
        </Tarjeta>
      </Seccion>
    ) : null;
  const dias = <DiaADia viaje={x} gastos={filas} />;
  const gastos = (
    <Seccion titulo="Gastos">
      {filas.length === 0 && !movs.isPending ? (
        <Fila icono="receipt" titulo="Todavía no hay gastos" alPresionar={registrar} />
      ) : (
        <ListaPaginas
          que="gastos"
          items={filas}
          porPagina={8}
          hayMas={movs.hasNextPage}
          alPedirMas={() => void movs.fetchNextPage()}
          pintar={(m, primero) => (
            <View key={m.id}>
              {primero ? null : <Divisor sangria={70} />}
              <FilaMovimiento
                m={m}
                cat={cat}
                alPresionar={() => router.push(`/movimiento/${m.id}` as never)}
              />
            </View>
          )}
        />
      )}
    </Seccion>
  );

  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'lectura'}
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
      {v.grande ? (
        <Parejas izquierda={[queda, juntar, enQue]} derecha={[gastos, dias]} />
      ) : (
        <>
          {queda}
          {juntar}
          {dias}
          {enQue}
          {gastos}
        </>
      )}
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
        titulo={`Borrar ${corto(x.nombre)}`}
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
  const t = useTema();
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="nota" tono="sobreTintaSuave">
        {etiqueta}
      </Texto>
      <CifraTexto valor={valor} color={t.c.sobreTinta} />
    </View>
  );
}
