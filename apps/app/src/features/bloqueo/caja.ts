// Web: dónde se guarda el bloqueo y cómo se revuelve el PIN. PBKDF2 con la cantidad de vueltas
// que recomienda OWASP; el PIN nunca se guarda.
import { almacen } from '@/lib/almacen';

const VUELTAS = 600_000;
const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');

export const caja = {
  leer: (k: string): string | null => almacen.getItem(k),
  poner: (k: string, v: string) => almacen.setItem(k, v),
  quitar: (k: string) => almacen.removeItem(k),
};

export const salNueva = async () => hex(crypto.getRandomValues(new Uint8Array(16)));

export async function revolver(pin: string, sal: string): Promise<string> {
  const texto = new TextEncoder();
  const llave = await crypto.subtle.importKey('raw', texto.encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode(sal), iterations: VUELTAS },
      llave,
      256,
    ),
  );
}
