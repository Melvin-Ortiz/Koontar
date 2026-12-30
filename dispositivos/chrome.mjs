// Chrome y Edge de verdad: si se puede instalar, y un aviso que sale y llega por el servicio de Google.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const B = 'http://localhost:5999';
fs.mkdirSync('/tmp/fotos', { recursive: true });
const s = await (await fetch(B + '/auth/v1/token')).json();
for (const canal of ['chrome', 'msedge']) {
  try {
    const c = await chromium.launchPersistentContext('/tmp/perfil-' + canal, { channel: canal, headless: false, viewport: { width: 1200, height: 800 }, ignoreDefaultArgs: ['--disable-field-trial-config', '--disable-client-side-phishing-detection', '--disable-component-extensions-with-background-pages', '--use-mock-keychain', '--password-store=basic', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--disable-extensions'] });
    await c.grantPermissions(['notifications'], { origin: B });
    await c.addInitScript((s) => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), s);
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && console.log(canal, 'CONSOLA', m.text().slice(0, 200))); p.on('pageerror', (e) => console.log(canal, 'ERROR', e.message));
    await p.goto(B + '/', { waitUntil: 'networkidle' });
    await p.waitForTimeout(3000);
    const d = await c.newCDPSession(p);
    console.log(canal, c.browser()?.version() ?? '', 'INSTALABLE', JSON.stringify(await d.send('Page.getInstallabilityErrors')), 'MANIFIESTO', JSON.stringify((await d.send('Page.getAppManifest')).errors));
    console.log(canal, 'PREGUNTA', await p.evaluate(() => !!window.koontarInstalar));
    await p.goto(B + '/instalar', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    await p.screenshot({ path: `/tmp/fotos/${canal}-instalar.png` });
    await p.goto(B + '/ajustes/avisos', { waitUntil: 'networkidle' });
    await p.getByRole('switch', { name: /^Notificaciones/ }).click(); for (let i = 0; i < 25 && !(await (await fetch(B + '/__equipo')).json()).p_token; i++) await p.waitForTimeout(1500);
    console.log(canal, 'DIRECTO', await p.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistration('/avisos-sw'); const s = await r.pushManager.getSubscription(); return s ? new URL(s.endpoint).host : 'sin suscripcion ' + Notification.permission; } catch (e) { return e.name + ' ' + e.message; } }));
    await p.screenshot({ path: `/tmp/fotos/${canal}-avisos.png` });
    const ver = () => p.evaluate(async () => (await (await navigator.serviceWorker.getRegistration('/avisos-sw'))?.getNotifications())?.map((n) => [n.title, n.body, n.data?.ruta]));
    console.log(canal, 'ANTES', JSON.stringify(await ver()));
    console.log(execFileSync('node', ['dispositivos/enviar.mjs']).toString());
    await p.waitForTimeout(8000);
    console.log(canal, 'DESPUES', JSON.stringify(await ver()));
    await c.close();
  } catch (e) { console.log(canal, 'FALLO', e.message.slice(0, 600)); }
}
