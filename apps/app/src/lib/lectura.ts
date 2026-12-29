// Las lecturas de la app pasan por aquí. Son las de TanStack Query con dos reglas de Koontar:
//
//  1. Si ya hay datos en pantalla y falla una actualización, los datos se quedan. Antes, un
//     tropiezo del servidor cambiaba la pantalla entera por un error.
//  2. Sin conexión y sin nada guardado, se dice "sin conexión". Antes se veía el esqueleto de
//     carga para siempre, porque la consulta queda en pausa y no falla.
//
// `isRefetchError` sigue diciendo que lo que se ve no se pudo actualizar.
import * as rq from '@tanstack/react-query';

type Resultado = {
  data: unknown;
  error: unknown;
  isError: boolean;
  isPending: boolean;
  isLoading: boolean;
  fetchStatus: rq.FetchStatus;
};

const SIN_CONEXION = new Error('Failed to fetch');

export function comoLectura<T extends Resultado>(q: T): T {
  return new Proxy(q, {
    get(r, campo) {
      if (r.data !== undefined) {
        if (campo === 'isError') return false;
        if (campo === 'status' && r.isError) return 'success';
      } else if (r.isPending && r.fetchStatus === 'paused') {
        if (campo === 'isPending' || campo === 'isLoading') return false;
        if (campo === 'isError') return true;
        if (campo === 'error') return SIN_CONEXION;
        if (campo === 'status') return 'error';
      }
      return Reflect.get(r, campo) as unknown;
    },
  });
}

export const useQuery = ((opciones: never) =>
  comoLectura(rq.useQuery(opciones) as Resultado)) as unknown as typeof rq.useQuery;

export const useInfiniteQuery = ((opciones: never) =>
  comoLectura(rq.useInfiniteQuery(opciones) as Resultado)) as unknown as typeof rq.useInfiniteQuery;
