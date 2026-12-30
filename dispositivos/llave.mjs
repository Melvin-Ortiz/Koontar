// Llaves VAPID de un solo uso para esta corrida.
import fs from 'node:fs';
const b = (x) => Buffer.from(x).toString('base64url');
const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const l = { publica: b(await crypto.subtle.exportKey('raw', p.publicKey)), privada: (await crypto.subtle.exportKey('jwk', p.privateKey)).d };
fs.writeFileSync('/tmp/llave.json', JSON.stringify(l));
console.log(l.publica);
