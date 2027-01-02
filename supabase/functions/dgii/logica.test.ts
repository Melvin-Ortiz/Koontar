import { describe, expect, it, vi } from 'vitest';

import { atender, direccionSegura, leerPagina } from './logica';

const QR =
  'https://ecf.dgii.gov.do/ecf/ConsultaTimbre?RncEmisor=101555556&RncComprador=131444555&ENCF=E310000000918&FechaEmision=15-12-2026&MontoTotal=11339.80&FechaFirma=15-12-2026%2010:22:31&CodigoSeguridad=Zk8%2BQw';
const QR_FC =
  'https://fc.dgii.gov.do/eCF/ConsultaTimbreFC?RncEmisor=101555556&ENCF=E320000004871&MontoTotal=2159.40&CodigoSeguridad=aB3xYz';
const PAGINA = `<html><head><title>x</title></head><body><script>var Estado="no"</script>
<h3>Verificaci&oacute;n de e-NCF</h3><table>
<tr><th>RNC Emisor</th><td>101555556</td></tr>
<tr><th>Raz&oacute;n social emisor</th><td>COMERCIO DE PRUEBA &amp; HIJOS SRL</td></tr>
<tr><th>RNC Comprador</th><td></td></tr>
<tr><th>Razón social comprador</th><td> </td></tr>
<tr><th>e-NCF</th><td>E310000000918</td></tr>
<tr><th>Fecha de Emisión</th><td>15-12-2026</td></tr>
<tr><th>Total de ITBIS</th><td>1,729.80</td></tr>
<tr><th>Monto Total</th><td>11,339.8</td></tr>
<tr><th>Estado</th><td>Aceptado</td></tr></table></body></html>`;
const LLAVE = (role: string) => `Bearer x.${btoa(JSON.stringify({ role }))}.y`;
const pedido = (cuerpo: unknown, role = 'authenticated', method = 'POST') =>
  new Request('https://x.test/dgii', {
    method,
    headers: { authorization: LLAVE(role) },
    ...(method === 'POST' ? { body: JSON.stringify(cuerpo) } : {}),
  });

describe('a qué dirección se pregunta', () => {
  it('arma de nuevo las dos consultas de la DGII', () => {
    expect(direccionSegura(QR)).toBe(
      'https://ecf.dgii.gov.do/ecf/ConsultaTimbre?RncEmisor=101555556&RncComprador=131444555&ENCF=E310000000918&FechaEmision=15-12-2026&MontoTotal=11339.80&FechaFirma=15-12-2026%2010%3A22%3A31&CodigoSeguridad=Zk8%2BQw',
    );
    expect(direccionSegura(QR_FC)).toBe(QR_FC);
    // Un "+" sin codificar es parte del código, y en la fecha de firma es un espacio.
    expect(direccionSegura(QR.replace('%2BQw', '+Qw').replace('%20', '+'))).toBe(
      direccionSegura(QR),
    );
    expect(direccionSegura(QR.toLowerCase().replace('e310', 'E310'))).toContain('ConsultaTimbre?');
  });
  it('rechaza cualquier otra', () => {
    for (const malo of [
      'hola',
      QR.replace('https', 'http'),
      QR.replace('ecf.dgii.gov.do', 'ecf.dgii.gov.do.malo.test'),
      QR.replace('ecf.dgii.gov.do', 'otro.dgii.gov.do'),
      QR.replace('ecf.dgii.gov.do', 'x@127.0.0.1'),
      QR.replace('ecf.dgii.gov.do', 'ecf.dgii.gov.do:8080'),
      QR.replace('/ecf/ConsultaTimbre', '/ecf/../otra'),
      QR.replace('101555556', '1%20or%201'),
      QR.replace('CodigoSeguridad=Zk8%2BQw', ''),
    ])
      expect(direccionSegura(malo), malo).toBeNull();
  });
  it('lo que sobra en la dirección no pasa', () => {
    expect(direccionSegura(`${QR_FC}&url=https://malo.test#x`)).toBe(QR_FC);
  });
});

describe('la página de la DGII', () => {
  it('saca cada dato, y deja vacío lo que no trae', () => {
    expect(leerPagina(PAGINA)).toEqual({
      estado: 'Aceptado',
      aceptada: true,
      comercio: 'COMERCIO DE PRUEBA & HIJOS SRL',
      rnc: '101555556',
      comprador: null,
      ncf: 'E310000000918',
      fecha: '2026-12-15',
      itbis: '1729.80',
      total: '11339.80',
    });
  });
  it('también escrita en una lista, y rechazada', () => {
    const r = leerPagina(
      '<div><p>e-NCF: E320000004871</p><label>Monto Total:</label><span>RD$ 2,159</span><b>Estado</b> : <i>Rechazado</i></div>',
    );
    expect(r).toMatchObject({ aceptada: false, estado: 'Rechazado', total: '2159.00' });
  });
  it('sin los datos no inventa', () => {
    expect(leerPagina('<p>No fue encontrada la factura</p>')).toBeNull();
  });
});

describe('atender', () => {
  const pedir = (html = PAGINA, status = 200) =>
    vi.fn(async () => new Response(status === 200 ? html : null, { status })) as never;

  it('responde con lo que dice la DGII y no sigue a otra dirección', async () => {
    const p = pedir();
    const r = await atender(pedido({ qr: QR }), { pedir: p });
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect(await r.json()).toMatchObject({ timbre: { total: '11339.80', aceptada: true } });
    expect(p).toHaveBeenCalledWith(
      direccionSegura(QR),
      expect.objectContaining({ redirect: 'manual' }),
    );
  });
  it('exige una sesión, no basta la llave pública', async () => {
    const p = pedir();
    expect((await atender(pedido({ qr: QR }, 'anon'), { pedir: p })).status).toBe(401);
    expect(
      (await atender(new Request('https://x.test', { method: 'POST' }), { pedir: p })).status,
    ).toBe(401);
    expect(p).not.toHaveBeenCalled();
  });
  it('rechaza pedidos raros sin preguntar a nadie', async () => {
    const p = pedir();
    for (const c of [null, {}, { qr: 5 }, { qr: 'https://malo.test' }, { qr: 'x'.repeat(3000) }])
      expect((await atender(pedido(c), { pedir: p })).status).toBe(400);
    expect((await atender(pedido(null, 'authenticated', 'GET'), { pedir: p })).status).toBe(405);
    expect((await atender(pedido(null, 'authenticated', 'OPTIONS'), { pedir: p })).status).toBe(
      204,
    );
    expect(p).not.toHaveBeenCalled();
  });
  it('si la DGII falla, redirige o manda de más, lo dice', async () => {
    for (const p of [
      pedir('', 302),
      pedir('', 500),
      pedir('x'.repeat(400_000)),
      vi.fn(async () => Promise.reject(new Error('sin red'))) as never,
    ])
      expect((await atender(pedido({ qr: QR }), { pedir: p })).status).toBe(502);
  });
  it('una factura que la DGII no conoce', async () => {
    const r = await atender(pedido({ qr: QR }), { pedir: pedir('<p>No encontrada</p>') });
    expect(await r.json()).toEqual({ timbre: null });
  });
});
