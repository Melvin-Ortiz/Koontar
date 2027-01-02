// Preferencias de avisos: a qué hora llegan, horas de silencio, avisos sin montos, el
// recordatorio diario y qué tipos de aviso quieres. La vista completa permite elegir, por
// tipo, si además llega como notificación al teléfono.
import { aMensaje } from '@koontar/core';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import {
  useCambiarPreferenciaAviso,
  usePreferenciasAvisos,
  type PreferenciaAviso,
} from '@/features/ajustes/datos';
import { mostrarPrueba, useNotificaciones } from '@/features/ajustes/notificaciones';
import { GRUPOS_AVISO, ICONO_AVISO, horaDeSalida, textoHora } from '@/features/ajustes/logica';
import { equipo, estaInstalada } from '@/lib/equipo';
import { useEspacio } from '@/lib/espacio';
import type { Perfil } from '@/lib/tipos';
import { Aviso, Divisor, Esqueleto, Fila, FilaInterruptor, Seccion, Texto } from '@/ui/componentes';
import { Desplegable, DosCampos } from '@/ui/desplegable';
import { Cabecera, EstadoError, Pantalla, useEmergente } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const HORAS_AVISO = [6, 7, 8, 9, 10, 12, 14, 17, 19, 21];
const HORAS_DESDE = [20, 21, 22, 23, 0];
const HORAS_HASTA = [5, 6, 7, 8, 9];

/** Dónde se devuelve el permiso cuando la persona dijo que no: la app no lo puede pedir más. */
const DESBLOQUEAR = {
  ios: 'Permítelas en Ajustes, Notificaciones, Koontar.',
  instalada: 'Permítelas en los ajustes de tu equipo, en las notificaciones de Koontar.',
  navegador: 'Toca el icono a la izquierda de la dirección y permite las notificaciones.',
};

/** El interruptor de las notificaciones, o qué falta para poder encenderlas aquí. */
function EnEsteEquipo() {
  const emergente = useEmergente();
  const { estado, cambiar } = useNotificaciones();
  const e = equipo();
  const ios = e?.sistema === 'ios';
  const nombre = e?.tableta ? 'iPad' : 'iPhone';
  if (estado === null || estado === 'no_hay') return null;
  if (estado === 'instalar')
    return (
      <Aviso
        tono="info"
        titulo={`Recíbelos en tu ${nombre}`}
        accion={{
          etiqueta: 'Ver cómo',
          alPresionar: () => router.push('/instalar' as never),
        }}
      >
        Primero instala Koontar: Apple solo los deja llegar así.
      </Aviso>
    );
  if (estado === 'actualizar')
    return (
      <Aviso tono="info" titulo={`Actualiza tu ${nombre}`}>
        Las notificaciones necesitan iOS 16.4 o más: Ajustes, General, Actualización de software.
      </Aviso>
    );
  if (estado === 'bloqueadas')
    return (
      <Aviso tono="aviso" titulo="Notificaciones bloqueadas">
        {DESBLOQUEAR[ios ? 'ios' : estaInstalada() ? 'instalada' : 'navegador']}
      </Aviso>
    );
  return (
    <Seccion titulo="En este equipo">
      <FilaInterruptor
        icono="bell"
        titulo="Notificaciones"
        subtitulo="Aunque Koontar esté cerrado."
        valor={cambiar.isPending ? !!cambiar.variables : estado === 'encendidas'}
        deshabilitado={cambiar.isPending}
        alCambiar={(si) =>
          cambiar.mutate(si, { onError: (e) => emergente(aMensaje(e), { error: true }) })
        }
      />
      {estado === 'encendidas' ? (
        <>
          <Divisor sangria={70} />
          <Fila
            icono="device-mobile"
            titulo="Enviar una de prueba"
            subtitulo="Si no sale, revisa el modo No molestar."
            alPresionar={() =>
              void mostrarPrueba().catch((x: unknown) => emergente(aMensaje(x), { error: true }))
            }
          />
        </>
      ) : null}
    </Seccion>
  );
}

