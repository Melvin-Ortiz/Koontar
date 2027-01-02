// Centro de avisos: lo que Koontar te avisó (cortes, cuotas, facturas, metas), agrupado por
// día. Abrir un aviso lo marca como leído y lleva a donde corresponde.
import { aMensaje, fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useMarcarAvisos } from '@/features/ajustes/datos';
import { ICONO_AVISO, rutaAviso, textoAviso } from '@/features/ajustes/logica';
import { LoQueViene } from '@/features/ajustes/LoQueViene';
import { useNotificaciones } from '@/features/ajustes/notificaciones';
import { useAvisos } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { porPaginaDe } from '@/lib/paginas';
import type { Aviso } from '@/lib/tipos';
import {
  Aviso as Recuadro,
  BotonIcono,
  Divisor,
  Enlace,
  Esqueleto,
  FichaIcono,
  Fila,
  Seccion,
  Segmentado,
} from '@/ui/componentes';
import { Cabecera, EstadoError, EstadoVacio, Pantalla, useEmergente } from '@/ui/estructura';
import { BotonLista, DosColumnas } from '@/ui/formulario';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Filtro = 'todos' | 'sin_leer';

function grupoDe(f: string, hoy: string): string {
  const d = fechas.diasEntre(f, hoy);
  if (d <= 0) return 'Hoy';
  if (d === 1) return 'Ayer';
  if (d < 7) return 'Esta semana';
  return fechas.nombreMes(f).replace(/^./, (c) => c.toUpperCase());
}

