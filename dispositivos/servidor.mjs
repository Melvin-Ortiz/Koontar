// Koontar con datos inventados y sin base: sirve la web exportada y responde lo grabado en
// respuestas.json. Solo para probar en teléfonos simulados.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const [, , DIST, PUERTO = '5999'] = process.argv;
const R = JSON.parse(fs.readFileSync(new URL('./respuestas.json', import.meta.url)));
const porRuta = new Map();
for (const [k, v] of Object.entries(R)) porRuta.set(k.split(' ').slice(0, 2).join(' ').split('?')[0], v);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-0000-0000-00000000000a', aud: 'authenticated', role: 'authenticated', email: 'ana@koontar.test', app_metadata: {}, user_metadata: { nombre: 'Ana' }, identities: [], created_at: '2026-01-01T00:00:00Z', email_confirmed_at: '2026-01-01T00:00:00Z' };
const sesion = () => {
  const exp = Math.floor(Date.now() / 1000) + 86400;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp, aud: 'authenticated', session_id: 'x' })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'r', user };
};
const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', webp: 'image/webp', json: 'application/json', ttf: 'font/ttf', woff2: 'font/woff2', ico: 'image/x-icon', webmanifest: 'application/manifest+json', jpg: 'image/jpeg', svg: 'image/svg+xml' };
const C = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const CAB = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url))).headers.find((h) => h.source === '/(.*)').headers.filter((h) => h.key !== 'Strict-Transport-Security').map((h) => [h.key, h.value.replace('; upgrade-insecure-requests', '')]));
let equipo = null;
const diario = (...x) => { console.log(...x); fs.appendFileSync('/tmp/diario.txt', x.join(' ') + '\n'); };
http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  const j = (n, o) => { r.writeHead(n, { ...C, 'content-type': 'application/json' }); r.end(typeof o === 'string' ? o : JSON.stringify(o)); };
  if (q.method === 'OPTIONS') return r.writeHead(204, C).end();
  let t = '';
  for await (const c of q) t += c;
  const p = u.pathname;
  if (p === '/__equipo') return j(200, equipo ?? {});
  if (p === '/__enviar') {
    const { execFile } = await import('node:child_process');
    return execFile('node', [new URL('./enviar.mjs', import.meta.url).pathname], (e, a, b) => { diario('ENVIAR', a, b, e?.message ?? ''); j(200, { a, b }); });
  }
  if (p === '/__diario') { diario('PAGINA', t); return j(200, {}); }
  if (p === '/auth/v1/settings') return j(200, { external: { google: false, apple: false, email: true } });
  if (p === '/auth/v1/token' || p === '/auth/v1/verify') return j(200, sesion());
  if (p === '/auth/v1/user') return j(200, user);
  if (p.startsWith('/auth/')) return j(200, {});
  if (p.startsWith('/rest/') || p.startsWith('/api/')) {
    if (p.endsWith('/registrar_dispositivo')) { equipo = JSON.parse(t); diario('EQUIPO', new URL(equipo.p_token).host); return j(200, 'null'); }
    if (p.endsWith('/llave_notificaciones')) return j(200, JSON.stringify(process.env.LLAVE || JSON.parse(R['POST /rest/v1/rpc/llave_notificaciones {}'] ?? 'null')));
    let v = R[`${q.method} ${p}${decodeURIComponent(u.search)} ${t}`] ?? porRuta.get(`${q.method} ${p}`) ?? (p.includes('/rpc/') ? 'null' : '[]');
    return j(200, v);
  }
  if (/arranque|apple-touch|manifest|avisos-sw|app-sw/.test(p)) diario('PIDE', new Date().toISOString().slice(14,23), p, (q.headers['user-agent'] ?? '').slice(0, 60));
  let f = path.join(DIST, path.normalize(p));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
  if (p === '/avisos-sw.js') {
    r.writeHead(200, { ...CAB, 'content-type': 'text/javascript', 'cache-control': 'no-cache' });
    return r.end(fs.readFileSync(f, 'utf8') + `
const dice=(x)=>fetch('/__diario',{method:'POST',body:'SW '+x}).catch(()=>{});
self.addEventListener('push',(e)=>e.waitUntil(dice('PUSH declarativo='+!!e.notification+' '+(e.data?e.data.text().slice(0,90):''))));
self.addEventListener('notificationclick',(e)=>e.waitUntil(dice('CLICK '+e.notification.title)));`);
  }
  if (p === '/tema.js') {
    // Entra solo: aquí no se prueba el correo. Y cuenta lo que pasa dentro de la app instalada.
    r.writeHead(200, { ...CAB, 'content-type': 'text/javascript', 'cache-control': 'no-cache' });
    return r.end(`try{if(!localStorage.getItem('sb-localhost-auth-token'))localStorage.setItem('sb-localhost-auth-token',${JSON.stringify(JSON.stringify(sesion()))})}catch(e){}
(function(){var di=function(x){try{fetch('/__diario',{method:'POST',body:location.pathname+location.search+' '+x}).catch(function(){})}catch(e){}};var est=function(q){var v=visualViewport;var r=document.getElementById('root');di(q+' ua='+navigator.userAgent.slice(13,60)+' instalada='+matchMedia('(display-mode: standalone)').matches+' push='+('PushManager' in window)+' permiso='+(window.Notification&&Notification.permission)+' ventana='+innerWidth+'x'+innerHeight+' vista='+Math.round(v.width)+'x'+Math.round(v.height)+'+'+Math.round(v.offsetTop)+' root='+(r&&Math.round(r.getBoundingClientRect().top)+'/'+Math.round(r.getBoundingClientRect().height))+' foco='+(document.activeElement&&document.activeElement.tagName))};
addEventListener('error',function(e){di('ERROR '+e.message)});addEventListener('unhandledrejection',function(e){di('RECHAZO '+(e.reason&&(e.reason.name+' '+e.reason.message)))});setTimeout(function(){est('ABRE')},3000);visualViewport.addEventListener('resize',function(){setTimeout(function(){est('CAMBIA')},700)});document.addEventListener('visibilitychange',function(){est('VISIBLE '+document.visibilityState)});})();
(function(){if(!window.PushManager)return;var di=function(x){fetch('/__diario',{method:'POST',body:x}).catch(function(){})};var P=PushManager.prototype,real=P.subscribe,ver=P.getSubscription,falsa=null;
P.subscribe=function(o){var yo=this;return real.call(yo,o).then(function(s){di('SUSCRITO '+new URL(s.endpoint).host);return s},function(e){di('SUSCRIBIR FALLA '+e.name+': '+e.message);falsa={endpoint:'https://web.push.apple.com/simulado',options:{},toJSON:function(){return{endpoint:this.endpoint,keys:{p256dh:'x',auth:'y'}}},unsubscribe:function(){falsa=null;return Promise.resolve(true)}};return falsa})};
P.getSubscription=function(){return falsa?Promise.resolve(falsa):ver.call(this)};
var S=ServiceWorkerRegistration.prototype,m=S.showNotification;S.showNotification=function(t,o){return m.call(this,t,o).then(function(){di('MOSTRADA '+t)},function(e){di('MOSTRAR FALLA '+e.name+': '+e.message)})};})();
` + fs.readFileSync(f, 'utf8'));
  }
  r.writeHead(200, { ...CAB, 'content-type': T[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-length': fs.statSync(f).size });
  r.on('close', () => /arranque|apple-touch/.test(p) && diario('CIERRA', new Date().toISOString().slice(14, 23), p, r.writableFinished));
  fs.createReadStream(f).pipe(r);
}).listen(+PUERTO, () => console.log('listo'));
