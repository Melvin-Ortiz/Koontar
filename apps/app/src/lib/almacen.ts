// Web: el localStorage del navegador.
export type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const memoria = new Map<string, string>();
const respaldo: Almacen = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => void memoria.set(k, v),
  removeItem: (k) => void memoria.delete(k),
};

export const almacen: Almacen = typeof localStorage === 'undefined' ? respaldo : localStorage;