export default function Avisos() {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const q = useAvisos();
  const marcar = useMarcarAvisos();
  const emergente = useEmergente();
  const notificaciones = useNotificaciones();
  const [filtro, setFiltro] = useState<Filtro>('todos');

  const lista = q.data ?? [];
  const sinLeer = lista.filter((a) => !a.leido_en);
  const visibles = filtro === 'sin_leer' ? sinLeer : lista;
  const grupos = useMemo(() => {
    const m = new Map<string, Aviso[]>();
    for (const a of visibles) {
      const g = grupoDe(a.fecha ?? a.creado_en.slice(0, 10), hoy);
      m.set(g, [...(m.get(g) ?? []), a]);
    }
    return [...m.entries()];
  }, [visibles, hoy]);

  const marcarTodos = () => {
    const ids = sinLeer.map((a) => a.id);
    marcar.mutate(
      { ids, leido: true },
      {
        onSuccess: () =>
          emergente(
            ids.length === 1
              ? 'Aviso marcado como leído'
              : `${ids.length} avisos marcados como leídos`,
            {
              deshacer: () => marcar.mutate({ ids, leido: false }),
            },
          ),
        onError: (e) => emergente(aMensaje(e), { error: true }),
      },
    );
  };

  const abrir = (a: Aviso) => {
    if (!a.leido_en) marcar.mutate({ ids: [a.id], leido: true });
    const ruta = rutaAviso(a.ruta);
    if (ruta) router.push(ruta as never);
  };

  const alternar = (a: Aviso) => {
    marcar.mutate(
      { ids: [a.id], leido: !a.leido_en },
      { onError: (e) => emergente(aMensaje(e), { error: true }) },
    );
  };

  const cabecera = (
    <Cabecera
      titulo="Avisos"
      subtitulo={
        sinLeer.length > 0
          ? sinLeer.length === 1
            ? '1 sin leer'
            : `${sinLeer.length} sin leer`
          : 'Estás al día'
      }
      volver
      acciones={
        <BotonIcono
          icono="gear"
          etiqueta="Preferencias de avisos"
          alPresionar={() => router.push('/ajustes/avisos')}
        />
      }
    />
  );

  if (q.isPending) {
    return (
      <Pantalla ancho="completo">
        {cabecera}
        <Esqueleto alto={44} />
        <Esqueleto alto={280} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla ancho="completo">
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }

  const cuerpo = (
    <>
      {lista.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: t.esp.md,
            justifyContent: 'space-between',
          }}
        >
          <Segmentado
            etiqueta="Qué avisos ver"
            valor={filtro}
            alCambiar={setFiltro}
            opciones={[
              { valor: 'todos', etiqueta: 'Todos' },
              {
                valor: 'sin_leer',
                etiqueta: sinLeer.length ? `Sin leer (${sinLeer.length})` : 'Sin leer',
              },
            ]}
          />
          {sinLeer.length > 0 ? <Enlace etiqueta="Marcar todos" alPresionar={marcarTodos} /> : null}
        </View>
      ) : null}

      {lista.length === 0 ? (
        <EstadoVacio
          ilustracion="vacio-avisos"
          icono="bell"
          titulo="No tienes avisos"
          texto="Cortes, cuotas y pagos que vencen, a tiempo."
          accion={{
            etiqueta: 'Elegir qué avisos recibir',
            icono: 'gear',
            alPresionar: () => router.push('/ajustes/avisos'),
          }}
        />
      ) : visibles.length === 0 ? (
        <EstadoVacio
          compacto
          ilustracion="vacio-avisos"
          icono="check-circle"
          titulo="Leíste todos tus avisos"

          accion={{ etiqueta: 'Ver todos', alPresionar: () => setFiltro('todos') }}
        />
      ) : (
        grupos.map(([grupo, avisos]) => (
          <Seccion key={grupo} titulo={grupo}>
            <ListaPaginas
              items={avisos}
              porPagina={porPaginaDe(avisos.length)}
              que="avisos"
              pintar={(a, primero) => (
                <View key={a.id}>
                  {primero ? null : <Divisor sangria={70} />}
                  <Fila
                    inicio={
                      <View>
                        <FichaIcono nombre={ICONO_AVISO[a.tipo] ?? 'bell'} />
                        {a.leido_en ? null : (
                          <View
                            style={{
                              position: 'absolute',
                              top: -3,
                              right: -3,
                              width: 13,
                              height: 13,
                              borderRadius: 7,
                              borderWidth: 2,
                              borderColor: t.c.superficie,
                              backgroundColor: t.c.peligro,
                            }}
                          />
                        )}
                      </View>
                    }
                    titulo={textoAviso(a).titulo}
                    lineas={4}
                    // El día ya está en el título del grupo si es hoy o ayer.
                    subtitulo={
                      grupo === 'Hoy' || grupo === 'Ayer'
                        ? textoAviso(a).cuerpo
                        : `${fechas.corta(a.fecha, hoy)} · ${textoAviso(a).cuerpo}`
                    }
                    etiquetaAccesible={`${a.leido_en ? '' : 'Sin leer. '}${a.titulo}. ${a.cuerpo}. ${fechas.relativa(a.fecha, hoy)}`}
                    alPresionar={() => abrir(a)}
                    flecha={false}
                    finTocable
                    fin={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <BotonIcono
                          icono={a.leido_en ? 'envelope' : 'check'}
                          tono="suave"
                          etiqueta={
                            a.leido_en
                              ? `Marcar como no leído: ${a.titulo}`
                              : `Marcar como leído: ${a.titulo}`
                          }
                          alPresionar={() => alternar(a)}
                        />
                      </View>
                    }
                  />
                </View>
              )}
            />
          </Seccion>
        ))
      )}
    </>
  );

  return (
    <Pantalla ancho="completo" alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      {cabecera}
      {notificaciones.estado === 'apagadas' ? (
        <Recuadro
          tono="info"
          titulo="Recíbelos aunque Koontar esté cerrado"
          accion={{
            etiqueta: 'Encender notificaciones',
            alPresionar: () =>
              notificaciones.cambiar.mutate(true, {
                onError: (e) => emergente(aMensaje(e), { error: true }),
              }),
          }}
        />
      ) : null}
      {v.grande && lista.length > 0 ? (
        <DosColumnas
          partes={[7, 5]}
          izquierda={<View style={{ gap: t.esp.lg }}>{cuerpo}</View>}
          derecha={
            <View style={{ gap: t.esp.xl }}>
              <LoQueViene />
              <Seccion titulo="Cómo te avisamos">
                <BotonLista
                  caja={false}
                  icono="bell"
                  etiqueta={
                    notificaciones.estado === 'encendidas'
                      ? 'También con Koontar cerrado'
                      : 'Solo dentro de Koontar'
                  }
                  valor="Elegir qué avisos recibir"
                  alPresionar={() => router.push('/ajustes/avisos')}
                />
              </Seccion>
            </View>
          }
        />
      ) : (
        cuerpo
      )}
    </Pantalla>
  );
}
