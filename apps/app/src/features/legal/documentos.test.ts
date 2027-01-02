import { describe, expect, it } from 'vitest';

import { DOCUMENTOS } from './documentos';

describe('documentos legales', () => {
  // La ley pide decir qué clase de proveedor recibe los datos, no su marca.
  it('no nombran con qué está hecha la app', () => {
    expect(JSON.stringify(DOCUMENTOS)).not.toMatch(
      /supabase|vercel|cloudflare|resend|postgres|expo\b/i,
    );
  });

  it('dicen dónde se guardan los datos y que salen del país', () => {
    const donde = DOCUMENTOS.privacidad!.secciones.find((s) => s.titulo === 'Dónde se guardan')!;
    expect(donde.texto).toContain('Estados Unidos');
    expect(donde.texto).toContain('transferencia internacional');
  });
});
