// En Inicio: una línea para llevar Koontar a la pantalla del teléfono, que se quita con un toque.
import { router } from 'expo-router';
import { View } from 'react-native';

import { BotonIcono, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { useTema } from '@/ui/tema';

export function TarjetaInstalar({ alQuitar }: { alQuitar: () => void }) {
  const t = useTema();
  return (
    <Tarjeta
      alPresionar={() => router.push('/instalar' as never)}
      etiqueta="Instalar Koontar"
      estilo={{ paddingVertical: 10, paddingRight: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FichaIcono nombre="device-mobile" tono="primario" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" lineas={1}>
            Instala Koontar
          </Texto>
          <Texto rol="nota" tono="suave" lineas={2}>
            Te avisa antes de cada pago.
          </Texto>
        </View>
        <BotonIcono icono="x" tono="suave" etiqueta="Quitar" alPresionar={alQuitar} />
      </View>
    </Tarjeta>
  );
}
