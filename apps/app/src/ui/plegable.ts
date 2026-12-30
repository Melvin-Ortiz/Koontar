// Listas largas que salen cortas y se abren con "Ver todo". Al elegir algo se vuelven a cerrar:
// lo elegido queda entre lo que se ve y no hay que bajar por toda la lista para seguir.
import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, type View } from 'react-native';

export function usePlegable() {
  const caja = useRef<ComponentRef<typeof View>>(null);
  const [abierta, setAbierta] = useState(false);
  const cerro = useRef(false);
  // Al cerrarse, la página se acorta por encima de donde estaba el dedo: se vuelve a la lista.
  useLayoutEffect(() => {
    if (!cerro.current) return;
    cerro.current = false;
    if (Platform.OS !== 'web') return;
    (caja.current as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [abierta]);
  const cerrar = () => {
    if (!abierta) return;
    cerro.current = true;
    setAbierta(false);
  };
  return { caja, abierta, cerrar, alternar: () => (abierta ? cerrar() : setAbierta(true)) };
}
