import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';

import { Navegacion } from '@/features/navegacion/Navegacion';
import { BandaSinConexion } from '@/ui/estructura';
import { PantallaFallo } from '@/ui/fallo';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

/** Atajos de teclado en la web: N registra, / busca, G+I/M/P/T/A cambia de área. */
function useAtajos() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let g = false;
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (g) {
        g = false;
        const destino = { i: '/', m: '/movimientos', p: '/plan', t: '/patrimonio', a: '/analisis' }[e.key.toLowerCase()];
        if (destino) router.navigate(destino as never);
        return;
      }
      if (e.key === 'n' || e.key === 'N') router.navigate('/registrar' as never);
      else if (e.key === '/') {
        e.preventDefault();
        router.navigate({ pathname: '/movimientos', params: { buscar: '1' } } as never);
      } else if (e.key === 'g') g = true;
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
}

export default function Areas() {
  const t = useTema();
  const v = useVentana();
  useAtajos();
  return (
    <View style={{ flex: 1, backgroundColor: t.c.fondo }}>
      <BandaSinConexion />
      <Tabs
        backBehavior="history"
        tabBar={(props) => <Navegacion {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: v.amplia ? 'left' : 'bottom',
          sceneStyle: { backgroundColor: t.c.fondo },
          animation: 'none',
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
        <Tabs.Screen name="movimientos" options={{ title: 'Movimientos' }} />
        <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
        <Tabs.Screen name="patrimonio" options={{ title: 'Patrimonio' }} />
        <Tabs.Screen name="analisis" options={{ title: 'Análisis' }} />
      </Tabs>
    </View>
  );
}

export const ErrorBoundary = PantallaFallo;
