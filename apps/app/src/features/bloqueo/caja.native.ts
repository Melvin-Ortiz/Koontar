// Teléfono: el bloqueo se guarda en el llavero de iOS o el Keystore de Android, cifrado por el
// sistema y sin salir en las copias. Ahí nadie puede leerlo para probar PIN por PIN, así que
// basta con unas cuantas vueltas.
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const VUELTAS = 200;
const OPCIONES: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const caja = {
  leer: (k: string): string | null => SecureStore.getItem(k, OPCIONES),
  poner: (k: string, v: string) => SecureStore.setItem(k, v, OPCIONES),
  quitar: (k: string) => void SecureStore.deleteItemAsync(k, OPCIONES),
};

export const salNueva = async () =>
  [...Crypto.getRandomBytes(16)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function revolver(pin: string, sal: string): Promise<string> {
  let x = `${sal}:${pin}`;
  for (let i = 0; i < VUELTAS; i++)
    x = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${sal}:${x}`);
  return x;
}
