import { SERVIDOR_CAIDO } from '@koontar/core';

/**
 * fetch con tiempo máximo: una petición colgada nunca deja la pantalla cargando para siempre.
 * Un 502, 503 o 504 lo da la puerta, sin explicar nada: se convierte en un error que se entiende
 * y se puede reintentar.
 */
export function conTiempo(f: typeof fetch, ms = 15_000): typeof fetch {
  return async (input, init) => {
    const ctl = new AbortController();
    const externo = init?.signal;
    const abortar = () => ctl.abort();
    externo?.addEventListener('abort', abortar);
    const t = setTimeout(abortar, ms);
    try {
      const r = await f(input, { ...init, signal: ctl.signal });
      if (r.status >= 502 && r.status <= 504) throw new Error(SERVIDOR_CAIDO);
      return r;
    } catch (e) {
      if (ctl.signal.aborted && !externo?.aborted) throw new Error('timeout');
      throw e;
    } finally {
      clearTimeout(t);
      externo?.removeEventListener('abort', abortar);
    }
  };
}
