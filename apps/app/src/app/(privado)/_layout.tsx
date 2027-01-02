import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Slot } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { Bloqueo } from '@/features/bloqueo/Bloqueo';
import { PedirAceptacion } from '@/features/legal/PedirAceptacion';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { clienteConsultas } from '@/lib/consultas';
import { ProveedorEspacio, usePerfilYEspacio } from '@/lib/espacio';
import { opcionesDeGuardado } from '@/lib/guardado';
import { useSesion } from '@/lib/sesion';
import { Cargando } from '@/ui/componentes';
import { EstadoError } from '@/ui/estructura';
import { PantallaFallo } from '@/ui/fallo';
import { useTema } from '@/ui/tema';

/** Lo de una persona, con lo último que vio guardado en este equipo para abrir sin internet. */
export default function Privado() {
  const usuario = useSesion().sesion?.user.id;
  const opciones = useMemo(() => (usuario ? opcionesDeGuardado(usuario) : null), [usuario]);
  if (!opciones) return null;
  return (
    <PersistQueryClientProvider key={usuario} client={clienteConsultas} persistOptions={opciones}>
      <Bloqueo>
        <PedirAceptacion usuario={usuario ?? ''}>
          <Dentro />
        </PedirAceptacion>
      </Bloqueo>
    </PersistQueryClientProvider>
  );
}

function Dentro() {
  const t = useTema();
  const q = usePerfilYEspacio();
  if (q.isPending) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: t.c.fondo }}>
        <Cargando etiqueta="Abriendo tus finanzas" />
      </View>
    );
  }
  if (q.isError) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: t.c.fondo }}>
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </View>
    );
  }
  const { perfil, espacio } = q.data;
  if (!perfil || !espacio) return <Onboarding />;
  return (
    <ProveedorEspacio perfil={perfil} espacio={espacio}>
      <Slot />
    </ProveedorEspacio>
  );
}

export const ErrorBoundary = PantallaFallo;
