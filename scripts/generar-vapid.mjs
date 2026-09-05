/**
 * Genera el par de claves VAPID que identifica al servidor ante los servicios
 * de push de los navegadores (RFC 8292).
 *
 * Se genera con `node:crypto` y no con la librería `web-push`: es una clave
 * ECDSA P-256 corriente, y añadir una dependencia entera para producir 32 bytes
 * de aleatoriedad no se sostiene.
 *
 *   node scripts/generar-vapid.mjs
 *
 * Las claves NO se guardan en ningún archivo a propósito. Se imprimen una vez
 * para que las pegues donde toca:
 *
 *   · VAPID_PUBLIC_KEY  → `.env.local` como NEXT_PUBLIC_VAPID_PUBLIC_KEY
 *                          (el navegador la necesita para suscribirse) y en
 *                          Supabase → Edge Functions → Secrets.
 *   · VAPID_PRIVATE_KEY → SOLO en Supabase → Edge Functions → Secrets.
 *                          Nunca con prefijo NEXT_PUBLIC_: eso la publicaría en
 *                          el bundle del navegador y cualquiera podría enviar
 *                          notificaciones en nombre de Koontar.
 *
 * El par es estable: si lo regeneras, TODAS las suscripciones existentes dejan
 * de funcionar y cada usuario tendría que volver a dar permiso.
 */
import { generateKeyPairSync } from "node:crypto";

const b64url = (buf) => buf.toString("base64url");

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });

// La pública en formato "sin comprimir" (0x04 || X || Y), 65 bytes: es lo que
// espera `applicationServerKey` en el navegador y la cabecera `k=` de VAPID.
// `publicKey` ya es un KeyObject público. `createPublicKey()` solo sirve
// para DERIVAR la pública desde una PRIVADA: pasarle una pública lanza
// "Invalid key object type public, expected private" en Node moderno. El
// fallo estaba aquí desde que se escribió el script, lo que significa que
// nunca llegó a ejecutarse.
const jwkPublica = publicKey.export({ format: "jwk" });
const publica = Buffer.concat([
  Buffer.from([0x04]),
  Buffer.from(jwkPublica.x, "base64url"),
  Buffer.from(jwkPublica.y, "base64url"),
]);

const jwkPrivada = privateKey.export({ format: "jwk" });

console.log("\nClaves VAPID generadas. Guárdalas ahora: no se vuelven a mostrar.\n");
console.log("── .env.local (y Vercel → Environment Variables) ──");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${b64url(publica)}`);
console.log("\n── Supabase → Edge Functions → Secrets ──");
console.log(`VAPID_PUBLIC_KEY=${b64url(publica)}`);
console.log(`VAPID_PRIVATE_KEY=${jwkPrivada.d}`);
console.log("VAPID_SUBJECT=mailto:soporte@TUDOMINIO.com   ← cámbialo al comprar el dominio\n");
