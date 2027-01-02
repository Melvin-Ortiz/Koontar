// Teléfono: la app envía lo pendiente al abrirse (lib/cola.ts).
import type { SegundoPlano } from './segundoPlano';

export const segundoPlano: SegundoPlano = {
  preparar: () => {},
  olvidar: async () => {},
  recoger: async () => [],
  turno: (f) => f(),
  alEnviar: () => () => {},
  envuelve: (a) => a,
  enviaCerrada: () => false,
};
