// Teléfono: huella o rostro del sistema.
import * as Local from 'expo-local-authentication';

export const NOMBRE_HUELLA = 'Huella o rostro';

export async function hayHuella(): Promise<boolean> {
  return (await Local.hasHardwareAsync()) && (await Local.isEnrolledAsync());
}

async function pedir(): Promise<boolean> {
  const r = await Local.authenticateAsync({
    promptMessage: 'Abrir Koontar',
    cancelLabel: 'Usar mi PIN',
    // El respaldo es el PIN de Koontar, no el del teléfono.
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  return r.success;
}

export const activarHuella = async () => ((await pedir()) ? 'sistema' : null);
export const pedirHuella = (_llave: string) => pedir();
