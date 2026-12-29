import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { preferencias } from './preferencias';

/** En el navegador del teléfono (Android) hay una vibración corta; iOS no la ofrece. */
const vibrar = (ms: number) => {
  if (Platform.OS === 'web' && preferencias().hapticos && typeof navigator !== 'undefined')
    navigator.vibrate?.(ms);
};
const activo = () => Platform.OS !== 'web' && preferencias().hapticos;

export const hapticos = {
  toque: () => activo() && void Haptics.selectionAsync().catch(() => {}),
  impacto: () =>
    activo() && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  exito: () => {
    vibrar(18);
    if (activo())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  aviso: () => {
    vibrar(40);
    if (activo())
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};
