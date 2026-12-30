import { beforeEach, describe, expect, it, vi } from 'vitest';

const caja = new Map<string, string>();
let lleno = false;
const servidor = vi.hoisted(() => ({ rpc: vi.fn(), enLinea: true }));

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
  Platform: { OS: 'ios' },
}));
vi.mock('@tanstack/react-query', () => ({
  onlineManager: { isOnline: () => servidor.enLinea },
}));
vi.mock('./almacen', () => ({
  almacen: {
    getItem: (k: string) => caja.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (lleno) throw new Error('QuotaExceededError');
      caja.set(k, v);
    },
  },
}));
vi.mock('./consultas', () => ({ releerTodo: vi.fn() }));
vi.mock('./red', () => ({ alCambiarRed: () => () => {} }));
vi.mock('./supabase', () => ({ rpc: servidor.rpc }));

// eslint-disable-next-line import/first
import { CLAVE_COLA, mandar, registrar, vaciarCola, type Pendiente } from './cola';
// eslint-disable-next-line import/first
import { ponerUsuario } from './usuario';

const guardada = () => JSON.parse(caja.get(CLAVE_COLA) ?? '[]') as Pendiente[];
const gasto = (n: number) => ({ solicitud_id: `s${n}`, espacio_id: 'e1', monto: '100.00' });
const RED = new TypeError('Failed to fetch');

beforeEach(() => {
  caja.clear();
  lleno = false;
  servidor.enLinea = true;
  servidor.rpc.mockReset();
  ponerUsuario('ana');
});

describe('la cola sin conexión', () => {
  it('sin red guarda en el acto, con su dueño, y no llama al servidor', async () => {
    servidor.enLinea = false;
    expect(await registrar(gasto(1))).toEqual({ estado: 'en_cola' });
    expect(servidor.rpc).not.toHaveBeenCalled();
    expect(guardada()[0]).toMatchObject({ solicitud_id: 's1', usuario_id: 'ana' });
  });

  it('si la red falla a mitad del envío, queda en la cola con el mismo identificador', async () => {
    servidor.rpc.mockRejectedValueOnce(RED);
    expect(await registrar(gasto(1))).toEqual({ estado: 'en_cola' });
    servidor.rpc.mockResolvedValue('id');
    await vaciarCola();
    expect(servidor.rpc).toHaveBeenLastCalledWith('registrar_movimiento', { p: gasto(1) });
    expect(guardada()).toEqual([]);
  });

  it('no dice "guardado" si el equipo no deja guardar', async () => {
    lleno = true;
    servidor.rpc.mockRejectedValue(RED);
    await expect(registrar(gasto(1))).rejects.toThrow();
  });

  it('otra persona en el mismo equipo no envía lo que no es suyo', async () => {
    servidor.enLinea = false;
    await registrar(gasto(1));
    ponerUsuario('beto');
    servidor.rpc.mockResolvedValue('id');
    await vaciarCola();
    expect(servidor.rpc).not.toHaveBeenCalled();
    expect(guardada()).toHaveLength(1);
    ponerUsuario('ana');
    await vaciarCola();
    expect(guardada()).toEqual([]);
  });

  it('lo que anotó otra pestaña no se pierde', async () => {
    servidor.enLinea = false;
    await registrar(gasto(1));
    // Otra pestaña escribe sin que esta se entere.
    caja.set(CLAVE_COLA, JSON.stringify([...guardada(), { ...guardada()[0], solicitud_id: 's2' }]));
    await registrar(gasto(3));
    expect(guardada().map((p) => p.solicitud_id)).toEqual(['s1', 's2', 's3']);
  });

  it('una caída del servidor o una sesión vencida no marcan rechazo; un dato malo sí', async () => {
    servidor.enLinea = false;
    await registrar(gasto(1));
    for (const e of [RED, new Error('servidor_no_responde'), { message: 'JWT expired' }]) {
      servidor.rpc.mockRejectedValueOnce(e);
      await vaciarCola();
      expect(guardada()[0]?.error).toBeUndefined();
    }
    servidor.rpc.mockRejectedValueOnce(new Error('monto_invalido'));
    await vaciarCola();
    expect(guardada()[0]?.error).toBe('monto_invalido');
  });

  it('un aporte o una cuota van a su propia función, y si ya estaban no son un error', async () => {
    servidor.enLinea = false;
    const args = { p_san: 'x', p_ronda: 3 };
    await mandar({
      solicitud_id: 's1',
      espacio_id: 'e1',
      fn: 'pagar_cuota_san',
      args,
      cuerpo: { descripcion: 'Cuota 3' },
      hechoSi: 'cuota_ya_pagada',
    });
    servidor.rpc.mockRejectedValueOnce(new Error('cuota_ya_pagada'));
    await vaciarCola();
    expect(servidor.rpc).toHaveBeenCalledWith('pagar_cuota_san', args);
    expect(guardada()).toEqual([]);
  });
});
