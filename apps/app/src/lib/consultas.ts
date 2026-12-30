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
  mutationCache: new MutationCache({
    onError: (e) => anotarInesperado(e),
    // Con otra escritura en camino se espera a la última: leer antes borraría de la pantalla lo
    // que esa ya mostró.
    onSettled: () => {
      if (clienteConsultas.isMutating() <= 1) releerTodo();
    },
  }),
  defaultOptions: {
    queries: { retry: debeReintentar, retryDelay: esperaReintento, staleTime: 30_000 },
    // Sin red se intenta igual y falla en el acto: en pausa, el botón se quedaba cargando y al
    // cerrar la app no quedaba nada. Lo que se anota pasa por la cola (cola.ts).
    mutations: { retry: false, networkMode: 'always' },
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

/** Catálogos que nadie cambia desde la app, y la tasa que se busca fuera una vez al día. */
const FIJAS = new Set(['monedas', 'paises', 'instituciones', 'fiscales', 'tasa-del-dia']);
const releer = () =>
  void clienteConsultas.invalidateQueries({ predicate: (q) => !FIJAS.has(String(q.queryKey[0])) });

const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('koontar');
if (canal) canal.onmessage = releer;

/**
 * Después de escribir cualquier cosa se vuelve a leer todo lo que está a la vista, aquí y en las
 * otras pestañas. Antes cada escritura decía qué pantallas tocaba, y la que se olvidaba seguía
 * enseñando la cifra vieja.
 */
export function releerTodo() {
  releer();
  canal?.postMessage('cambio');
}
