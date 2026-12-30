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
import { Boton, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';

const VENTAJAS = [
  { icono: 'bell', texto: 'Te avisa aunque esté cerrada' },
  { icono: 'wifi-slash', texto: 'Abre sin internet' },
  { icono: 'squares', texto: 'Ocupa toda la pantalla' },
] as const;

export default function Instalar() {
  const t = useTema();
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

  return (
    <Pantalla ancho="formulario">
      <Cabecera titulo="Instalar Koontar" volver />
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

      {lista ? null : (
        <View style={{ gap: t.esp.md }}>
          {VENTAJAS.map((x) => (
            <View
              key={x.texto}
              style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}
            >
              <FichaIcono nombre={x.icono} tamano={36} />
              <Texto tono="suave">{x.texto}</Texto>
            </View>
          ))}
        </View>
      )}
    </Pantalla>
  );
}
