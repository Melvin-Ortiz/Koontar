// Ilustraciones propias (docs/ilustracion.md). Los elementos se generan con Nano Banana y
// se componen aparte; los textos nunca van dentro de la imagen. Cada una tiene versión para
// tema claro y oscuro.
import { Image } from 'expo-image';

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

// Piezas en assets/ilustraciones/ (require estático). Llevan fondo transparente y sombra
// translúcida, así que sirven igual en tema claro y oscuro.
const una = (m: number): Par => ({ claro: m, oscuro: m });
const MAPA: Record<NombreIlustracion, Par> = {
  bienvenida: una(require('../../assets/ilustraciones/bienvenida.webp')),
  'onboarding-donde': una(require('../../assets/ilustraciones/onboarding-donde.webp')),
  'onboarding-cobro': una(require('../../assets/ilustraciones/onboarding-cobro.webp')),
  'onboarding-dinero': una(require('../../assets/ilustraciones/onboarding-dinero.webp')),
  'onboarding-vista': una(require('../../assets/ilustraciones/onboarding-vista.webp')),
  'vacio-movimientos': una(require('../../assets/ilustraciones/vacio-movimientos.webp')),
  'vacio-metas': una(require('../../assets/ilustraciones/vacio-metas.webp')),
  'vacio-deudas': una(require('../../assets/ilustraciones/vacio-deudas.webp')),
  'vacio-plan': una(require('../../assets/ilustraciones/vacio-plan.webp')),
  'vacio-patrimonio': una(require('../../assets/ilustraciones/vacio-patrimonio.webp')),
  'vacio-analisis': una(require('../../assets/ilustraciones/vacio-analisis.webp')),
  'vacio-avisos': una(require('../../assets/ilustraciones/vacio-avisos.webp')),
  'vacio-san': una(require('../../assets/ilustraciones/vacio-san.webp')),
  'meta-lograda': una(require('../../assets/ilustraciones/meta-lograda.webp')),
  'sin-conexion': una(require('../../assets/ilustraciones/sin-conexion.webp')),
  error: una(require('../../assets/ilustraciones/error.webp')),
};

export function Ilustracion({
  nombre,
  tamano = 180,
}: {
  nombre: NombreIlustracion;
  tamano?: number;
}) {
  const t = useTema();
  const par = MAPA[nombre];
  // Mientras una pieza no exista, no se reserva espacio: la pantalla se lee igual sin ella.
  if (!par) return null;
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
