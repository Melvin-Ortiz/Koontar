import { useState, type ReactNode } from 'react';
import { Modal, Platform, View } from 'react-native';

import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';

import { useBloqueo, useVigilarBloqueo } from './bloqueo';
import { PantallaBloqueo } from './PantallaBloqueo';

/**
 * Lo que hay detrás del bloqueo. Si la app abre bloqueada, nada de lo tuyo llega a dibujarse.
 * Si se bloquea a mitad, en la web queda escondido y no se pierde lo que estabas escribiendo.
 */
export function Bloqueo({ children }: { children: ReactNode }) {
  const t = useTema();
  const { puesto, bloqueada, tapada } = useBloqueo();
  useVigilarBloqueo(puesto);
  if (Platform.OS !== 'web') {
    if (bloqueada) return <PantallaBloqueo />;
    return (
      <View style={{ flex: 1 }}>
        {children}
        {tapada ? (
          <View
            style={{
              position: 'absolute',
              inset: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: t.c.fondo,
            }}
          >
            <Marca tamano={40} />
          </View>
        ) : null}
      </View>
    );
  }
  return <EnWeb bloqueada={bloqueada}>{children}</EnWeb>;
}

function EnWeb({ bloqueada, children }: { bloqueada: boolean; children: ReactNode }) {
  const [abrio, setAbrio] = useState(!bloqueada);
  if (!abrio && !bloqueada) setAbrio(true);
  return (
    <>
      {abrio ? <View style={bloqueada ? { display: 'none' } : { flex: 1 }}>{children}</View> : null}
      {/* Ventana aparte: queda por encima de cualquier hoja que estuviera abierta. */}
      <Modal visible={bloqueada} transparent={false} animationType="none">
        {bloqueada ? <PantallaBloqueo /> : null}
      </Modal>
    </>
  );
}
