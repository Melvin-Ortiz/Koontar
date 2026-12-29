import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { hapticos } from '@/ui/hapticos';
import { TecladoNumerico } from '@/ui/teclado';
import { useTema } from '@/ui/tema';

/** Los puntos del PIN y su teclado. Avisa cuando está completo, o en cada número si no hay largo. */
export function EntradaPin({
  largo,
  alCompletar,
  valor,
  alCambiar,
  esquina,
  mal = 0,
  apagado = false,
}: {
  largo: number;
  valor: string;
  alCambiar: (pin: string) => void;
  alCompletar?: (pin: string) => void;
  esquina?: ReactNode;
  /** Cambia con cada fallo, para que se vea en los puntos. */
  mal?: number;
  apagado?: boolean;
}) {
  const t = useTema();
  const [visto, setVisto] = useState(mal);
  const rojo = mal !== visto;
  useEffect(() => {
    if (!rojo) return;
    hapticos.aviso();
    const r = setTimeout(() => setVisto(mal), 700);
    return () => clearTimeout(r);
  }, [rojo, mal]);

  const teclear = (k: string) => {
    if (apagado) return;
    if (k === 'borrar') return alCambiar(valor.slice(0, -1));
    if (k === 'limpiar') return alCambiar('');
    if (!/^\d$/.test(k) || valor.length >= largo) return;
    const nuevo = valor + k;
    alCambiar(nuevo);
    if (nuevo.length === largo) alCompletar?.(nuevo);
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const tecla = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) teclear(e.key);
      else if (e.key === 'Backspace') teclear('borrar');
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  return (
    <View style={{ gap: t.esp.xl, opacity: apagado ? 0.5 : 1 }}>
      <View
        accessible
        accessibilityLabel={`${valor.length} de ${largo} números`}
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', height: 16 }}
      >
        {Array.from({ length: largo }, (_, i) => {
          const lleno = i < valor.length;
          return (
            <View
              key={i}
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                borderWidth: 2,
                borderColor: rojo ? t.c.peligro : lleno ? t.c.primario : t.c.bordeFuerte,
                backgroundColor: lleno ? t.c.primario : 'transparent',
              }}
            />
          );
        })}
      </View>
      <TecladoNumerico alTeclear={teclear} esquina={esquina ?? null} />
    </View>
  );
}
