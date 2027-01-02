import { describe, expect, it } from 'vitest';

import { limpiar, ponerCursor, trasCursor } from './entrada';

const v = (...a: Parameters<typeof limpiar>) => limpiar(...a).valor;

describe('lo que entra en cada campo', () => {
  it('un monto: cifras y dos decimales, sin comas ni letras', () => {
    expect(v('dinero', '65000')).toBe('65000');
    expect(v('dinero', '65,0001')).toBe('650001');
    expect(v('dinero', '12abc5')).toBe('125');
    expect(v('dinero', '12.345')).toBe('12.34');
    expect(v('dinero', '1.2.3')).toBe('1.23');
    expect(v('dinero', '.5')).toBe('0.5');
    expect(v('dinero', '007')).toBe('7');
    expect(v('dinero', '-50')).toBe('50');
    expect(v('dinero', '-50', { conSigno: true })).toBe('-50');
    expect(v('dinero', '1'.repeat(20))).toHaveLength(12);
  });
  it('la coma del teclado del iPhone es el punto', () => {
    expect(v('dinero', '1250,')).toBe('1250.');
    expect(v('dinero', '1,250,')).toBe('1250.');
  });
  it('lo pegado con formato se entiende', () => {
    expect(v('dinero', 'RD$ 1,250.50')).toBe('1250.50');
    expect(v('dinero', '1.250,50')).toBe('1250.50');
    expect(v('dinero', '1.250.000')).toBe('1250000');
    expect(limpiar('dinero', 'RD$ 1,250.50').quitado).toBe(false);
    expect(limpiar('dinero', '12a').quitado).toBe(true);
  });
  it('una tasa lleva cuatro decimales y un porcentaje dos', () => {
    expect(v('tasa', '63.12345')).toBe('63.1234');
    expect(v('porcentaje', '60%')).toBe('60');
    expect(v('porcentaje', '12345')).toBe('123');
  });
  it('un día no pasa de 31: el número que sobra no entra', () => {
    expect(v('entero', '31', { maximo: 31 })).toBe('31');
    expect(v('entero', '45', { maximo: 31 }, '4')).toBe('4');
    expect(v('entero', '1.5')).toBe('1');
    expect(limpiar('entero', '1.5').quitado).toBe(true);
  });
  it('un nombre son letras, con acentos y apellidos compuestos', () => {
    expect(v('persona', "María Núñez-O'Brien Jr.")).toBe("María Núñez-O'Brien Jr.");
    expect(v('persona', 'Ana123<>$')).toBe('Ana');
    expect(v('persona', '李小龍')).toBe('李小龍');
  });
  it('un título acepta cifras y puntuación, no signos raros', () => {
    expect(v('titulo', 'Nevera 2.0 (50%), ¡ya!')).toBe('Nevera 2.0 (50%), ¡ya!');
    expect(v('titulo', 'Casa<script>{}|~')).toBe('Casascript');
    // Lo que ya trajo el banco no se pierde al corregir otra cosa.
    expect(v('titulo', 'PAYPAL *NETFLIX x', {}, 'PAYPAL *NETFLIX')).toBe('PAYPAL *NETFLIX x');
  });
  it('un correo no lleva espacios', () => {
    expect(v('correo', ' ana @koontar.test ')).toBe('ana@koontar.test');
    expect(v('correo', 'ana+casa@koontar.test')).toBe('ana+casa@koontar.test');
  });
  it('el código son seis números, aunque venga con espacios', () => {
    expect(v('codigo', '123 4567')).toBe('123456');
  });
});

describe('el cursor al arreglar lo escrito', () => {
  it('se queda donde iba, contando desde el final', () => {
    const puesto: number[] = [];
    const campo = { selectionStart: 3, setSelectionRange: (a: number | null) => puesto.push(a!) };
    const tras = trasCursor(campo as never, '1234567');
    expect(tras).toBe(4);
    ponerCursor(campo as never, '1,234,567'.length - tras!);
    expect(puesto).toEqual([5]);
  });
  it('en un campo de correo no lo mueve: el navegador da error y no se podría entrar', () => {
    const correo = {
      selectionStart: null,
      setSelectionRange: () => {
        throw new Error('InvalidStateError');
      },
    };
    expect(trasCursor(correo as never, 'ana@correo.com')).toBeNull();
    expect(() => ponerCursor(correo as never, 4)).not.toThrow();
  });
});
