import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { preferencias } from './preferencias';

const activo = () => Platform.OS !== 'web' && preferencias().hapticos;

export const hapticos = {
  toque: () => activo() && void Haptics.selectionAsync().catch(() => {}),
  impacto: () =>
    activo() && void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  exito: () =>
    activo() &&
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  aviso: () =>
    activo() &&
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
};
