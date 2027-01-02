// Cómo se dibuja el dinero. El gasto no es rojo: va en el color del texto con signo menos;
// la entrada va en verde azulado con signo más. Con "ocultar montos", se ven puntos.
import { acortarMonto, formatear, type TextoMonto } from '@koontar/core';
import { tactilMinimo, type RolTexto } from '@koontar/tokens';
import { useState } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';

import { useGuia, type Guia } from './componentes';
import { hapticos } from './hapticos';
import { Icono } from './iconos';
import { Tocable, useConteo } from './movimiento';
import { cambiarPreferencias, preferencias, usePreferencias } from './preferencias';
import { useCorto } from './reparto';
import { simbolo } from './simbolo';
import { useTema } from './tema';

export { simbolo };

/** Texto de un monto, para lugares que no son componentes (etiquetas accesibles, avisos). */
export function textoMonto(
  monto: TextoMonto | null | undefined,
  moneda: string,
  opciones?: { signo?: boolean; decimales?: boolean },
) {
  // Con "ocultar montos", ninguna cifra se ve en los textos tampoco.
  if (preferencias().ocultarMontos) return sinCorte(`${simbolo(moneda)} ••••`);
  return sinCorte(formatear(monto ?? '0', { simbolo: simbolo(moneda), ...opciones }));
}

/** Espacio que no se parte: "RD$" nunca queda en una línea y la cifra en otra. */
const sinCorte = (texto: string) => texto.replace(/ /g, '\u00A0');

export function Monto({
  valor,
  moneda,
  rol = 'cifra',
  tipo = 'neutro',
  decimales = true,
  signo,
  estilo,
  ocultable = true,
  ajustar = false,
  corre = false,
  corto = false,
}: {
  valor: TextoMonto | null | undefined;
  moneda: string;
  rol?: RolTexto;
  /** entrada: verde azulado con +; salida: color de texto con −; neutro: como viene. */
  tipo?: 'neutro' | 'entrada' | 'salida' | 'peligro' | 'suave';
  decimales?: boolean;
  signo?: boolean;
  estilo?: StyleProp<TextStyle>;
  ocultable?: boolean;
  /** Achica la cifra para que quepa en una línea del ancho disponible (solo en columnas). */
  ajustar?: boolean;
  /** La cifra protagonista corre hasta su valor al aparecer o al cambiar. */
  corre?: boolean;
  /** Donde no hay sitio: "RD$ 6.6 M". Se oye entero. */
  corto?: boolean;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const { ocultarMontos } = usePreferencias();
  const real = String(valor ?? '0');
  const conteo = useConteo(corre ? Number(real) || 0 : 0);
  const v = corre && !conteo.quieto ? conteo.valor.toFixed(2) : real;
  const negativo = v.trim().startsWith('-');
  const abs = negativo ? v.trim().slice(1) : v;
  const mostrado =
    tipo === 'entrada'
      ? formatear(abs, { simbolo: simbolo(moneda), decimales, signo: signo ?? true })
      : tipo === 'salida'
        ? `${/[1-9]/.test(abs) ? '-' : ''}${formatear(abs, { simbolo: simbolo(moneda), decimales })}`
        : formatear(v, { simbolo: simbolo(moneda), decimales, signo });
  const color =
    tipo === 'entrada'
      ? t.c.entrada
      : tipo === 'peligro'
        ? t.c.peligro
        : tipo === 'suave'
          ? t.c.textoSuave
          : t.c.texto;
  const oculto = ocultable && ocultarMontos;
  const base = t.texto(rol);
  const entero = oculto ? sinCorte(`${simbolo(moneda)} ••••`) : sinCorte(mostrado);
  // En una tarjeta apretada se acorta; el lector de pantalla dice el monto entero.
  const segun = useCorto(entero, base as { fontSize?: number; fontFamily?: string });
  const texto = corto ? acortarMonto(entero) : segun;
  // Cada carácter de una cifra en negrita mide cerca de 0.58 de su tamaño.
  const tam =
    ajustar && ancho > 0 && typeof base.fontSize === 'number'
      ? Math.max(Math.min(base.fontSize, ancho / (texto.length * 0.58)), base.fontSize * 0.55)
      : null;
  // En las cifras grandes manda el número: el símbolo y los centavos van más pequeños.
  const grande = rol === 'cifraHeroe' || rol === 'cifraGrande';
  // En una fila, solo los centavos bajan de tamaño: el monto se lee de un golpe y ocupa menos.
  const fila = rol === 'cifra';
  const partes =
    (grande || fila) && !oculto ? /^([-+]?[^\d]*?\u00A0?)([\d,]+)(\.\d+)?$/.exec(texto) : null;
  const chico = {
    fontSize: Math.round(
      (tam ?? Number(base.fontSize)) * (rol === 'cifraHeroe' ? 0.52 : fila ? 0.8 : 0.66),
    ),
    letterSpacing: 0,
  };
  const cifra = (
    <Text
      accessibilityLabel={
        oculto
          ? 'Monto oculto'
          : (corre ? formatear(real, { simbolo: simbolo(moneda), decimales, signo }) : mostrado)
              .replace('-', 'menos ')
              .replace('+', 'más ')
      }
      numberOfLines={ajustar ? 1 : undefined}
      style={[
        base,
        { color },
        estilo,
        tam && typeof base.fontSize === 'number' && typeof base.lineHeight === 'number'
          ? { fontSize: tam, lineHeight: (base.lineHeight * tam) / base.fontSize }
          : null,
      ]}
    >
      {partes ? (
        <>
          <Text style={fila ? undefined : chico}>{partes[1]}</Text>
          {partes[2]}
          {partes[3] ? <Text style={chico}>{partes[3]}</Text> : null}
        </>
      ) : (
        texto
      )}
    </Text>
  );
  if (!ajustar) return cifra;
  return (
    <View style={{ width: '100%' }} onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
      {cifra}
    </View>
  );
}

/**
 * El título de la cifra principal con el ojo que esconde todos los montos en un toque, para
 * abrir Koontar delante de otra gente.
 */
export function TituloConOjo({ children, guia }: { children: string; guia?: Guia }) {
  const t = useTema();
  const { ocultarMontos } = usePreferencias();
  const ayuda = useGuia(guia, children, t.c.sobreTintaSuave);
  const linea = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginVertical: -8 }}>
      <Text style={[t.texto('apoyo'), { color: t.c.sobreTintaSuave }]}>{children}</Text>
      <Tocable
        accessibilityRole="button"
        accessibilityLabel={ocultarMontos ? 'Mostrar montos' : 'Ocultar montos'}
        hundir={0.88}
        onPress={() => {
          hapticos.toque();
          cambiarPreferencias({ ocultarMontos: !ocultarMontos });
        }}
        estilo={{
          width: tactilMinimo,
          height: tactilMinimo,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono
          nombre={ocultarMontos ? 'eye-slash' : 'eye'}
          tamano={20}
          color={t.c.sobreTintaSuave}
        />
      </Tocable>
      {ayuda.boton}
    </View>
  );
  if (!ayuda.panel) return linea;
  return (
    <View style={{ gap: t.esp.md }}>
      {linea}
      {ayuda.panel}
    </View>
  );
}
