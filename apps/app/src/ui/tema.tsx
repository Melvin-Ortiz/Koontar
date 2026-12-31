import {
  claro,
  espacio,
  familia,
  familiaLecturaFacil,
  familiaTitular,
  movimiento,
  oscuro,
  radio,
  sombra,
  tipo,
  type Paleta,
  type Peso,
  type RolTexto,
  type Sombras,
} from '@koontar/tokens';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme, type TextStyle } from 'react-native';

import { ESCALA_LETRA, resolverEsquema, usePreferencias } from './preferencias';

export type Tema = {
  esquema: 'claro' | 'oscuro';
  c: Paleta;
  esp: typeof espacio;
  radio: typeof radio;
  /** Profundidad: se pone en `boxShadow`. */
  sombra: Sombras;
  mov: typeof movimiento;
  movimientoReducido: boolean;
  letraFacil: boolean;
  /** Factor del tamaño de letra elegido en Apariencia (1 es el normal). */
  escalaLetra: number;
  /** Estilo de texto listo para un rol de la escala. */
  texto: (rol: RolTexto) => TextStyle;
  fuente: (peso: Peso) => string;
};

function crearTema(
  esquema: 'claro' | 'oscuro',
  letraFacil: boolean,
  movimientoReducido: boolean,
  escalaLetra = 1,
  paleta: Paleta = esquema === 'oscuro' ? oscuro : claro,
): Tema {
  const fam = letraFacil ? familiaLecturaFacil : familia;
  const titular = letraFacil ? familiaLecturaFacil : familiaTitular;
  const cache = new Map<RolTexto, TextStyle>();
  return {
    esquema,
    c: paleta,
    esp: espacio,
    radio,
    sombra: sombra[esquema],
    mov: movimiento,
    movimientoReducido,
    letraFacil,
    escalaLetra,
    fuente: (p) => fam[p],
    texto: (rol) => {
      const hit = cache.get(rol);
      if (hit) return hit;
      const r = tipo[rol];
      // Lo que ya es grande crece menos: con letra muy grande, un título no se parte en tres.
      const escala = r.tamano >= 23 ? 1 + (escalaLetra - 1) * 0.4 : escalaLetra;
      const s: TextStyle = {
        fontFamily: (r.titular ? titular : fam)[r.peso],
        fontSize: Math.round(r.tamano * escala),
        lineHeight: Math.round(r.linea * escala),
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
    () => crearTema(esquema, prefs.letraFacil, reducido, ESCALA_LETRA[prefs.tamanoLetra] ?? 1),
    [esquema, prefs.letraFacil, reducido, prefs.tamanoLetra],
  );
  return <ContextoTema.Provider value={tema}>{children}</ContextoTema.Provider>;
}

/** Lo que va sobre un fondo oscuro aunque la app esté en claro: el panel lateral, un monto. */
export function TemaOscuro({
  children,
  paleta = oscuro,
}: {
  children: ReactNode;
  paleta?: Paleta;
}) {
  const { letraFacil, movimientoReducido, escalaLetra } = useTema();
  const tema = useMemo(
    () => crearTema('oscuro', letraFacil, movimientoReducido, escalaLetra, paleta),
    [letraFacil, movimientoReducido, escalaLetra, paleta],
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
