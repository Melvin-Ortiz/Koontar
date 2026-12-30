// Firefox de verdad: abre, sin internet, y un aviso por el servicio de Mozilla.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
const B = 'http://localhost:5999', G = 'http://127.0.0.1:4455';
fs.mkdirSync('/tmp/fotos', { recursive: true });
const g = spawn('geckodriver', ['--port', '4455'], { stdio: 'ignore' });
const duerme = (n) => new Promise((r) => setTimeout(r, n)); await duerme(1500);
const w = async (m, r, b) => { const x = await (await fetch(G + r, { method: m, headers: b ? { 'content-type': 'application/json' } : undefined, body: b ? JSON.stringify(b) : undefined })).json(); if (x.value?.error) throw new Error(x.value.message); return x.value; };
try {
  const s = await w('POST', '/session', { capabilities: { alwaysMatch: { 'moz:firefoxOptions': { args: ['-width', '1200', '-height', '850'], prefs: { 'permissions.default.desktop-notification': 1, 'dom.push.enabled': true, 'dom.push.connection.enabled': true, 'dom.push.serverURL': 'wss://push.services.mozilla.com/', 'intl.accept_languages': 'es-DO, es' } } } } });
  const S = '/session/' + s.sessionId; console.log('firefox', s.capabilities.browserVersion);
  const ir = (u) => w('POST', S + '/url', { url: B + u }); const js = (f, ...a) => w('POST', S + '/execute/async', { script: `const cb=arguments[arguments.length-1];(${f})(...arguments).then(cb,e=>cb('ERR '+e.name+' '+e.message))`, args: a });
  const foto = async (n) => fs.writeFileSync(`/tmp/fotos/firefox-${n}.png`, Buffer.from(await w('GET', S + '/screenshot'), 'base64'));
  await ir('/'); await duerme(5000); await foto('inicio'); await ir('/instalar'); await duerme(2500); await foto('instalar');
  await ir('/ajustes/avisos'); await duerme(4000);
  const el = await w('POST', S + '/element', { using: 'css selector', value: '[role=switch][aria-label="Notificaciones"]' }).catch((e) => console.log('sin interruptor', e.message));
  if (el) await w('POST', `${S}/element/${Object.values(el)[0]}/click`, {});
  for (let i = 0; i < 20 && !(await (await fetch(B + '/__equipo')).json()).p_token?.includes('mozilla'); i++) await duerme(1000);
  await foto('avisos'); console.log('firefox permiso', await js('async()=>Notification.permission'));
  console.log(execFileSync('node', ['dispositivos/enviar.mjs']).toString()); await duerme(6000);
  console.log('firefox LLEGO', JSON.stringify(await js("async()=>(await (await navigator.serviceWorker.getRegistration('/avisos-sw')).getNotifications()).map(n=>[n.title,n.data&&n.data.ruta])")));
  await w('DELETE', S);
} catch (e) { console.log('firefox FALLO', e.message.slice(0, 400)); }
g.kill();
