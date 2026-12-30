// Manda un aviso de verdad con el código de supabase/functions/notificar al equipo registrado.
import fs from 'node:fs';
import { atender } from '../supabase/functions/notificar/logica.ts';
const llaves = JSON.parse(fs.readFileSync('/tmp/llave.json'));
const e = await (await fetch('http://localhost:5999/__equipo')).json();
if (!e.p_token) { console.log('SIN EQUIPO'); process.exit(0); }
const [titulo, ruta] = [process.argv[2] ?? 'Tu Visa corta mañana', process.argv[3] ?? '/patrimonio'];
const r = await atender(new Request('http://x/', { method: 'POST', headers: { 'x-koontar-secreto': 'ab'.repeat(32) } }), {
  pedir: async (u, i) => { const x = await fetch(u, i); console.log('SERVICIO', new URL(u).host, x.status, (await x.clone().text()).slice(0, 200)); return x; },
  rpc: async (f) => f === 'preparar_envio' ? llaves : f === 'tomar_notificaciones' ? [{ token: e.p_token, plataforma: 'web', llaves: e.p_llaves, avisos: [{ id: '1', titulo, cuerpo: 'Para no pagar intereses: RD$ 26,251.', ruta }] }] : null,
});
console.log('ENVIO', r.status, await r.text());
