// Copyright © 2026 Quisoft One. Todos los derechos reservados.
import type { ConfigContext, ExpoConfig } from 'expo/config';

import pkg from './package.json';
import releases from './src/lib/versiones.json';

// Expo carga .env solo. Únicamente las variables EXPO_PUBLIC_* llegan a la app.
const BUNDLE_ID = 'com.quisoftone.koontar';
const BUILD_NUMBER = Number(process.env.KOONTAR_BUILD_NUMBER ?? '1') || 1;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Koontar',
  slug: 'koontar',
  version: pkg.version,
  runtimeVersion: { policy: 'appVersion' },
  extra: { ...config.extra, ultimaVersion: releases[0] },
  // Koontar usa toda la pantalla en teléfono, tablet y escritorio, vertical u horizontal.
  orientation: 'default',
  icon: './assets/images/icono.png',
  scheme: 'koontar',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    buildNumber: String(BUILD_NUMBER),
    supportsTablet: true,
    infoPlist: {
      // Solo usa el cifrado normal de la red: Apple no pide papeles aparte.
      ITSAppUsesNonExemptEncryption: false,
      NSFaceIDUsageDescription: 'Koontar usa Face ID para abrir la app sin escribir tu PIN.',
    },
  },
  android: {
    package: BUNDLE_ID,
    versionCode: BUILD_NUMBER,
    adaptiveIcon: {
      backgroundColor: '#0B1B3A',
      foregroundImage: './assets/images/icono-android.png',
      monochromeImage: './assets/images/icono-monocromo.png',
    },
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
    name: 'Koontar',
    shortName: 'Koontar',
    lang: 'es',
    themeColor: '#0A1024',
    backgroundColor: '#EFF1F5',
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-font',
    'expo-web-browser',
    [
      'expo-local-authentication',
      { faceIDPermission: 'Koontar usa Face ID para abrir la app sin escribir tu PIN.' },
    ],
    ['expo-notifications', { icon: './assets/images/icono-notificacion.png', color: '#0A4BD4' }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#EFF1F5',
        image: './assets/images/marca-splash.png',
        imageWidth: 180,
        dark: { backgroundColor: '#070A12', image: './assets/images/marca-splash-oscura.png' },
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
});
