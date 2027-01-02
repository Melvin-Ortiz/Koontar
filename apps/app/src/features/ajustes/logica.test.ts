import { describe, expect, it } from 'vitest';

import {
  GRUPOS_AVISO,
  ICONO_AVISO,
  confirmaBorrado,
  leerTasa,
  rutaAviso,
  horaDeSalida,
  textoHora,
  validarCobro,
  validarContrasena,
  validarCorreo,
  textoAviso,
} from './logica';

describe('avisos', () => {
  it('traduce las rutas del servidor a las de la app', () => {
    expect(rutaAviso('/inicio')).toBe('/');
    expect(rutaAviso('/deudas/abc-1')).toBe('/cuenta/abc-1');
    expect(rutaAviso('/plan/san/x1')).toBe('/san/x1');
    expect(rutaAviso('/plan/metas/m9')).toBe('/meta/m9');
    expect(rutaAviso('/plan/regalia')).toBe('/herramientas/regalia');
    expect(rutaAviso('/movimientos?por_confirmar=1')).toBe('/movimientos?por_confirmar=1');
    expect(rutaAviso('/movimientos/z')).toBe('/movimiento/z');
    expect(rutaAviso(null)).toBeNull();
  });
  it('cada tipo tiene su ícono', () => {
    for (const g of GRUPOS_AVISO) for (const x of g.tipos) expect(ICONO_AVISO[x.tipo]).toBeTruthy();
  });
  it('escribe la hora como se lee', () => {
    expect(textoHora(0)).toBe('12:00 a. m.');
    expect(textoHora(8)).toBe('8:00 a. m.');
    expect(textoHora(12)).toBe('12:00 p. m.');
    expect(textoHora(20)).toBe('8:00 p. m.');
  });
});

describe('perfil', () => {
  it('valida el cobro', () => {
    expect(validarCobro('quincenal', [15, 30], '')).toBeNull();
    expect(validarCobro('quincenal', [15, 15], '')).toMatch(/distintos/);
    expect(validarCobro('mensual', [32], '')).toMatch(/1 al 31/);
    expect(validarCobro('semanal', [], '')).toMatch(/próximo cobro/);
    expect(validarCobro('irregular', [], '30/01')).toMatch(/fecha/);
    expect(validarCobro('irregular', [], '')).toBeNull();
  });
});

describe('tasas, borrado y acceso', () => {
  it('lee tasas con coma o punto', () => {
    expect(leerTasa('60,50')).toBe('60.5');
    expect(leerTasa('61')).toBe('61');
    expect(leerTasa('0')).toBeNull();
    expect(leerTasa('-3')).toBeNull();
    expect(leerTasa('abc')).toBeNull();
  });
  it('pide la frase exacta para borrar', () => {
    expect(confirmaBorrado('  Borrar  mi cuenta ')).toBe(true);
    expect(confirmaBorrado('borrar')).toBe(false);
  });
  it('valida contraseña y correo', () => {
    expect(validarContrasena('abc', 'abc')).toMatch(/8/);
    expect(validarContrasena('abcdefgh', 'abcdefgh')).toMatch(/números/);
    expect(validarContrasena('abcd1234', 'abcd1235')).toMatch(/coinciden/);
    expect(validarContrasena('abcd1234', 'abcd1234')).toBeNull();
    expect(validarCorreo('ana@correo.com')).toBeNull();
    expect(validarCorreo('ana@correo')).not.toBeNull();
  });
});

describe('la hora de los avisos con horas de silencio', () => {
  it('espera a que termine el silencio', () => {
    expect(horaDeSalida(8, 21, 9)).toBe(9);
    expect(horaDeSalida(8, 22, 7)).toBe(8);
    expect(horaDeSalida(20, 18, 22)).toBe(22);
    expect(horaDeSalida(7, 22, 7)).toBe(7);
    expect(horaDeSalida(8, null, null)).toBe(8);
  });
});

describe('avisos cortos', () => {
  it('no repite en el cuerpo lo que ya dice el título', () => {
    expect(
      textoAviso({ tipo: 'presupuesto_80', titulo: 'Salidas: vas por el 84 %', cuerpo: 'x' }),
    ).toEqual({ titulo: 'Salidas', cuerpo: 'Ya usaste el 84 % de lo planificado.' });
    expect(
      textoAviso({
        tipo: 'presupuesto_80',
        titulo: 'Alquiler o hipoteca: llegaste al 100 %',
        cuerpo: 'Ya usaste todo lo planificado para este mes.',
      }),
    ).toEqual({ titulo: 'Alquiler o hipoteca', cuerpo: 'Ya usaste todo lo planificado.' });
    expect(
      textoAviso({ tipo: 'meta_riesgo', titulo: 'Viaje a Madrid va atrasada', cuerpo: 'x' }).titulo,
    ).toBe('Viaje a Madrid');
    expect(
      textoAviso({ tipo: 'cuota_san', titulo: 'Cuota · SAN del trabajo', cuerpo: 'Es mañana.' }),
    ).toEqual({ titulo: 'SAN del trabajo', cuerpo: 'La cuota es mañana.' });
  });
  it('lo que no conoce lo deja igual', () => {
    const a = { tipo: 'otro', titulo: 'Hola', cuerpo: 'Algo' };
    expect(textoAviso(a)).toEqual({ titulo: 'Hola', cuerpo: 'Algo' });
  });
});
