// Web: la huella, el rostro o el código del propio equipo, con WebAuthn. Aquí no identifica a
// nadie ante un servidor: solo confirma que quien está delante es quien puede desbloquear el
// equipo. Por eso se exige que el equipo haya comprobado a la persona, no solo su presencia.
const aleatorio = () => crypto.getRandomValues(new Uint8Array(32));
const aTexto = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const aBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const NOMBRE_HUELLA = 'Huella o rostro';

export async function hayHuella(): Promise<boolean> {
  try {
    return (
      window.isSecureContext &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

/** Pide la huella una vez y devuelve con qué volver a pedirla, o null si no se pudo. */
export async function activarHuella(): Promise<string | null> {
  try {
    const c = (await navigator.credentials.create({
      publicKey: {
        challenge: aleatorio(),
        rp: { name: 'Koontar' },
        // Sin correo ni nombre: queda en la lista de llaves del equipo, a la vista.
        user: { id: aleatorio(), name: 'Bloqueo de Koontar', displayName: 'Bloqueo de Koontar' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    return c ? aTexto(c.rawId) : null;
  } catch {
    return null;
  }
}

/** Marca de "persona comprobada" en la respuesta del equipo (WebAuthn, 6.1). */
const COMPROBADA = 0x04;

export async function pedirHuella(llave: string): Promise<boolean> {
  try {
    const c = (await navigator.credentials.get({
      publicKey: {
        challenge: aleatorio(),
        allowCredentials: [{ type: 'public-key', id: aBytes(llave), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!c || aTexto(c.rawId) !== llave) return false;
    const datos = new Uint8Array((c.response as AuthenticatorAssertionResponse).authenticatorData);
    return ((datos[32] ?? 0) & COMPROBADA) !== 0;
  } catch {
    return false;
  }
}
