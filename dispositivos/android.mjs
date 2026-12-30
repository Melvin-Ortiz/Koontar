// Chrome en un Android simulado: instala, abre desde el icono, enciende notificaciones y recibe una.
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const B = 'http://localhost:5999', F = '/tmp/fotos';
fs.mkdirSync(F, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 5e7 });
const sh = (x) => { try { return adb('shell', x).toString(); } catch (e) { return 'ERR ' + e.message.slice(0, 200); } };
const duerme = (n) => new Promise((r) => setTimeout(r, n));
let n = 0;
const foto = (x) => fs.writeFileSync(`${F}/android-${String(++n).padStart(2, '0')}-${x}.png`, adb('exec-out', 'screencap', '-p'));
const arbol = () => { sh('uiautomator dump /sdcard/u.xml'); return sh('cat /sdcard/u.xml'); };
const toca = async (re, veces = 4) => {
  for (let i = 0; i < veces; i++) {
    const x = arbol();
    for (const m of x.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g))
      if (re.test(m[1]) || re.test(m[2])) { sh(`input tap ${(+m[3] + +m[5]) / 2} ${(+m[4] + +m[6]) / 2}`); console.log('TOCA', re, m[1] || m[2]); await duerme(1800); return true; }
    await duerme(1200);
  }
  console.log('NO ESTA', re, [...arbol().matchAll(/(?:text|content-desc)="([^"]+)"/g)].map((m) => m[1]).slice(0, 60).join(' | '));
  return false;
};
console.log(sh('getprop ro.build.version.release'), sh('dumpsys package com.android.chrome | grep versionName'));
adb('reverse', 'tcp:5999', 'tcp:5999');
sh('settings put global window_animation_scale 0');
sh("echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line"); sh('am set-debug-app --persistent com.android.chrome');
sh(`am start -n com.android.chrome/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d ${B}/`); await duerme(9000); foto('chrome');
await toca(/^(Usar sin|Use without|Accept|Aceptar|No thanks|No, gracias|Got it|Entendido|Continue)/i, 2); await duerme(3000); foto('chrome2');
adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
const b = await chromium.connectOverCDP('http://localhost:9222'); const c = b.contexts()[0];
const p = c.pages().find((x) => x.url().startsWith(B)) ?? c.pages()[0];
console.log('PAGINA', p.url(), await p.evaluate(() => [navigator.userAgent, innerWidth, innerHeight, devicePixelRatio].join(' ')));
const s = await (await fetch(B + '/auth/v1/token')).json();
await p.evaluate((s) => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), s);
await p.goto(B + '/'); await duerme(6000); foto('inicio');
const d = await c.newCDPSession(p); console.log('INSTALABLE', JSON.stringify(await d.send('Page.getInstallabilityErrors').catch((e) => e.message)));
await p.goto(B + '/instalar'); await duerme(4000); foto('instalar'); console.log('PREGUNTA', await p.evaluate(() => !!window.koontarInstalar));
await toca(/^Instalar$/); await duerme(2500); foto('pregunta'); await toca(/^(Instalar|Install)$/); await duerme(14000); foto('instalada');
await p.goto(B + '/registrar'); await duerme(4000); await p.evaluate(() => { const i = [...document.querySelectorAll('input,textarea')].at(-1); i?.scrollIntoView(); i?.focus(); }); 
const caja = await p.evaluate(() => { const i = document.activeElement.getBoundingClientRect(); return [i.x + i.width / 2, i.y + i.height / 2]; }); await p.touchscreen.tap(...caja).catch((e) => console.log(e.message)); await duerme(2500); foto('teclado');
console.log('TECLADO', await p.evaluate(() => [innerHeight, visualViewport.height, document.getElementById('root').getBoundingClientRect().height].join(' '))); sh('input keyevent 4');
sh('input keyevent 3'); await duerme(1500); sh('input swipe 540 1700 540 500 200'); await duerme(2000); foto('cajon');
if (await toca(/^Koontar$/)) { await duerme(1000); foto('abriendo'); await duerme(7000); foto('app'); console.log('ACTIVIDAD', sh('dumpsys activity activities | grep -m3 ResumedActivity')); }
const q = c.pages().filter((x) => x.url().startsWith(B)).at(-1) ?? p; console.log('PAGINAS', c.pages().map((x) => x.url()).join(' '), await q.evaluate(() => matchMedia('(display-mode: standalone)').matches));
await q.goto(B + '/ajustes/avisos').catch(() => {}); await duerme(5000); foto('avisos'); await toca(/^Notificaciones$/); await duerme(1500); foto('permiso'); await toca(/^(Permitir|Allow)$/i, 3); await duerme(1000); await toca(/^(Permitir|Allow)$/i, 1); await duerme(6000); foto('encendidas');
console.log(await q.evaluate(async () => JSON.stringify([Notification.permission, (await (await navigator.serviceWorker.getRegistration('/avisos-sw'))?.getNotifications())?.map((n) => n.title)])));
sh('input keyevent 3'); await duerme(1000); console.log(execSync('node dispositivos/enviar.mjs').toString()); await duerme(12000); foto('llego'); sh('cmd statusbar expand-notifications'); await duerme(2500); foto('panel');
await toca(/Tu Visa corta/); await duerme(8000); foto('tras-tocar'); console.log('RUTA', c.pages().map((x) => x.url()).join(' '));
sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); await duerme(4000); foto('acostada');
await b.close().catch(() => {}); process.exit(0);
