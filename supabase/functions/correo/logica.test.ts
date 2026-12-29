import { describe, expect, it } from 'vitest';

import { atender, firmar, textoDe, tokensDe, type Entorno } from './logica';

const SECRETO = `whsec_${btoa('secreto-de-prueba-nada-mas')}`;
const T = 1_798_500_000;
const TOKEN = 'abcdefghjk23456789mn';

function armar(correo: Record<string, unknown>, estado = 200) {
  const guardados: unknown[] = [];
  const e: Entorno = {
    secreto: SECRETO,
    llaveResend: 're_demo',
    pedir: (async () => new Response(JSON.stringify(correo), { status: estado })) as typeof fetch,
    guardar: async (c) => {
      guardados.push(c);
      return 'guardado';
    },
    ahora: () => T * 1000,
  };
  return { e, guardados };
}
async function pedido(cuerpo: string, x: { firma?: string; t?: number } = {}) {
  const t = String(x.t ?? T);
  return new Request('https://demo.test/correo', {
    method: 'POST',
    body: cuerpo,
    headers: {
      'svix-id': 'msg_1',
      'svix-timestamp': t,
      'svix-signature': x.firma ?? `v1,${await firmar(SECRETO, 'msg_1', t, cuerpo)}`,
    },
  });
}
const EVENTO = JSON.stringify({
  type: 'email.received',
  data: { email_id: '56761188-7520-42d8-8898-ff6fc54ce618' },
});

describe('correo del banco', () => {
  it('con la firma buena, guarda el texto del correo', async () => {
    const { e, guardados } = armar({
      from: 'Banco <avisos@banco.test>',
      to: ['persona@correo.test'],
      received_for: [`${TOKEN}@avisos.koontar.test`],
      subject: 'Consumo',
      html: '<style>td{}</style><table><tr><td>Monto</td><td>RD$ 450.00</td></tr></table>',
    });
    const r = await atender(await pedido(EVENTO), e);
    expect(await r.json()).toEqual({ que: 'guardado' });
    expect(guardados).toEqual([
      {
        token: TOKEN,
        de: 'Banco <avisos@banco.test>',
        asunto: 'Consumo',
        texto: 'Monto | RD$ 450.00',
      },
    ]);
  });

  it('sin firma, con una mala o vieja, no pasa', async () => {
    const { e, guardados } = armar({});
    expect((await atender(await pedido(EVENTO, { firma: 'v1,AAAA' }), e)).status).toBe(401);
    expect((await atender(await pedido(EVENTO, { t: T - 600 }), e)).status).toBe(401);
    expect(
      (await atender(new Request('https://demo.test', { method: 'POST', body: EVENTO }), e)).status,
    ).toBe(401);
    expect(guardados).toHaveLength(0);
  });

  it('otros eventos y direcciones desconocidas se dejan pasar sin guardar', async () => {
    const { e, guardados } = armar({ to: ['hola@koontar.test'] });
    const otro = JSON.stringify({ type: 'email.sent', data: {} });
    expect(await (await atender(await pedido(otro), e)).json()).toEqual({ que: 'otro_evento' });
    expect(await (await atender(await pedido(EVENTO), e)).json()).toEqual({ que: 'sin_buzon' });
    expect(guardados).toHaveLength(0);
  });

  it('si Resend no entrega el contenido, pide que lo intente otra vez', async () => {
    const { e } = armar({}, 500);
    expect((await atender(await pedido(EVENTO), e)).status).toBe(502);
  });

  it('saca la dirección y el texto', () => {
    expect(tokensDe([`Koontar <${TOKEN}@x.test>`, 'otro@x.test', null])).toEqual([TOKEN]);
    expect(textoDe('<p>Transacci&oacute;n&nbsp;aprobada</p><br><p>5 &lt; 6</p>', null)).toBe(
      'Transacción aprobada\n5 < 6',
    );
    expect(textoDe(null, ' hola ')).toBe('hola');
  });
});
