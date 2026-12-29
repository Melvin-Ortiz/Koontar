import { describe, expect, it } from 'vitest';

import { aMensaje, ErrorParaPersona, SERVIDOR_CAIDO, tipoError } from './errores';

describe('sin red se reconoce en cada navegador y teléfono', () => {
  it.each([
    'TypeError: Failed to fetch',
    'TypeError: Load failed',
    'NetworkError when attempting to fetch resource.',
    'Network request failed',
    'The network connection was lost.',
    'The Internet connection appears to be offline.',
    'Unable to resolve host "x.supabase.co": No address associated with hostname',
    'timeout',
  ])('%s', (m) => {
    expect(tipoError(new Error(m))).toBe('sin_conexion');
  });
});

describe('el resto', () => {
  it('el servidor caído no es falta de red', () => {
    expect(tipoError({ message: `Error: ${SERVIDOR_CAIDO}` })).toBe('servidor');
    expect(aMensaje({ message: `Error: ${SERVIDOR_CAIDO}` })).toContain('no responde');
  });
  it('sesión, permiso y rechazos', () => {
    expect(tipoError(new Error('JWT expired'))).toBe('sesion');
    expect(tipoError(new Error('sin_acceso'))).toBe('permiso');
    expect(tipoError(new Error('monto_invalido'))).toBe('otro');
    expect(aMensaje(new Error('monto_invalido'))).toBe('Ese monto no es válido.');
  });
  it('nunca se muestra un error crudo', () => {
    expect(aMensaje(new Error('PGRST999 weird'))).toBe('Algo salió mal. Vuelve a intentarlo.');
  });
});

it('un mensaje escrito para la persona se enseña tal cual; uno técnico, no', () => {
  const falta = 'Para seguir, acepta los términos y la política de privacidad.';
  expect(aMensaje(new ErrorParaPersona(falta))).toBe(falta);
  expect(aMensaje(new Error('Cannot read properties of undefined'))).toBe(
    'Algo salió mal. Vuelve a intentarlo.',
  );
});
