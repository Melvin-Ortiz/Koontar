import { NextResponse } from "next/server";

/**
 * Digital Asset Links: lo que Android necesita para que Koontar se publique en
 * Play Store como TWA (Trusted Web Activity) sin barra de navegador.
 *
 * ── Qué es y por qué hace falta ──────────────────────────────────────────
 *
 * Una TWA es la PWA corriendo dentro de un contenedor Android publicable en
 * Play Store. Para que el sistema confíe en ella y oculte la barra de
 * direcciones de Chrome, el DOMINIO tiene que declarar públicamente que esa
 * app le pertenece. Esa declaración es este archivo, servido en
 * `https://<dominio>/.well-known/assetlinks.json`.
 *
 * Si el archivo falta o la huella no coincide, la app SÍ se instala pero abre
 * con la barra de Chrome encima: parece un navegador disfrazado y es la queja
 * número uno en las reseñas de este tipo de apps.
 *
 * ── Qué falta para activarlo ─────────────────────────────────────────────
 *
 * Dos valores, los dos los da Play Console y ninguno existe todavía:
 *
 *   TWA_PACKAGE_NAME       ej. `app.koontar.twa` (lo eliges al empaquetar)
 *   TWA_SHA256_FINGERPRINT huella SHA-256 del certificado de firma. Está en
 *                          Play Console → Configuración → Integridad de la app
 *                          → Firma de apps. Con "Play App Signing" (lo normal)
 *                          hay DOS huellas: la de subida y la de Play. Va la de
 *                          PLAY, no la de subida — usar la de subida es el error
 *                          clásico que deja la barra de Chrome visible en las
 *                          descargas de la tienda y no en las pruebas locales.
 *
 * Se admiten varias huellas separadas por coma (útil durante la migración de
 * un certificado a otro).
 *
 * Mientras no estén configuradas se devuelve `[]` con 200 y no un 404: un
 * array vacío es la respuesta correcta de un dominio que no ha delegado en
 * ninguna app, y evita que un 404 se confunda con un despliegue roto.
 */
export const dynamic = "force-dynamic";

export function GET() {
  const paquete = process.env.TWA_PACKAGE_NAME;
  const huellas = (process.env.TWA_SHA256_FINGERPRINT ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);

  const cuerpo =
    paquete && huellas.length > 0
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: paquete,
              sha256_cert_fingerprints: huellas,
            },
          },
        ]
      : [];

  return NextResponse.json(cuerpo, {
    headers: {
      // Android lo consulta al instalar y lo cachea. Una hora deja corregir una
      // huella mal puesta sin esperar un día entero a que expire.
      "Cache-Control": "public, max-age=3600",
      "Content-Type": "application/json",
    },
  });
}
