// Web: IndexedDB. Guarda lo último que se leyó del servidor sin bloquear la página y sin el
// límite de 5 MB del localStorage.
export type Deposito = {
  leer: (clave: string) => Promise<string | undefined>;
  poner: (clave: string, valor: string) => Promise<void>;
  vaciar: () => Promise<void>;
};

const BASE = 'koontar';
const TABLA = 'lecturas';

let abierta: Promise<IDBDatabase> | null = null;
function abrir(): Promise<IDBDatabase> {
  abierta ??= new Promise<IDBDatabase>((si, no) => {
    if (typeof indexedDB === 'undefined') return no(new Error('sin IndexedDB'));
    const p = indexedDB.open(BASE, 1);
    p.onupgradeneeded = () => p.result.createObjectStore(TABLA);
    p.onsuccess = () => si(p.result);
    p.onerror = () => no(p.error ?? new Error('IndexedDB'));
  }).catch((e: unknown) => {
    abierta = null;
    throw e;
  });
  return abierta;
}

async function con<T>(modo: IDBTransactionMode, f: (t: IDBObjectStore) => IDBRequest<T>) {
  const base = await abrir();
  return new Promise<T>((si, no) => {
    const t = base.transaction(TABLA, modo);
    const r = f(t.objectStore(TABLA));
    t.oncomplete = () => si(r.result);
    t.onabort = t.onerror = () => no(t.error ?? new Error('IndexedDB'));
  });
}

export const deposito: Deposito = {
  leer: (clave) => con<string | undefined>('readonly', (t) => t.get(clave)),
  poner: async (clave, valor) => void (await con('readwrite', (t) => t.put(valor, clave))),
  vaciar: async () => void (await con('readwrite', (t) => t.clear())),
};
