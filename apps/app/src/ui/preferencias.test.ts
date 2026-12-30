import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cambiarPreferencias, conectarCuenta, preferencias, type EnPerfil } from './preferencias';

const caja = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/almacen', () => ({
  almacen: {
    getItem: (k: string) => caja.get(k) ?? null,
    setItem: (k: string, v: string) => void caja.set(k, v),
    removeItem: (k: string) => void caja.delete(k),
  },
}));

const perfil: EnPerfil = { tema: 'sistema', letra_facil: false, ocultar_montos: false };
const luego = () => new Promise((r) => setTimeout(r, 5));

describe('preferencias', () => {
  beforeEach(() => {
    conectarCuenta('ana', perfil, () => Promise.resolve());
    caja.clear();
  });
  it('ocultar montos desde cualquier pantalla llega a la cuenta', async () => {
    const guardar = vi.fn(() => Promise.resolve());
    conectarCuenta('ana', perfil, guardar);
    cambiarPreferencias({ ocultarMontos: true });
    expect(preferencias().ocultarMontos).toBe(true);
    await luego();
    expect(guardar).toHaveBeenCalledWith({ ocultar_montos: true });
  });
  it('lo cambiado en otro equipo se aplica aquí', () => {
    conectarCuenta('ana', { ...perfil, tema: 'oscuro' }, () => Promise.resolve());
    expect(preferencias().tema).toBe('oscuro');
  });
  it('sin internet, lo de aquí espera y no se deshace', async () => {
    const falla = vi.fn(() => Promise.reject(new Error('red')));
    conectarCuenta('ana', perfil, falla);
    cambiarPreferencias({ ocultarMontos: true });
    await luego();
    const guardar = vi.fn(() => Promise.resolve());
    conectarCuenta('ana', perfil, guardar);
    expect(preferencias().ocultarMontos).toBe(true);
    await luego();
    expect(guardar).toHaveBeenCalledWith({ ocultar_montos: true });
  });
  it('dos toques seguidos: gana el último', async () => {
    const dichos: Partial<EnPerfil>[] = [];
    conectarCuenta('ana', perfil, async (c) => {
      await luego();
      dichos.push(c);
    });
    cambiarPreferencias({ ocultarMontos: true });
    cambiarPreferencias({ ocultarMontos: false });
    await new Promise((r) => setTimeout(r, 40));
    expect(dichos.at(-1)).toEqual({ ocultar_montos: false });
  });
  it('lo pendiente de una persona no pasa a otra', async () => {
    conectarCuenta('ana', perfil, () => Promise.reject(new Error('red')));
    cambiarPreferencias({ ocultarMontos: true });
    await luego();
    const guardar = vi.fn(() => Promise.resolve());
    conectarCuenta('beto', perfil, guardar);
    await luego();
    expect(guardar).not.toHaveBeenCalled();
    expect(preferencias().ocultarMontos).toBe(false);
  });
});
