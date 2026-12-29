// El símbolo con que se escribe cada moneda.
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
