import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { esTrozoPerdido } from '@/lib/appSinRed';
import { anotarFallo } from '@/lib/fallos';

import { Boton, Texto } from './componentes';
import { Ilustracion } from './ilustraciones';
import { useTema } from './tema';

const RECARGA = 'koontar.recarga';

/** Pantalla de fallo total: algo se rompió al dibujar; se puede reintentar sin cerrar la app. */
export function PantallaFallo({ error, retry }: ErrorBoundaryProps) {
  const t = useTema();
  // Salió una versión nueva con esta página abierta y su trozo ya no está: se carga la nueva.
  // Una sola vez, para no dar vueltas si el problema es otro.
  const perdido = Platform.OS === 'web' && esTrozoPerdido(error);
  useEffect(() => anotarFallo(error), [error]);
  useEffect(() => {
    if (!perdido) return;
    try {
      const ultima = Number(sessionStorage.getItem(RECARGA) ?? 0);
      if (Date.now() - ultima < 60_000) return;
      sessionStorage.setItem(RECARGA, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  }, [perdido]);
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
      <View>
        <Boton etiqueta="Reintentar" icono="repeat" alPresionar={() => void retry()} />
      </View>
    </View>
  );
}
