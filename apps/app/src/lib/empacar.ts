// JSON con lo que JSON no sabe guardar: Map, Set y enteros grandes. Sin esto, un Map guardado
// volvía como un objeto vacío y la pantalla que lo usaba se rompía al abrir sin internet.
const MARCA = '$koontar';

export function empacar(x: unknown): string {
  return JSON.stringify(x, (_, v: unknown) => {
    if (v instanceof Map) return { [MARCA]: 'map', v: [...v] };
    if (v instanceof Set) return { [MARCA]: 'set', v: [...v] };
    if (typeof v === 'bigint') return { [MARCA]: 'entero', v: v.toString() };
    return v;
  });
}

export function desempacar<T>(texto: string): T {
  return JSON.parse(texto, (_, v: unknown) => {
    if (v === null || typeof v !== 'object' || !(MARCA in v)) return v;
    const { [MARCA]: tipo, v: x } = v as unknown as Record<string, unknown>;
    if (tipo === 'map') return new Map(x as [unknown, unknown][]);
    if (tipo === 'set') return new Set(x as unknown[]);
    if (tipo === 'entero') return BigInt(x as string);
    return v;
  }) as T;
}
