import * as Crypto from 'expo-crypto';

/** Identificador de solicitud para que un envío repetido no duplique. */
export function nuevaSolicitud(): string {
  return Crypto.randomUUID();
}
