// Teléfono: el almacén de SQLite de la app, que el sistema aísla de las demás.
import { almacen } from './almacen';
import type { Deposito } from './deposito';

const PREFIJO = 'koontar.lecturas.';
const LISTA = `${PREFIJO}claves`;

const claves = (): string[] => {
  try {
    return JSON.parse(almacen.getItem(LISTA) ?? '[]') as string[];
  } catch {
    return [];
  }
};

export const deposito: Deposito = {
  leer: async (clave) => almacen.getItem(PREFIJO + clave) ?? undefined,
  poner: async (clave, valor) => {
    almacen.setItem(PREFIJO + clave, valor);
    if (!claves().includes(clave)) almacen.setItem(LISTA, JSON.stringify([...claves(), clave]));
  },
  vaciar: async () => {
    for (const c of claves()) almacen.removeItem(PREFIJO + c);
    almacen.removeItem(LISTA);
  },
};
