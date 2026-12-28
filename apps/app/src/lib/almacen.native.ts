// Teléfono: localStorage respaldado por SQLite (expo-sqlite), síncrono como en la web.
import 'expo-sqlite/localStorage/install';

export type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export const almacen: Almacen = localStorage;
