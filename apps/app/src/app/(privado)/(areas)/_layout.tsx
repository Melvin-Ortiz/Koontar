import { router, Stack, useSegments } from 'expo-router';
import { Fragment, useEffect, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useAtenderNotificaciones } from '@/features/ajustes/notificaciones';
import { useTasaDelDia } from '@/features/ajustes/tasa';
import { prepararCompartir } from '@/features/anotar/compartido';
import { estaBloqueada } from '@/features/bloqueo/bloqueo';
import { Navegacion } from '@/features/navegacion/Navegacion';
import { BandaSinConexion } from '@/ui/estructura';
import { PantallaFallo } from '@/ui/fallo';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

/** Atajos de teclado en la web: N registra, A anota, / busca, G+I/M/P/T/A cambia de área. */
function useAtajos() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let g = false;
    const tecla = (e: KeyboardEvent) => {
      if (estaBloqueada()) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (g) {
        g = false;
        const destino = { i: '/', m: '/movimientos', p: '/plan', t: '/patrimonio', a: '/analisis' }[
          e.key.toLowerCase()
        ];
        if (destino) router.navigate(destino as never);
        return;
      }
      if (e.key === 'n' || e.key === 'N') router.navigate('/registrar' as never);
      else if (e.key === 'a' || e.key === 'A') router.navigate('/anotar' as never);
      else if (e.key === '/') {
        e.preventDefault();
        router.navigate({ pathname: '/movimientos', params: { buscar: '1' } } as never);
      } else if (e.key === 'g') g = true;
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
}

/**
 * Al esconder o mostrar los montos, cada pantalla abierta se dibuja otra vez. Las cifras que van
 * dentro de una frase ("RD$ 500 por día") no se enteraban solas y seguían a la vista al volver.
 * Apariencia, donde está el interruptor, no se redibuja: perdería el sitio donde vas.
 */
function Capa({ ruta, children }: { ruta: string; children: ReactNode }) {
  const { ocultarMontos } = usePreferencias();
  const clave = ruta !== 'ajustes/apariencia' && ocultarMontos ? 'ocultos' : 'visibles';
  return <Fragment key={clave}>{children}</Fragment>;
}

export default function Areas() {
  const t = useTema();
  const v = useVentana();
  const segmentos = useSegments() as string[];
  const actual = segmentos.filter((x) => !x.startsWith('(')).join('/') || 'index';
  useAtajos();
  useTasaDelDia();
  useAtenderNotificaciones();
  useEffect(prepararCompartir, []);
  // Una pila para todo (áreas y detalle) y la navegación fuera de ella: barra lateral o riel
  // en pantallas anchas, barra inferior en teléfono (solo en las cinco áreas).
  return (
    <View style={{ flex: 1, backgroundColor: t.c.fondo }}>
      <BandaSinConexion>
        <View style={{ flex: 1, flexDirection: v.amplia ? 'row' : 'column' }}>
          {v.amplia ? <Navegacion actual={actual} /> : null}
          <View style={{ flex: 1 }}>
            <Stack
              screenLayout={({ children, route }) => <Capa ruta={route.name}>{children}</Capa>}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: t.c.fondo },
                animation: Platform.OS === 'web' ? 'none' : 'default',
              }}
            />
          </View>
          {/* Flota: el contenido pasa por debajo y cada pantalla deja el espacio al final. */}
          {v.amplia ? null : <Navegacion actual={actual} />}
        </View>
      </BandaSinConexion>
    </View>
  );
}

export const ErrorBoundary = PantallaFallo;
