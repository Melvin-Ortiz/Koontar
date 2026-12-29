const UUID = /[0-9a-f]{8}-[0-9a-f-]{27,}/gi;

/** El mensaje técnico sin nada que pueda ser de alguien: textos entre comillas, correos, cifras. */
export function limpiarFallo(error: unknown): string {
  const e = error as { name?: unknown; message?: unknown } | null | undefined;
  const crudo =
    e && typeof e === 'object'
      ? `${String(e.name ?? 'Error')}: ${String(e.message ?? '')}`
      : String(error ?? '');
  return crudo
    .replace(/"[^"]*"|'[^']*'|`[^`]*`|«[^»]*»/g, '…')
    .replace(/\S+@\S+/g, '…')
    .replace(UUID, '…')
    .replace(/\d[\d.,]*/g, '0')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/** "/cuenta/9419727a-…" → "/cuenta/…": la pantalla, no cuál cuenta. */
export const pantallaSinDatos = (ruta: string) =>
  ruta.replace(UUID, '…').replace(/\d+/g, '0').slice(0, 80);
