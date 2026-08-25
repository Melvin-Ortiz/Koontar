"use client";

import { useEffect, useRef, useState } from "react";

/** Easing suave de salida (desacelera al llegar). */
function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Anima un número de 0 hasta `target` al montar. Le da "vida" a cifras
 * hero (score, montos grandes) sin depender de ninguna librería externa.
 */
export function useCountUp(target: number, duracionMs = 900) {
  const [valor, setValor] = useState(0);
  const inicio = useRef<number | null>(null);

  useEffect(() => {
    // Reiniciar el origen en CADA animación. Sin esto, `inicio.current`
    // conservaba el instante de la primera y cualquier animación posterior
    // —cuando el score cambia tras un `router.refresh()`, por ejemplo—
    // calculaba un progreso ya mayor que 1 y saltaba al valor final sin
    // animar. El `eslint-disable` que había aquí tapaba justamente eso: la
    // regla avisaba de que faltaba `duracionMs` en las dependencias, y al
    // silenciarla se dejó de mirar el efecto entero.
    inicio.current = null;

    let frame: number;
    const paso = (t: number) => {
      if (inicio.current === null) inicio.current = t;
      const progreso = Math.min(1, (t - inicio.current) / duracionMs);
      setValor(target * easeOutCubic(progreso));
      if (progreso < 1) frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [target, duracionMs]);

  return valor;
}
