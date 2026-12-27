// Ilustraciones propias (docs/05-ilustracion.md). Los elementos se generan con Nano Banana y
// se componen aparte; los textos nunca van dentro de la imagen. Cada una tiene versión para
// tema claro y oscuro.
import { Image } from 'expo-image';
import { View } from 'react-native';

import { useTema } from './tema';

export type NombreIlustracion =
  | 'bienvenida'
  | 'onboarding-donde'
  | 'onboarding-cobro'
  | 'onboarding-dinero'
  | 'onboarding-vista'
  | 'vacio-movimientos'
  | 'vacio-metas'
  | 'vacio-deudas'
  | 'vacio-plan'
  | 'vacio-patrimonio'
  | 'vacio-analisis'
  | 'vacio-avisos'
  | 'vacio-san'
  | 'meta-lograda'
  | 'sin-conexion'
  | 'error';

type Par = { claro: number; oscuro: number };

// Se llena al incorporar las piezas a assets/ilustraciones/ (require estático).
const MAPA: Partial<Record<NombreIlustracion, Par>> = {};

export function Ilustracion({
  nombre,
  tamano = 180,
}: {
  nombre: NombreIlustracion;
  tamano?: number;
}) {
  const t = useTema();
  const par = MAPA[nombre];
  if (!par) return <View style={{ width: tamano, height: tamano * 0.5 }} />;
  return (
    <Image
      source={t.esquema === 'oscuro' ? par.oscuro : par.claro}
      style={{ width: tamano, height: tamano }}
      contentFit="contain"
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
