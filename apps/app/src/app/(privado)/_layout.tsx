import { Slot } from 'expo-router';
import { View } from 'react-native';

import { Onboarding } from '@/features/onboarding/Onboarding';
import { ProveedorEspacio, usePerfilYEspacio } from '@/lib/espacio';
import { Cargando } from '@/ui/componentes';
import { EstadoError } from '@/ui/estructura';
import { PantallaFallo } from '@/ui/fallo';
import { useTema } from '@/ui/tema';

export default function Privado() {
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
