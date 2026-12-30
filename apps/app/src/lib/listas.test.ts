import { describe, expect, it } from 'vitest';

import { primerasCon } from './listas';

const L = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
const ids = (n: number, e?: string | null) => primerasCon(L, n, e).map((x) => x.id);

describe('primerasCon', () => {
  it('recorta la lista', () => expect(ids(3)).toEqual(['a', 'b', 'c']));
  it('la elegida que quedaría fuera ocupa el último sitio', () =>
    expect(ids(3, 'e')).toEqual(['a', 'b', 'e']));
  it('la que ya se ve no se mueve', () => expect(ids(3, 'b')).toEqual(['a', 'b', 'c']));
  it('una elegida que ya no existe no estorba', () => expect(ids(2, 'z')).toEqual(['a', 'b']));
  it('con sitio de sobra salen todas', () => expect(ids(9, 'e')).toHaveLength(5));
});
