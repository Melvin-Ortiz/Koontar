// Salió una versión nueva con la app abierta. Se queda arriba hasta que la persona decida: abajo
// taparía lo que está tocando, y ahí salen los avisos breves.
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVersionNueva } from '@/lib/appSinRed';
import { Boton, BotonIcono, Texto } from '@/ui/componentes';
import { Icono } from '@/ui/iconos';
import { Aparece } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';

export function AvisoVersion() {
  const nueva = useVersionNueva();
  const t = useTema();
  const ins = useSafeAreaInsets();
  if (!nueva) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: ins.top + t.esp.sm,
        left: t.esp.md + ins.left,
        right: t.esp.md + ins.right,
        alignItems: 'center',
      }}
    >
      <Aparece estilo={{ width: '100%', maxWidth: 460 }}>
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.esp.sm,
            paddingVertical: t.esp.sm,
            paddingLeft: t.esp.md,
            paddingRight: 4,
            borderRadius: t.radio.lg,
            backgroundColor: t.c.superficie,
            boxShadow: t.sombra.hoja,
          }}
        >
          <Icono nombre="rocket" tamano={26} color={t.c.primario} />
          <Texto rol="cuerpoFuerte" lineas={1} estilo={{ flex: 1 }}>
            Versión nueva
          </Texto>
          <Boton etiqueta="Actualizar ahora" tamano="sm" alPresionar={nueva.actualizar} />
          <BotonIcono icono="x" tono="suave" etiqueta="Más tarde" alPresionar={nueva.luego} />
        </View>
      </Aparece>
    </View>
  );
}
