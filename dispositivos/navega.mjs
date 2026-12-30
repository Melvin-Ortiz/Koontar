import { webkit, firefox, devices } from 'playwright'; import fs from 'node:fs';
const B='http://localhost:5999'; fs.mkdirSync('/tmp/fotos',{recursive:true}); let mal=0;
const uno=async ([n,m,o])=>{
  const b=await m.launch(); const c=await b.newContext({...o,locale:'es-DO',timezoneId:'America/Santo_Domingo',serviceWorkers:'block'}); const p=await c.newPage(); p.setDefaultTimeout(9000);
  const err=[]; p.on('pageerror',e=>err.push(e.message.slice(0,160)));
  const ok=(q,x,y)=>{ if(x!==y)mal++; console.log(n,x===y?'OK ':'MAL',q,JSON.stringify(x)); };
  const esc=async(q,t)=>{ const l=p.getByRole('textbox',{name:q}).first(); await l.click(); await l.fill(''); await l.pressSequentially(t,{delay:15}); return l.inputValue(); };
  try {
    await p.goto(B+'/herramientas/sueldo',{waitUntil:'networkidle'}); ok('letras',await esc(/^Sueldo bruto/,'65abc000'),'65,000'); ok('decimales',await esc(/^Sueldo bruto/,'1234567.899'),'1,234,567.89');
    const l=p.getByRole('textbox',{name:/^Sueldo bruto/}).first(); await l.fill('123456'); await l.evaluate(e=>e.setSelectionRange(3,3)); await l.press('9'); ok('en medio',await l.inputValue(),'1,239,456'); ok('cursor',await l.evaluate(e=>e.selectionStart),5);
    await p.goto(B+'/san/nuevo',{waitUntil:'networkidle'}); ok('titulo con acento',await esc(/^Nombre del SAN/,'SAN de los Núñez'),'SAN de los Núñez'); ok('cuota',await esc(/^Cuánto es cada cuota/,'5000'),'5,000'); await p.getByText('La primera',{exact:true}).click(); await p.screenshot({path:`/tmp/fotos/${n}_san.png`});
    for (const [q,r] of [['inicio','/'],['analisis','/analisis'],['patrimonio','/patrimonio'],['plan','/plan'],['monedas','/monedas'],['salud','/salud']]) { await p.goto(B+r,{waitUntil:'networkidle'}); await p.setViewportSize({width:390,height:1500}); await p.waitForTimeout(1500); await p.screenshot({path:`/tmp/fotos/${n}_${q}.png`,scale:'css'}); await p.setViewportSize({width:390,height:844}); }
  } catch(e) { mal++; console.log(n,'FALLO',e.message.slice(0,300)); }
  console.log(n,'errores',JSON.stringify(err.slice(0,4))); await b.close();
};
await Promise.all([['webkit',webkit,devices['iPhone 13']],['firefox',firefox,{viewport:{width:390,height:844}}]].map(uno));
console.log('mal',mal); process.exit(mal?1:0);