export default function PreferenciasAvisos() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { perfil, actualizarPerfil, completa } = useEspacio();
  const prefs = usePreferenciasAvisos();
  const cambiar = useCambiarPreferenciaAviso();
  const recibe = useNotificaciones().estado === 'encendidas';

  const guardarPerfil = (c: Partial<Perfil>) =>
    actualizarPerfil(c).catch((e: unknown) => emergente(aMensaje(e), { error: true }));
  const pref = (tipo: string): PreferenciaAviso =>
    prefs.data?.find((p) => p.tipo === tipo) ?? { tipo, activo: true, push: true };
  const cambiarTipo = (p: PreferenciaAviso) =>
    cambiar.mutate(p, { onError: (e) => emergente(aMensaje(e), { error: true }) });
  const silencio = perfil.silencio_desde !== null && perfil.silencio_hasta !== null;
  const sale = horaDeSalida(perfil.hora_avisos, perfil.silencio_desde, perfil.silencio_hasta);

  const cuando = (
    <>
      <EnEsteEquipo />
      <Seccion titulo="Cuándo te avisamos" sinCaja>
        <View style={{ gap: t.esp.sm }}>
          <Desplegable
            etiqueta="Hora de los avisos del día"
            vacio="Elige una hora"
            icono="clock"
            opciones={HORAS_AVISO.map((h) => ({ valor: String(h), titulo: textoHora(h) }))}
            valor={String(perfil.hora_avisos)}
            alElegir={(x) => void guardarPerfil({ hora_avisos: Number(x) })}
          />
          <Texto rol="nota" tono="tenue">
            {sale === perfil.hora_avisos
              ? `Una vez al día, cerca de las ${textoHora(sale).replace(/\.$/, '')}.`
              : `Esa hora está en silencio: te llegan a las ${textoHora(sale).replace(/\.$/, '')}.`}
          </Texto>
        </View>
      </Seccion>
      <Seccion titulo="Horas de silencio" guia={GUIAS.silencio}>
        <FilaInterruptor
          icono="moon"
          titulo="No molestar de noche"
          subtitulo={
            silencio
              ? `Sin notificaciones de ${textoHora(perfil.silencio_desde!)} a ${textoHora(perfil.silencio_hasta!)}.`
              : undefined
          }
          valor={silencio}
          alCambiar={(x) =>
            void guardarPerfil(
              x
                ? { silencio_desde: 22, silencio_hasta: 7 }
                : { silencio_desde: null, silencio_hasta: null },
            )
          }
        />
        {silencio ? (
          <View style={{ padding: t.esp.lg, paddingTop: 0 }}>
            <DosCampos>
              <Desplegable
                etiqueta="Desde"
                lista="Desde qué hora"
                vacio="Elige una hora"
                icono="moon"
                opciones={HORAS_DESDE.map((h) => ({ valor: String(h), titulo: textoHora(h) }))}
                valor={String(perfil.silencio_desde)}
                alElegir={(x) => void guardarPerfil({ silencio_desde: Number(x) })}
              />
              <Desplegable
                etiqueta="Hasta"
                lista="Hasta qué hora"
                vacio="Elige una hora"
                icono="sun"
                opciones={HORAS_HASTA.map((h) => ({ valor: String(h), titulo: textoHora(h) }))}
                valor={String(perfil.silencio_hasta)}
                alElegir={(x) => void guardarPerfil({ silencio_hasta: Number(x) })}
              />
            </DosCampos>
          </View>
        ) : null}
      </Seccion>
      <Seccion titulo="Privacidad">
        <FilaInterruptor
          icono="eye-slash"
          titulo="Avisos sin montos"
          subtitulo="Dicen qué vence, no cuánto."
          valor={perfil.avisos_sin_montos}
          alCambiar={(x) => void guardarPerfil({ avisos_sin_montos: x })}
        />
      </Seccion>
    </>
  );

  const grupos: ReactNode[] = prefs.isPending
    ? [<Esqueleto key="esqueleto" alto={420} radio={t.radio.lg} />]
    : prefs.isError
      ? [
          <EstadoError
            key="error"
            error={prefs.error}
            enLinea
            alReintentar={() => void prefs.refetch()}
          />,
        ]
      : GRUPOS_AVISO.map((g) => (
          <Seccion key={g.titulo} titulo={g.titulo}>
            {g.tipos.map((x, k) => {
              const p = pref(x.tipo);
              // El recordatorio también se guarda en el perfil: los dos dicen siempre lo mismo.
              const diario = x.tipo === 'recordatorio';
              const activo = p.activo && (!diario || perfil.recordatorio_diario);
              return (
                <View key={x.tipo}>
                  {k > 0 ? <Divisor sangria={70} /> : null}
                  <FilaInterruptor
                    icono={ICONO_AVISO[x.tipo]}
                    titulo={x.nombre}
                    subtitulo={x.descripcion}
                    valor={activo}
                    alCambiar={(si) => {
                      cambiarTipo({ ...p, activo: si });
                      if (diario) void guardarPerfil({ recordatorio_diario: si });
                    }}
                  />
                  {completa && activo && recibe ? (
                    <View style={{ paddingLeft: t.esp.xl }}>
                      <FilaInterruptor
                        titulo="También como notificación"

                        valor={p.push}
                        alCambiar={(push) => cambiarTipo({ ...p, push })}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Seccion>
        ));

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      <Cabecera titulo="Avisos" volver />
      {v.grande ? (
        <Parejas
          partes={[1, 1]}
          izquierda={[cuando, ...grupos.slice(1, 2)]}
          derecha={[grupos[0], ...grupos.slice(2)]}
        />
      ) : (
        <>
          <View style={{ gap: t.esp.xl }}>{cuando}</View>
          <Texto rol="subtitulo" rolAccesible="header">
            Qué avisos quieres
          </Texto>
          <View style={{ gap: t.esp.xl }}>{grupos}</View>
        </>
      )}
    </Pantalla>
  );
}
