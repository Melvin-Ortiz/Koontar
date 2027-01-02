// En iPhone y iPad el teclado se pone encima de la página sin achicarla: tapaba el botón de
// guardar y el campo donde se escribe. Aquí se mide lo que queda a la vista y la app se ajusta a
// eso (las medidas las usa public/index.html). Los demás navegadores la achican solos.
import { equipo } from './equipo';

export function vigilarTeclado(): () => void {
  const vista = typeof window === 'undefined' ? null : window.visualViewport;
  if (!vista || equipo()?.sistema !== 'ios') return () => {};
  const raiz = document.documentElement;
  let abierto = false;
  const medir = () => {
    // Con la página ampliada con los dedos, lo que se ve es más pequeño y no hay teclado.
    const tapado = vista.scale > 1.01 ? 0 : window.innerHeight - vista.height;
    const hay = tapado > 100;
    if (!hay) {
      if (abierto) raiz.style.removeProperty('--a-la-vista');
      if (abierto) window.scrollTo(0, 0);
      abierto = false;
      return;
    }
    raiz.style.setProperty('--a-la-vista', `${Math.round(vista.height)}px`);
    // Safari sube la página entera para mostrar el campo; ya no hace falta.
    window.scrollTo(0, 0);
    if (!abierto)
      requestAnimationFrame(() =>
        document.activeElement?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      );
    abierto = true;
  };
  vista.addEventListener('resize', medir);
  vista.addEventListener('scroll', medir);
  return () => {
    vista.removeEventListener('resize', medir);
    vista.removeEventListener('scroll', medir);
  };
}
