import {
  claro,
  espacio,
  familia,
  familiaLecturaFacil,
  movimiento,
  oscuro,
  radio,
  tipo,
  type Paleta,
  type Peso,
  type RolTexto,
} from '@koontar/tokens';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme, type TextStyle } from 'react-native';

import { resolverEsquema, usePreferencias } from './preferencias';

export type Tema = {
  esquema: 'claro' | 'oscuro';
  c: Paleta;
  esp: typeof espacio;
  radio: typeof radio;
  mov: typeof movimiento;
  movimientoReducido: boolean;
  letraFacil: boolean;
  /** Estilo de texto listo para un rol de la escala. */
  texto: (rol: RolTexto) => TextStyle;
  fuente: (peso: Peso) => string;
};

function crearTema(
  esquema: 'claro' | 'oscuro',
  letraFacil: boolean,
  movimientoReducido: boolean,
): Tema {
  const fam = letraFacil ? familiaLecturaFacil : familia;
  const cache = new Map<RolTexto, TextStyle>();
  return {
    esquema,
    c: esquema === 'oscuro' ? oscuro : claro,
    esp: espacio,
    radio,
    mov: movimiento,
    movimientoReducido,
    letraFacil,
    fuente: (p) => fam[p],
    texto: (rol) => {
      const hit = cache.get(rol);
      if (hit) return hit;
      const r = tipo[rol];
      const s: TextStyle = {
        fontFamily: fam[r.peso],
        fontSize: r.tamano,
        lineHeight: r.linea,
        letterSpacing: r.espaciado,
        ...(rol.startsWith('cifra') ? { fontVariant: ['tabular-nums'] } : null),
      };
      cache.set(rol, s);
      return s;
    },
  };
}

const ContextoTema = createContext<Tema>(crearTema('claro', false, false));

export function ProveedorTema({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const prefs = usePreferencias();
  const [reducido, setReducido] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducido);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducido);
    return () => sub.remove();
  }, []);
  const esquema = resolverEsquema(prefs.tema, sistema);
  const tema = useMemo(
    () => crearTema(esquema, prefs.letraFacil, reducido),
    [esquema, prefs.letraFacil, reducido],
  );
  return <ContextoTema.Provider value={tema}>{children}</ContextoTema.Provider>;
}

export function useTema(): Tema {
  return useContext(ContextoTema);
}

type Estilos = Parameters<typeof StyleSheet.create>[0];

/** `const useEstilos = crearEstilos((t) => ({...}))` a nivel de módulo; se recalcula solo al cambiar el tema. */
export function crearEstilos<S extends Estilos>(fabrica: (t: Tema) => S & Estilos) {
  const cache = new WeakMap<Tema, Readonly<S>>();
  return function useEstilos(): Readonly<S> {
    const t = useTema();
    const hit = cache.get(t);
    if (hit) return hit;
    const s = StyleSheet.create(fabrica(t));
    cache.set(t, s);
    return s;
  };
}
