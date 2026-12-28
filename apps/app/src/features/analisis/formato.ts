// Formato de montos en frases y gráficos de Análisis, respetando "ocultar montos".
import type { TextoMonto } from '@koontar/core';

import { simbolo, textoMonto } from '@/ui/dinero';
import { usePreferencias } from '@/ui/preferencias';

export function useFormato(moneda: string) {
  const { ocultarMontos } = usePreferencias();
  const formato = (
    m: TextoMonto | null | undefined,
    opciones?: { signo?: boolean; decimales?: boolean },
  ) =>
    ocultarMontos
      ? `${simbolo(moneda)} ••••`
      : textoMonto(m ?? '0', moneda, { decimales: false, ...opciones });
  return { formato, oculto: ocultarMontos };
}
