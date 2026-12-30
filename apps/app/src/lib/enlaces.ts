// Abrir algo fuera de Koontar.
import { Linking, Platform } from 'react-native';

/** Un correo se abre sin ventana nueva: en la app instalada en iPhone esa ventana sale en blanco. */
export function escribirA(url: string) {
  if (Platform.OS === 'web') window.location.href = url;
  else void Linking.openURL(url);
}
