// Lo último que se vio, guardado en el equipo: Koontar abre sin internet con tus cifras y se
// puede anotar. Es de una sola persona y se borra al cerrar la sesión.
import type { Query } from '@tanstack/react-query';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

import { clienteConsultas } from './consultas';
import { deposito } from './deposito';
import { desempacar, empacar } from './empacar';
import versiones from './versiones.json';

/** Lo que hace falta para mirar y anotar sin red. Lo demás se vuelve a pedir. */
const SE_GUARDAN = new Set([
  'perfil',
  'espacio',
  'inicio',
  'cuentas',
  'saldos',
  'categorias',
  'etiquetas',
  'favoritos',
  'movimientos',
  'resumen',
  'serie',
  'presupuesto',
  'metas',
  'sanes',
  'eventos',
  'patrimonio',
  'indicadores',
  'recurrentes',
  'tasas',
  'viajes',
  'avisos',
  'monedas',
  'instituciones',
]);

/** Un mes: quien pasa días sin internet tiene que seguir viendo sus cuentas para anotar. */
export const DIAS_GUARDADO = 30;
const VIDA = DIAS_GUARDADO * 24 * 60 * 60_000;
/** Las búsquedas con filtros de Movimientos no se guardan: solo las últimas listas. */
const MAXIMO_LISTAS = 6;

// Lo que se guarda tiene que seguir en memoria: TanStack lo quita a los 5 minutos de no usarse.
// Sin plazo y no un mes: un temporizador de más de 24 días se dispara en el acto y lo borra.
for (const k of SE_GUARDAN) clienteConsultas.setQueryDefaults([k], { gcTime: Infinity });

export function seGuarda(q: Query): boolean {
  const k = q.queryKey[0];
  if (q.state.status !== 'success' || typeof k !== 'string' || !SE_GUARDAN.has(k)) return false;
  // Lo último usado ordena Registrar: no compite por sitio con las listas.
  if (k !== 'movimientos' || q.queryKey[2] === 'ultimos') return true;
  const listas = clienteConsultas
    .getQueryCache()
    .findAll({ queryKey: ['movimientos'] })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  return listas.indexOf(q) < MAXIMO_LISTAS;
}

/** Guarda como mucho una vez cada segundo y medio: escribir de más gasta batería. */
const ESPERA = 1500;

let turno: ReturnType<typeof setTimeout> | null = null;
let ultimo: PersistedClient | null = null;

/** Borra lo guardado y lo que estaba por guardarse: al salir no queda nada en el equipo. */
export async function borrarLecturas(): Promise<void> {
  if (turno) clearTimeout(turno);
  turno = null;
  ultimo = null;
  await deposito.vaciar().catch(() => {});
}

export function guardadoDe(usuario: string): Persister {
  return {
    persistClient: (cliente) => {
      ultimo = cliente;
      turno ??= setTimeout(() => {
        turno = null;
        if (ultimo) void deposito.poner(usuario, empacar(ultimo)).catch(() => {});
      }, ESPERA);
    },
    restoreClient: async () => {
      try {
        const x = await deposito.leer(usuario);
        return x ? desempacar<PersistedClient>(x) : undefined;
      } catch {
        return undefined;
      }
    },
    removeClient: borrarLecturas,
  };
}

export const opcionesDeGuardado = (usuario: string) => ({
  persister: guardadoDe(usuario),
  maxAge: VIDA,
  // Con otra versión de la app, los datos pueden tener otra forma: se empieza de nuevo.
  buster: versiones[0]?.id ?? '0',
  dehydrateOptions: { shouldDehydrateQuery: seGuarda, shouldDehydrateMutation: () => false },
});
