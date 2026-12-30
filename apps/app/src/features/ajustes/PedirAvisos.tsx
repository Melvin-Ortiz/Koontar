// La primera vez que se abre Koontar instalada, pregunta si quiere que le avise. Primero
// pregunta Koontar, con un ejemplo de lo que va a llegar, y solo con un sí sale la pregunta del
// teléfono: si la persona dice que no a la del teléfono, la app no se la puede volver a hacer.
import { aMensaje } from '@koontar/core';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { almacen } from '@/lib/almacen';
import { estaInstalada } from '@/lib/equipo';
import { Boton, Texto } from '@/ui/componentes';
import { Hoja, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';

import { useNotificaciones } from './notificaciones';

const CLAVE = 'koontar.pedir-avisos.v1';

const yaSePidio = () => {
  try {
    return almacen.getItem(CLAVE) !== null;
  } catch {
    return true;
  }
};

export function PedirAvisos({ ejemplo }: { ejemplo: { titulo: string; cuerpo: string } }) {
  const t = useTema();
  const emergente = useEmergente();
  const { estado, cambiar } = useNotificaciones();
  const [pedida, setPedida] = useState(yaSePidio);
  // Mientras el teléfono pregunta, la hoja sigue ahí: se sabe por qué sale esa ventana.
  const abierta = !pedida && estaInstalada() && (estado === 'apagadas' || cambiar.isPending);

  const cerrar = () => {
    setPedida(true);
    try {
      almacen.setItem(CLAVE, '1');
    } catch {
      // Sin almacenamiento, vuelve a preguntar la próxima vez.
    }
  };
  const activar = () =>
    cambiar.mutate(true, {
      onSuccess: () => {
        cerrar();
        if (Notification.permission !== 'granted')
          emergente('Cuando quieras, enciéndelas en Ajustes, Avisos');
      },
      onError: (e) => emergente(aMensaje(e), { error: true }),
    });

  return (
    <Hoja
      corta
      visible={abierta}
      alCerrar={cerrar}
      titulo="¿Te avisamos antes de cada pago?"
      pie={
        <View style={{ gap: t.esp.xs }}>
          <Boton
            etiqueta="Encender notificaciones"
            icono="bell"
            ancho
            tamano="lg"
            cargando={cambiar.isPending}
            alPresionar={activar}
          />
          <Boton etiqueta="Ahora no" variante="fantasma" ancho alPresionar={cerrar} />
        </View>
      }
    >
      <View
        accessible
        accessibilityLabel={`Ejemplo: ${ejemplo.titulo}. ${ejemplo.cuerpo}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          padding: t.esp.md,
          borderRadius: t.radio.lg,
          backgroundColor: t.c.superficie,
          boxShadow: t.sombra.flotante,
        }}
      >
        <Image
          source={{ uri: '/iconos/koontar-192.png' }}
          style={{ width: 40, height: 40, borderRadius: 10 }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" lineas={1}>
            {ejemplo.titulo}
          </Texto>
          <Texto rol="etiqueta" tono="suave" lineas={2}>
            {ejemplo.cuerpo}
          </Texto>
        </View>
      </View>
      <Texto tono="suave">Una vez al día, y solo si hay algo. Tú eliges cuáles.</Texto>
    </Hoja>
  );
}
