// Instalar Koontar: un botón donde el navegador lo permite, y si no, los pasos de ese equipo.
// Se abre también sin haber entrado: en iPhone conviene instalar antes, porque la app instalada
// guarda su propia sesión.
import { aMensaje } from '@koontar/core';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useInstalar } from '@/features/instalar/instalar';
import { useSesion } from '@/lib/sesion';
import { Boton, Divisor, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { Puntos } from '@/ui/fichas';
import { DosColumnas } from '@/ui/formulario';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const VENTAJAS = [
  {
    icono: 'bell',
    titulo: 'Te avisa aunque esté cerrada',
    texto: 'Cortes, cuotas y pagos que vencen, a tiempo.',
  },
  {
    icono: 'wifi-slash',
    titulo: 'Abre sin internet',
    texto: 'Anotas igual, y se guarda al volver la conexión.',
  },
  {
    icono: 'squares',
    titulo: 'Ocupa toda la pantalla',
    texto: 'Con su icono propio, sin la barra del navegador.',
  },
] as const;

export default function Instalar() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const dentro = useSesion().sesion !== null;
  const i = useInstalar();
  const [ocupado, setOcupado] = useState(false);
  if (!i) return <Redirect href="/" />;
  const { como } = i;
  const lista = como.modo === 'instalada';

  const instalar = async () => {
    setOcupado(true);
    try {
      await i.instalar();
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    } finally {
      setOcupado(false);
    }
  };

  const guia = (
    <>
      <View style={{ alignItems: 'center', gap: t.esp.md }}>
        <Image
          source={{ uri: '/iconos/koontar-192.png' }}
          style={{ width: 88, height: 88, borderRadius: 22, boxShadow: t.sombra.tarjeta }}
          accessibilityLabel="Icono de Koontar"
        />
        <Texto rol="encabezado" rolAccesible="header" alinear="center">
          {lista ? 'Ya la tienes instalada' : 'Como una app más'}
        </Texto>
      </View>

      {lista ? (
        <Boton
          etiqueta={dentro ? 'Revisar mis avisos' : 'Entrar'}
          icono={dentro ? 'bell' : undefined}
          ancho
          tamano="lg"
          alPresionar={() => router.replace((dentro ? '/ajustes/avisos' : '/') as never)}
        />
      ) : null}

      {como.modo === 'boton' ? (
        <Boton
          etiqueta="Instalar"
          icono="download"
          ancho
          tamano="lg"
          llamado
          cargando={ocupado}
          alPresionar={() => void instalar()}
        />
      ) : null}

      {'pasos' in como ? (
        <Tarjeta estilo={{ gap: t.esp.lg }}>
          {como.pasos.map((p, k) => (
            <View
              key={p.texto}
              style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}
            >
              <FichaIcono nombre={p.icono} tono="primario" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto>{`${k + 1}. ${p.texto}`}</Texto>
              </View>
            </View>
          ))}
          {como.nota ? (
            <Texto rol="nota" tono="suave">
              {como.nota}
            </Texto>
          ) : null}
        </Tarjeta>
      ) : null}
    </>
  );
  const ventajas = <Puntos puntos={VENTAJAS} />;

  if (v.grande)
    return (
      <Pantalla>
        <Cabecera
          titulo="Instalar Koontar"
          subtitulo="En esta computadora, con su propia ventana"
          volver
        />
        <DosColumnas
          izquierda={
            <Tarjeta
              estilo={{ flexGrow: 1, gap: t.esp.xl, padding: t.esp.xxl, justifyContent: 'center' }}
            >
              {guia}
            </Tarjeta>
          }
          derecha={
            <Tarjeta estilo={{ flexGrow: 1, gap: t.esp.xl, padding: t.esp.xxl }}>
              <Texto rol="subtitulo">{lista ? 'Lo que ya tienes' : 'Lo que ganas'}</Texto>
              {ventajas}
              <Divisor />
              <Texto rol="subtitulo">También en tu teléfono</Texto>
              <Texto tono="suave">
                Abre Koontar en el navegador del teléfono, entra con tu cuenta y ve a Ajustes,
                Instalar Koontar. Todo se ve igual en los dos.
              </Texto>
            </Tarjeta>
          }
        />
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario">
      <Cabecera titulo="Instalar Koontar" volver />
      {guia}
      {lista ? null : ventajas}
    </Pantalla>
  );
}
