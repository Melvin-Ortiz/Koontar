/** fetch con tiempo máximo: una petición colgada nunca deja la pantalla cargando para siempre. */
export function conTiempo(f: typeof fetch, ms = 15_000): typeof fetch {
  return async (input, init) => {
    const ctl = new AbortController();
    const externo = init?.signal;
    const abortar = () => ctl.abort();
    externo?.addEventListener('abort', abortar);
    const t = setTimeout(abortar, ms);
    try {
      return await f(input, { ...init, signal: ctl.signal });
    } catch (e) {
      if (ctl.signal.aborted && !externo?.aborted) throw new Error('timeout');
      throw e;
    } finally {
      clearTimeout(t);
      externo?.removeEventListener('abort', abortar);
    }
  };
}
