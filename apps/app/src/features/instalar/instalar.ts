// Instalar la web como app. Chrome, Edge y Samsung ofrecen un botón propio (el evento lo guarda
// public/tema.js, porque llega antes de que cargue la app); en los demás hay que decir los pasos.
import { useEffect, useState, useSyncExternalStore } from 'react';

import { almacen } from '@/lib/almacen';
import { equipo, estaInstalada } from '@/lib/equipo';

import { comoInstalar, seOfrece, type Instalacion } from './logica';

type Pregunta = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
type Ventana = Window & { koontarInstalar?: Pregunta | null };

const CLAVE = 'koontar.instalar.v1';
const EVENTO = 'koontar-instalar';
const ventana = () => (typeof window === 'undefined' ? null : (window as Ventana));

function oir(avisar: () => void) {
  const w = ventana();
  w?.addEventListener?.(EVENTO, avisar);
  return () => w?.removeEventListener?.(EVENTO, avisar);
}

/** Null en la app del teléfono, que ya viene instalada. */
export function useInstalar() {
  const pregunta = useSyncExternalStore(
    oir,
    () => ventana()?.koontarInstalar ?? null,
    () => null,
  );
  const [quitada, setQuitada] = useState(() => almacen.getItem(CLAVE) !== null);
  const [recien, setRecien] = useState(false);
  useEffect(() => {
    const w = ventana();
    const lista = () => setRecien(true);
    w?.addEventListener?.('appinstalled', lista);
    return () => w?.removeEventListener?.('appinstalled', lista);
  }, []);
  const e = equipo();
  if (!e) return null;
  const como: Instalacion = comoInstalar(e, {
    instalada: recien || estaInstalada(),
    directo: !!pregunta,
  });
  return {
    como,
    equipo: e,
    /** La tarjeta de Inicio: una vez, y nunca más si la quitan. */
    ofrecer: !quitada && seOfrece(e, como),
    quitar: () => {
      setQuitada(true);
      try {
        almacen.setItem(CLAVE, '1');
      } catch {
        // Sin almacenamiento, dura lo que dure la página.
      }
    },
    instalar: async () => {
      if (!pregunta) return;
      await pregunta.prompt();
      const { outcome } = await pregunta.userChoice;
      // El navegador no deja usar la misma pregunta dos veces.
      const w = ventana();
      if (w) w.koontarInstalar = null;
      w?.dispatchEvent(new Event(EVENTO));
      if (outcome === 'accepted') setRecien(true);
    },
  };
}
