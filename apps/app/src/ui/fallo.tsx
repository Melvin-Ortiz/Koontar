import type { ErrorBoundaryProps } from 'expo-router';
import { View } from 'react-native';

import { Boton, Texto } from './componentes';
import { Ilustracion } from './ilustraciones';
import { useTema } from './tema';

/** Pantalla de fallo total: algo se rompió al dibujar; se puede reintentar sin cerrar la app. */
export function PantallaFallo({ retry }: ErrorBoundaryProps) {
  const t = useTema();
  return (
    <View
      accessibilityRole="alert"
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
      <Texto rol="encabezado" alinear="center">
        Algo se rompió en esta pantalla
      </Texto>
      <Texto tono="suave" alinear="center" estilo={{ maxWidth: 420 }}>
        Tu dinero está a salvo: nada se guardó a medias. Vuelve a intentarlo.
      </Texto>
      <Boton etiqueta="Reintentar" icono="undo" alPresionar={() => void retry()} />
    </View>
  );
}
