import { tipoError } from '@koontar/core';
import { describe, expect, it } from 'vitest';

import { comoLectura } from './lectura';

const base = {
  data: undefined as unknown,
  error: null as unknown,
  isError: false,
  isPending: true,
  isLoading: true,
  isRefetchError: false,
  status: 'pending',
  fetchStatus: 'fetching' as const,
};

describe('una lectura', () => {
  it('sin tropiezos queda igual', () => {
    const q = comoLectura({ ...base });
    expect([q.isPending, q.isError, q.status]).toEqual([true, false, 'pending']);
  });
  it('con datos viejos, un fallo al actualizar no los quita', () => {
    const q = comoLectura({
      ...base,
      data: [1],
      isPending: false,
      isLoading: false,
      isError: true,
      isRefetchError: true,
      status: 'error',
      error: new Error('500'),
    });
    expect([q.isError, q.status, q.data]).toEqual([false, 'success', [1]]);
    expect(q.isRefetchError).toBe(true);
  });
  it('sin nada guardado y sin red, lo dice', () => {
    const q = comoLectura({ ...base, fetchStatus: 'paused' as const });
    expect([q.isPending, q.isLoading, q.isError, q.status]).toEqual([false, false, true, 'error']);
    expect(tipoError(q.error)).toBe('sin_conexion');
  });
  it('un fallo de verdad se ve', () => {
    const q = comoLectura({
      ...base,
      isPending: false,
      isLoading: false,
      isError: true,
      status: 'error',
      error: new Error('sin_acceso'),
    });
    expect(q.isError).toBe(true);
    expect(tipoError(q.error)).toBe('permiso');
  });
});
