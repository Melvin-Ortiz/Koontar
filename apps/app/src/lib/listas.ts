// Mostrar primero lo que cabe sin abrumar.

/**
 * Las primeras `n` de una lista. Si la elegida quedaría fuera, ocupa el último sitio: lo que ya
 * está marcado no se esconde nunca.
 */
export function primerasCon<T extends { id: string }>(
  lista: readonly T[],
  n: number,
  elegida?: string | null,
): T[] {
  const primeras = lista.slice(0, n);
  const i = lista.findIndex((x) => x.id === elegida);
  if (i < n || n < 1) return primeras;
  return [...primeras.slice(0, n - 1), lista[i]!];
}
