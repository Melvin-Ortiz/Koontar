# Publicar Koontar en Play Store y App Store

Documento de trabajo para cuando llegue el momento. Escrito el 23 ago 2026,
junto con la sesión que dejó la PWA lista para empaquetarse.

**Resumen honesto de una línea:** Android es viable y barato; iOS es viable
pero exige trabajo real de producto, no solo de empaquetado.

---

## Antes de nada: el dominio

Las dos tiendas asumen un dominio propio. Play Store lo necesita para verificar
la propiedad de la app (Digital Asset Links); Apple lo pide en la ficha (URL de
soporte y de política de privacidad) y rechaza fichas que apunten a un
`*.vercel.app`.

Es el mismo dominio que desbloquea el correo transaccional (ver `PENDIENTES.md`).
Un solo bloqueante, tres cosas detrás.

---

## Android — Play Store vía TWA

Una **TWA** (Trusted Web Activity) es la PWA corriendo dentro de un contenedor
Android publicable. No es un WebView: es Chrome, con su motor, su rendimiento y
su service worker. El usuario no distingue una TWA bien hecha de una app nativa
salvo mirando el código.

### Estado actual

| Requisito | Estado |
|---|---|
| Manifest válido con `name`, `short_name`, `start_url`, `display: standalone` | Hecho |
| Iconos 192 y 512, familia `maskable` aparte | Hecho |
| Service worker con fallback sin conexión | Hecho |
| `screenshots` en el manifest (`narrow` + `wide`) | Hecho — 6 capturas en `public/screenshots/` (532 KB en total) |
| HTTPS | Hecho (Vercel) |
| `/.well-known/assetlinks.json` | Ruta construida; espera las dos variables de entorno |
| Cuenta de desarrollador de Google Play (25 USD, pago único) | Pendiente |

### Pasos

1. Comprar el dominio y apuntarlo a Vercel.
2. Crear la cuenta de Play Console (25 USD una vez).
3. Empaquetar con **Bubblewrap**, la herramienta oficial de Google:

   ```
   npx @bubblewrap/cli init --manifest https://TUDOMINIO.com/manifest.webmanifest
   npx @bubblewrap/cli build
   ```

   Pregunta el nombre del paquete (ej. `app.koontar.twa`) y genera el `.aab`.
4. Subir el `.aab` a Play Console y activar **Play App Signing** (lo normal).
5. Copiar de Play Console → Integridad de la app → **la huella SHA-256 de
   PLAY**, no la de subida, y ponerla en Vercel:

   ```
   TWA_PACKAGE_NAME=app.koontar.twa
   TWA_SHA256_FINGERPRINT=AB:CD:...
   ```

   Redesplegar. Verificar que `https://TUDOMINIO.com/.well-known/assetlinks.json`
   devuelve el array con la huella dentro.

   > **El error clásico**: usar la huella de SUBIDA en vez de la de Play. La app
   > funciona perfecta al instalarla desde el `.aab` local y aparece con la barra
   > de Chrome encima al descargarla de la tienda. Se pierde una tarde
   > persiguiéndolo.

6. Rellenar la ficha con las capturas de `public/screenshots/`.

### Qué NO hace falta

Reescribir nada. La app que se publica es exactamente esta.

---

## iOS — App Store

Aquí hay que ser claro: **Apple rechaza aplicaciones que solo envuelven un sitio
web.** Es la guideline 4.2 ("Minimum Functionality") y no es una formalidad; es
uno de los motivos de rechazo más frecuentes. Un contenedor `WKWebView` que
carga `koontar.com` y nada más se rechaza.

### Lo que sí pasa la revisión

Un contenedor con **al menos una capacidad nativa real**, y la más natural para
Koontar es una que además el producto quiere:

- **Notificaciones push nativas (APNs).** El motor de alertas ya existe y ya
  genera avisos; en iOS, la Web Push solo funciona con la PWA instalada desde
  Safari, y su fiabilidad es notoriamente peor. Un contenedor con APNs de verdad
  resuelve un problema real del usuario, no es un pretexto para pasar la revisión.
- **Face ID / Touch ID para abrir la app.** Es una app de finanzas: el bloqueo
  biométrico es lo primero que pide cualquiera. La API web equivalente
  (WebAuthn) no cubre bien "bloquear al volver del segundo plano".
- **Widgets de pantalla de inicio** con el saldo o el gasto del mes.

Con una o dos de esas, la ficha se sostiene.

### Camino recomendado

**Capacitor** (no React Native, no reescritura). Capacitor envuelve la app web
existente y da acceso a APIs nativas mediante plugins. El código de Koontar no
cambia; se añade una carpeta `ios/` y se usan plugins para push y biometría.

Coste real:
- 99 USD al año de Apple Developer Program (recurrente, a diferencia de Google).
- Un Mac con Xcode para compilar y firmar. No hay forma legal de saltarse esto.
- El trabajo de los plugins nativos: días, no semanas.

### Recomendación de secuencia

1. **Play Store primero.** Es empaquetar, no construir; y da la señal de
   confianza que buscas ("está en la tienda") a coste casi cero.
2. **iOS después**, cuando haya usuarios reales pidiéndolo. Su coste es
   recurrente y su revisión es la que exige producto nuevo.

---

## Sobre las capturas ya generadas

`public/screenshots/` tiene las seis que el manifest declara, y sirven para lo
que se generaron: que Chrome muestre la tarjeta de instalación rica en Android.

**Para la ficha de Play Store hay que rehacerlas.** Las actuales se toman con
una identidad de prueba, así que el saludo dice "¡Buenos días, QA!" y el
dashboard muestra los banners de primeros pasos en vez de un espacio con
meses de historial. Eso es correcto para un carrusel de instalación de 100 px
de alto; en una ficha de tienda a pantalla completa se lee como una app vacía.

Cuando llegue el momento: crear una identidad de demostración con nombre real,
varios meses de movimientos, un presupuesto ejecutado y metas a medio camino, y
volver a correr `node scripts/capturar-screenshots.mjs`. El script ya hace todo
lo demás (build de producción, escala 2x, cuantización a paleta).

## Lo que esta sesión dejó preparado

- `src/app/manifest.ts` — `screenshots` declaradas con las dos familias que
  Chrome exige (`narrow` y `wide`).
- `scripts/capturar-screenshots.mjs` — genera esas capturas contra el build de
  producción con una identidad de prueba poblada, para que no salgan pantallas
  vacías.
- `src/app/.well-known/assetlinks.json/route.ts` — la verificación de Android,
  esperando las dos variables de entorno.
- Motor de alertas con push web funcionando: es la base sobre la que un plugin
  de APNs se conecta sin rehacer nada del lado servidor.
