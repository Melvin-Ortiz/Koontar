// Dirección que no existe: se dice en español, sin términos técnicos, con un camino de vuelta.
import { router } from 'expo-router';
import { View } from 'react-native';

import { Boton, Texto } from '@/ui/componentes';
import { Ilustracion } from '@/ui/ilustraciones';
import { useTema } from '@/ui/tema';

export default function NoEncontrada() {
  const t = useTema();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 32,
        backgroundColor: t.c.fondo,
      }}
    >
      <Ilustracion nombre="error" tamano={160} />
      <Texto rol="encabezado" rolAccesible="header" alinear="center">
        Esta página no existe
      </Texto>
      <Texto tono="suave" alinear="center" estilo={{ maxWidth: 420 }}>
        Puede que el enlace esté mal escrito o que la página se haya movido.
      </Texto>
      <View>
        <Boton etiqueta="Ir al inicio" icono="house" alPresionar={() => router.replace('/')} />
      </View>
    </View>
  );
}
