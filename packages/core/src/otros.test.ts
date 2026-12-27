import { describe, expect, it } from 'vitest';
import { calcularSalud } from './salud';
import { aPeticion, borradorInicial, recomendarVista, validarPaso } from './onboarding';
import { proyectar } from './proyeccion';
import { aMensaje, tipoError } from './errores';

describe('salud', () => {
  it('sin datos no inventa un score alto', () => {
    const s = calcularSalud({
      meses_con_datos: 0,
      ingreso_promedio: '0',
      gasto_promedio: '0',
      liquido: '0',
      deuda_total: '0',
      cuotas_mensuales: '0',
      credito_usado: '0',
      credito_limite: '0',
      fondo_emergencia: '0',
    });
    expect(s.score).toBeLessThan(50);
    expect(s.confianza).toBe('baja');
  });
  it('finanzas sanas', () => {
    const s = calcularSalud({
      meses_con_datos: 6,
      ingreso_promedio: '50000',
      gasto_promedio: '38000',
      liquido: '120000',
      deuda_total: '20000',
      cuotas_mensuales: '5000',
      credito_usado: '5000',
      credito_limite: '50000',
      fondo_emergencia: '0',
    });
    expect(s.score).toBeGreaterThanOrEqual(80);
    expect(s.nivel).toBe('fuerte');
  });
  it('señala lo primero que conviene mejorar', () => {
    const s = calcularSalud({
      meses_con_datos: 6,
      ingreso_promedio: '50000',
      gasto_promedio: '49000',
      liquido: '120000',
      deuda_total: '0',
      cuotas_mensuales: '0',
      credito_usado: '0',
      credito_limite: '0',
      fondo_emergencia: '0',
    });
    expect(s.siguientePaso?.clave).toBe('ahorro');
  });
});

describe('onboarding', () => {
  it('recomienda la vista', () => {
    expect(recomendarVista('nueva', 'todo')).toBe('sencilla');
    expect(recomendarVista('mucha', 'controlar')).toBe('completa');
  });
  it('valida cada paso y arma la petición', () => {
    const b = borradorInicial('America/Santo_Domingo');
    b.usa_dolares = true;
    expect(validarPaso('donde', b).tasa_usd).toBeDefined();
    b.tasa_usd = '60,50';
    expect(validarPaso('donde', b)).toEqual({});
    b.cuentas[0]!.saldo = '2,500';
    b.experiencia = 'nueva';
    b.objetivo = 'ahorrar';
    const p = aPeticion(b);
    expect(p.tasa_usd).toBe('60.50');
    expect(p.cuentas[0]?.saldo).toBe('2500.00');
    expect(p.vista).toBe('sencilla');
  });
});

describe('proyección', () => {
  it('detecta cuándo el saldo queda negativo', () => {
    const r = proyectar(
      '1000',
      [
        { fecha: '2027-01-03', tipo: 'recurrente', titulo: 'Luz', monto: '-1500', moneda: 'DOP' },
        { fecha: '2027-01-05', tipo: 'recurrente', titulo: 'Cobro', monto: '20000', moneda: 'DOP' },
        { fecha: '2027-01-04', tipo: 'recurrente', titulo: 'Netflix', monto: '-10', moneda: 'USD' },
      ],
      '2027-01-01',
      '2027-01-06',
      'DOP',
      { USD: '60' },
    );
    expect(r.quedaNegativo).toBe(true);
    expect(r.fechaMinimo).toBe('2027-01-04');
    expect(r.minimo).toBe('-1100.00');
    expect(r.puntos).toHaveLength(6);
  });
});

describe('errores', () => {
  it('traduce los códigos del servidor', () => {
    expect(aMensaje({ message: 'periodo_cerrado' })).toMatch(/cerrado/);
    expect(aMensaje({ message: 'monto_invalido:monto' })).toBe('Ese monto no es válido.');
    expect(aMensaje(new Error('Failed to fetch'))).toMatch(/conexión/);
    expect(aMensaje('lo que sea')).toBe('Algo salió mal. Vuelve a intentarlo.');
    expect(tipoError(new Error('Network request failed'))).toBe('sin_conexion');
  });
});
