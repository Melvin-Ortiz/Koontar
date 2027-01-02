import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// Lo que está abierto encima de la pantalla, en orden: Escape cierra solo lo de arriba.
const abiertos: object[] = [];

/** El Modal de la web también cierra, pero al soltar la tecla: cerraría además el de debajo. */
function callarAlSoltar() {
  const soltar = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    window.removeEventListener('keyup', soltar, true);
  };
  window.addEventListener('keyup', soltar, true);
}

export function useEscape(visible: boolean, alCerrar: () => void) {
  const ahora = useRef(alCerrar);
  useEffect(() => {
    ahora.current = alCerrar;
  });
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const yo = {};
    abiertos.push(yo);
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || abiertos[abiertos.length - 1] !== yo) return;
      // Si se deja pulsada, cierra una sola cosa.
      if (e.repeat) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      callarAlSoltar();
      ahora.current();
    };
    window.addEventListener('keydown', tecla, true);
    return () => {
      abiertos.splice(abiertos.indexOf(yo), 1);
      window.removeEventListener('keydown', tecla, true);
    };
  }, [visible]);
}
