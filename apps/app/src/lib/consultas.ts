import { MutationCache, QueryCache, QueryClient, focusManager } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { anotarInesperado } from './fallos';
import { conectarRed, debeReintentar, esperaReintento } from './red';

if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
}
conectarRed();

export const clienteConsultas = new QueryClient({
  // Un error que la app no sabe explicar es un fallo suyo: se cuenta para arreglarlo.
  queryCache: new QueryCache({ onError: (e) => anotarInesperado(e) }),
  mutationCache: new MutationCache({ onError: (e) => anotarInesperado(e) }),
  defaultOptions: {
    queries: { retry: debeReintentar, retryDelay: esperaReintento, staleTime: 30_000 },
    mutations: { retry: false },
  },
});

/** Claves de consulta, una por lectura del servidor. */
export const claves = {
  perfil: (u: string) => ['perfil', u] as const,
  espacio: (e: string) => ['espacio', e] as const,
  inicio: (e: string) => ['inicio', e] as const,
  cuentas: (e: string) => ['cuentas', e] as const,
  saldos: (e: string) => ['saldos', e] as const,
  categorias: (e: string) => ['categorias', e] as const,
  etiquetas: (e: string) => ['etiquetas', e] as const,
  favoritos: (e: string) => ['favoritos', e] as const,
  movimientos: (e: string, filtros: unknown) => ['movimientos', e, filtros] as const,
  movimiento: (id: string) => ['movimiento', id] as const,
  resumen: (e: string, desde: string, hasta: string) => ['resumen', e, desde, hasta] as const,
  serie: (e: string, meses: number) => ['serie', e, meses] as const,
  presupuesto: (e: string, periodo: string) => ['presupuesto', e, periodo] as const,
  metas: (e: string) => ['metas', e] as const,
  sanes: (e: string) => ['sanes', e] as const,
  san: (id: string) => ['san', id] as const,
  tarjeta: (id: string) => ['tarjeta', id] as const,
  eventos: (e: string, desde: string, hasta: string) => ['eventos', e, desde, hasta] as const,
  patrimonio: (e: string, meses: number) => ['patrimonio', e, meses] as const,
  indicadores: (e: string) => ['indicadores', e] as const,
  avisos: (e: string) => ['avisos', e] as const,
  recurrentes: (e: string) => ['recurrentes', e] as const,
  tasas: (e: string) => ['tasas', e] as const,
  fiscales: (pais: string, anio: number) => ['fiscales', pais, anio] as const,
  instituciones: (pais: string) => ['instituciones', pais] as const,
  viajes: (e: string, id?: string) => ['viajes', e, id ?? 'todos'] as const,
  monedas: ['monedas'] as const,
  paises: ['paises'] as const,
};

/** Tras escribir dinero, todo lo que lo muestra se vuelve a leer. */
export function invalidarDinero(espacio: string) {
  for (const k of [
    'inicio',
    'saldos',
    'movimientos',
    'resumen',
    'serie',
    'presupuesto',
    'metas',
    'eventos',
    'patrimonio',
    'indicadores',
    'tarjeta',
    'sanes',
    'san',
    'viajes',
    'movimiento',
  ]) {
    void clienteConsultas.invalidateQueries({ queryKey: [k] });
  }
  void espacio;
}
