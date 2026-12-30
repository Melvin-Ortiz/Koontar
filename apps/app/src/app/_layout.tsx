// Copyright © 2026 Quisoft One. Todos los derechos reservados.
import { QueryClientProvider } from '@tanstack/react-query';
import { DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { Platform, View } from 'react-native';

import { useVersionNueva } from '@/lib/appSinRed';
import { vigilarCola } from '@/lib/cola';
import { clienteConsultas } from '@/lib/consultas';
import { vigilarFallos } from '@/lib/fallos';
import { ProveedorSesion, useSesion } from '@/lib/sesion';
import { faltaConfiguracion } from '@/lib/supabase';
import { vigilarTeclado } from '@/lib/teclado';
import { Texto } from '@/ui/componentes';
import { PantallaFallo } from '@/ui/fallo';
import { ProveedorEmergente, useEmergente } from '@/ui/estructura';
import { Base } from '@/ui/base';
import { useFuentes } from '@/ui/fuentes';
import { ProveedorTema, useTema } from '@/ui/tema';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Navegador() {
  const { sesion, cargando } = useSesion();
  const fuentes = useFuentes();
  const t = useTema();
  useEffect(() => vigilarCola(), []);
  useEffect(() => vigilarFallos(), []);
  useEffect(() => vigilarTeclado(), []);
  // Sin esto, la navegación pone su gris claro detrás de cada pantalla, también en oscuro.
  const temaNavegacion = useMemo(
    () => ({
      ...DefaultTheme,
      dark: t.esquema === 'oscuro',
      colors: {
        primary: t.c.primario,
        background: t.c.fondo,
        card: t.c.superficie,
        text: t.c.texto,
        border: t.c.borde,
        notification: t.c.peligro,
      },
    }),
    [t],
  );
  if (cargando || !fuentes) return null;
  void SplashScreen.hideAsync().catch(() => {});
  const dentro = sesion !== null;
  return (
    <ThemeProvider value={temaNavegacion}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.c.fondo } }}>
        <Stack.Protected guard={!dentro}>
          <Stack.Screen name="entrar" />
        </Stack.Protected>
        <Stack.Protected guard={dentro}>
          <Stack.Screen name="(privado)" />
        </Stack.Protected>
        <Stack.Screen name="legal/[doc]" />
        <Stack.Screen name="instalar" />
      </Stack>
    </ThemeProvider>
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

function pintarNavegador(fondo: string, esquema: 'claro' | 'oscuro') {
  document.documentElement.style.backgroundColor = fondo;
  document.documentElement.style.setProperty('--fondo', fondo);
  document.documentElement.style.colorScheme = esquema === 'oscuro' ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fondo);
}

/** Cuando la versión nueva ya está en el equipo, se ofrece pasar a ella. */
function AvisoVersion() {
  const actualizar = useVersionNueva();
  const emergente = useEmergente();
  useEffect(() => {
    if (actualizar)
      emergente('Hay una versión nueva de Koontar', {
        accion: { etiqueta: 'Actualizar', alPresionar: actualizar },
      });
    // Solo cuando aparece: el aviso no vuelve a salir en cada pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!actualizar]);
  return null;
}

function BarraEstado() {
  const t = useTema();
  // En la web, la barra del navegador y lo que se ve al estirar la página siguen al tema.
  const { fondo } = t.c;
  const { esquema } = t;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    pintarNavegador(fondo, esquema);
  }, [fondo, esquema]);
  return <StatusBar style={t.esquema === 'oscuro' ? 'light' : 'dark'} />;
}

export default function Raiz() {
  return (
    <Base style={{ flex: 1 }}>
      <ProveedorTema>
        <QueryClientProvider client={clienteConsultas}>
          <ProveedorEmergente>
            <BarraEstado />
            <AvisoVersion />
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
    </Base>
  );
}

/** Si una pantalla falla, se ve una pantalla para reintentar, no un cierre. */
export const ErrorBoundary = PantallaFallo;
