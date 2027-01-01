import { createContext, useContext, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Lo que está dentro de una pareja de columnas puede estirarse para llenar su fila: la sección y
 * la tarjeta crecen, y las filas de una lista se reparten lo que sobra. Fuera de ahí, nada cambia.
 */
export type Crece = 'bloque' | 'fila' | null;
export const ContextoCrece = createContext<Crece>(null);

/** Solo dentro de una pareja de columnas: para que `Parejas` sepa que esto se puede estirar. */
export const MARCA_CRECE = { dataSet: { crece: '1' } } as object;

/** La nota debajo de una caja: `Parejas` alinea la caja y la deja por fuera. */
export const MARCA_COLA = { dataSet: { cola: 'corta' } } as object;
export const MARCA_COLA_SIEMPRE = { dataSet: { cola: 'siempre' } } as object;

/** En tableta, las tarjetas de un formulario llevan el mismo aire por dentro que la del pie. */
export const ContextoHolgado = createContext(false);

export function useCrece(como: Exclude<Crece, null> = 'bloque'): boolean {
  return useContext(ContextoCrece) === como;
}

/** Varios bloques, uno debajo de otro, que en una pareja de columnas crecen juntos. */
export function Pila({
  children,
  gap,
  estilo,
}: {
  children: ReactNode;
  gap: number;
  estilo?: StyleProp<ViewStyle>;
}) {
  const crece = useCrece();
  return (
    <View {...(crece ? MARCA_CRECE : null)} style={[{ gap }, crece && { flexGrow: 1 }, estilo]}>
      {children}
    </View>
  );
}
