# Lanzamiento de Koontar

Qué falta para abrirla al público, en orden. Cada paso dice quién lo hace. Ninguna clave se
escribe en el chat ni en el repositorio. Estado al 29 de diciembre de 2026.

## 1. Abrir la web

| Paso                                                                          | Quién   | Guía                                         |
| ----------------------------------------------------------------------------- | ------- | -------------------------------------------- |
| Comprar `koontar.com` en Vercel (US$11.90 al año)                             | Melvin  | [correo-y-dominio.md](correo-y-dominio.md) 1 |
| Conectarlo a la app                                                           | Técnico | 2                                            |
| Crear la cuenta de Resend y pegar su clave en Supabase                        | Melvin  | 3 y 4                                        |
| Poner los siete correos en español. Supabase no deja antes de tener Resend    | Técnico | 5                                            |
| Direcciones de la app en Supabase                                             | Técnico | 6                                            |
| Endurecer las contraseñas en Supabase                                         | Técnico | Abajo                                        |
| Pasar Supabase a Pro (US$25 al mes)                                           | Melvin  | [decisiones.md](decisiones.md) 20            |
| Vercel Pro (US$20 al mes) o mudar la web a Cloudflare (gratis)                | Melvin  | [decisiones.md](decisiones.md) 20            |
| Que `soporte@koontar.com` reciba                                              | Melvin  | 7                                            |
| Cambiar el dominio en `apps/app/public/index.html` y en `notificar/logica.ts` | Técnico | Buscar `koontar.vercel.app`                  |
| Revisar términos y privacidad con un abogado dominicano                       | Melvin  | `apps/app/src/features/legal/documentos.ts`  |
| Probarla con cuentas nuevas en teléfonos de verdad                            | Los dos | 8                                            |

Hasta el paso de los correos, crear una cuenta casi nunca funciona: Supabase manda muy pocos
correos por hora y suelen caer en spam.

Contraseñas, en Authentication > Sign In / Providers > Email: mínimo 8, con letras y números, y
«Secure password change» encendido. La app ya pide lo mismo y ya sabe pedir el código. Con Pro,
encender también «Prevent use of leaked passwords».

Para el abogado: Koontar guarda nombres de otras personas (Me deben, SAN), los datos viven en
Estados Unidos y la tasa del Banco Central pide permiso para uso comercial. Falta decidir la
dirección postal, el RNC y la razón social que van en los textos.

## 2. Encender las notificaciones

Una sola vez, con el proyecto de Supabase abierto:

1. Aplicar `supabase/migrations/20270114000000_notificaciones.sql`.
2. Publicar la función: `supabase functions deploy notificar --no-verify-jwt`, o crearla en el
   panel con los dos archivos de `supabase/functions/notificar` y «Verify JWT» apagado.
3. En el editor SQL: `select public.encender_notificaciones('https://<proyecto>.supabase.co');`
4. A los pocos segundos `select publica is not null from public.envio_notificaciones;` da `true`.

No lleva claves: se crean solas. Hasta el paso 3 la app no muestra la opción. Para apagarlas:
`delete from public.envio_notificaciones;`. Al volver a encender cambian las llaves: cada equipo
se registra otra vez solo, cuando su dueño abre Koontar.

La función `dgii` se publica con «Verify JWT» encendido: `supabase functions deploy dgii`, o en el panel
con los dos archivos de `supabase/functions/dgii`. Sin ella las facturas se leen igual, sin confirmar.

Si cambia `supabase/functions/notificar`, se publica la web primero y la función después: el
mensaje nuevo lo entienden las dos versiones de la web.

En iPhone solo llegan con Koontar instalada en la pantalla de inicio y iOS 16.4 o más. Para probar
en un teléfono: instalarla, entrar, Ajustes, Avisos, encender y «Enviar una de prueba». Esa sale del
mismo equipo; para probar el envío de verdad hay que esperar un aviso real.

## 3. Google Play

El mismo código sirve para Android y ya está configurado (`apps/app/app.config.ts`, `eas.json`),
pero nunca se ha compilado ni probado en un teléfono: ese es el primer paso.

1. Melvin crea la cuenta de Expo (gratis) y la de Google Play (US$25, una vez). Una cuenta
   personal nueva exige 12 personas probando 14 días antes de publicar; una de empresa, no.
2. Desde `apps/app`: `npx eas-cli init` y `npx eas-cli build -p android --profile prueba`. Da un
   APK para instalar y probar.
3. Lo que hay que revisar en el teléfono, porque en la web funciona distinto: importar un PDF,
   foto de factura, dictado, sin conexión, huella y PIN.
4. Notificaciones nativas: registrar el equipo con `expo-notifications` y enviar por Expo desde
   `notificar`. La tabla `dispositivos` ya admite `android` e `ios`.
5. `npx eas-cli build -p android --profile tienda` y subirlo a prueba interna.

Ficha lista para copiar:

- **Nombre:** Koontar: tu dinero, claro
- **Descripción corta:** Gastos, tarjetas, SAN y metas en pesos y dólares. Hecha para RD.
- **Descripción:**

  > Koontar te dice cuánto puedes gastar hasta tu próximo cobro.
  >
  > Anota en segundos: escribe, dicta, pega el aviso del banco o toma una foto de la factura.
  > También lee el estado de cuenta de tu banco.
  >
  > • Pesos, dólares y cualquier moneda, con la tasa del día
  > • Tarjetas con corte, pago y balance en dos monedas
  > • SAN, préstamos, regalía y quincena
  > • Lo que te deben y las cuentas que divides
  > • Viajes con su presupuesto
  > • Avisos antes de cada pago
  >
  > Tus datos son tuyos: puedes descargarlos y borrar tu cuenta cuando quieras. Koontar no pide la
  > clave de tu banco, no mueve dinero y no vende tu información.

- **Categoría:** Finanzas. **Láminas y portada:** `docs/tienda/android/`.
- **Privacidad:** `/legal/privacidad`. **Borrar la cuenta:** `/legal/borrar-cuenta`.
- **Seguridad de los datos:** recoge correo, nombre e información financiera que la persona
  escribe; va cifrada, no se comparte ni se vende, y se puede borrar.

## 4. App Store

Después de Android, con lo aprendido.

1. Melvin se inscribe en Apple Developer (US$99 al año).
2. `npx eas-cli build -p ios --profile tienda`: compila en la nube, sin Mac.
3. Probarla en TestFlight con lo mismo del punto 3 de Google Play, más Face ID.
4. La ficha es la misma; las láminas están en `docs/tienda/iphone/`.
5. Apple pide una cuenta de prueba para revisar: crear una con datos inventados.

## 5. Después de abrir

- Mirar a diario `select * from public.ejecuciones where errores > 0;` y
  `select * from public.fallos_app order by ultima desc;` la primera semana.
- Los avisos del banco por correo se encienden con [avisos-por-correo.md](avisos-por-correo.md).
