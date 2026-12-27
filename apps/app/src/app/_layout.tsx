// Copyright © 2026 Quisoft One. Todos los derechos reservados.
import { QueryClientProvider } from '@tanstack/react-query';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { vigilarCola } from '@/lib/cola';
import { clienteConsultas } from '@/lib/consultas';
import { ProveedorSesion, useSesion } from '@/lib/sesion';
import { faltaConfiguracion } from '@/lib/supabase';
import { Texto } from '@/ui/componentes';
import { PantallaFallo } from '@/ui/fallo';
import { ProveedorEmergente } from '@/ui/estructura';
import { useFuentes } from '@/ui/fuentes';
import { ProveedorTema, useTema } from '@/ui/tema';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Navegador() {
  const { sesion, cargando } = useSesion();
  const fuentes = useFuentes();
  const t = useTema();
  useEffect(() => vigilarCola(), []);
  if (cargando || !fuentes) return null;
  void SplashScreen.hideAsync().catch(() => {});
  const dentro = sesion !== null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.fondo } }}>
      <Stack.Protected guard={!dentro}>
        <Stack.Screen name="entrar" />
      </Stack.Protected>
      <Stack.Protected guard={dentro}>
        <Stack.Screen name="(privado)" />
      </Stack.Protected>
      <Stack.Screen name="legal/[doc]" />
      <Stack.Screen name="sistema" />
    </Stack>
  );
}

function FaltaConfiguracion() {
  const t = useTema();
  void SplashScreen.hideAsync().catch(() => {});
  return (
    <View
      style={{
        flex: 1,
        padding: 32,
        gap: 12,
        justifyContent: 'center',
        backgroundColor: t.c.fondo,
      }}
    >
      <Texto rol="titulo">Falta configurar Koontar</Texto>
      <Texto tono="suave">
        Faltan estas variables: {faltaConfiguracion.join(', ')}. Revisa el archivo .env (ver
        .env.example).
      </Texto>
    </View>
  );
}

function BarraEstado() {
  const t = useTema();
  return <StatusBar style={t.esquema === 'oscuro' ? 'light' : 'dark'} />;
}

export default function Raiz() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ProveedorTema>
        <QueryClientProvider client={clienteConsultas}>
          <ProveedorEmergente>
            <BarraEstado />
            {faltaConfiguracion.length > 0 ? (
              <FaltaConfiguracion />
            ) : (
              <ProveedorSesion>
                <Navegador />
              </ProveedorSesion>
            )}
          </ProveedorEmergente>
        </QueryClientProvider>
      </ProveedorTema>
    </GestureHandlerRootView>
  );
}

/** Si una pantalla falla, se ve una pantalla para reintentar, no un cierre. */
export const ErrorBoundary = PantallaFallo;
