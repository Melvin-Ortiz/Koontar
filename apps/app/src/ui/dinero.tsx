// Cómo se dibuja el dinero. El gasto no es rojo: va en el color del texto con signo menos;
// la entrada va en verde azulado con signo más. Con "ocultar montos", se ven puntos.
import { formatear, type TextoMonto } from '@koontar/core';
import type { RolTexto } from '@koontar/tokens';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { usePreferencias } from './preferencias';
import { useTema } from './tema';

const SIMBOLOS: Record<string, string> = {
  DOP: 'RD$',
  USD: 'US$',
  EUR: '€',
  MXN: 'MX$',
  COP: 'COL$',
  PEN: 'S/',
  CLP: 'CLP$',
  ARS: 'AR$',
  GTQ: 'Q',
  HNL: 'L',
  CRC: '₡',
  PAB: 'B/.',
  CAD: 'CA$',
  GBP: '£',
};

export function simbolo(moneda: string): string {
  return SIMBOLOS[moneda] ?? moneda;
}

/** Texto de un monto, para lugares que no son componentes (etiquetas accesibles, avisos). */
export function textoMonto(
  monto: TextoMonto | null | undefined,
  moneda: string,
  opciones?: { signo?: boolean; decimales?: boolean },
) {
  return sinCorte(formatear(monto ?? '0', { simbolo: simbolo(moneda), ...opciones }));
}

/** Espacio que no se parte: "RD$" nunca queda en una línea y la cifra en otra. */
const sinCorte = (texto: string) => texto.replace(/ /g, '\u00A0');

export function Monto({
  valor,
  moneda,
  rol = 'cifra',
  tipo = 'neutro',
  decimales = true,
  signo,
  estilo,
  ocultable = true,
}: {
  valor: TextoMonto | null | undefined;
  moneda: string;
  rol?: RolTexto;
  /** entrada: verde azulado con +; salida: color de texto con −; neutro: como viene. */
  tipo?: 'neutro' | 'entrada' | 'salida' | 'peligro' | 'suave';
  decimales?: boolean;
  signo?: boolean;
  estilo?: StyleProp<TextStyle>;
  ocultable?: boolean;
}) {
  const t = useTema();
  const { ocultarMontos } = usePreferencias();
  const v = String(valor ?? '0');
  const negativo = v.trim().startsWith('-');
  const abs = negativo ? v.trim().slice(1) : v;
  const mostrado =
    tipo === 'entrada'
      ? formatear(abs, { simbolo: simbolo(moneda), decimales, signo: signo ?? true })
      : tipo === 'salida'
        ? `-${formatear(abs, { simbolo: simbolo(moneda), decimales })}`
        : formatear(v, { simbolo: simbolo(moneda), decimales, signo });
  const color =
    tipo === 'entrada'
      ? t.c.entrada
      : tipo === 'peligro'
        ? t.c.peligro
        : tipo === 'suave'
          ? t.c.textoSuave
          : t.c.texto;
  const oculto = ocultable && ocultarMontos;
  return (
    <Text
      accessibilityLabel={
        oculto ? 'Monto oculto' : mostrado.replace('-', 'menos ').replace('+', 'más ')
      }
      style={[t.texto(rol), { color }, estilo]}
    >
      {oculto ? sinCorte(`${simbolo(moneda)} ••••`) : sinCorte(mostrado)}
    </Text>
  );
}
