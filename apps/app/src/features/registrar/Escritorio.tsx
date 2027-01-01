// Registrar en PC: el monto arriba de su tarjeta, como en el resto de la app, y las cuentas con su
// saldo a la vista. En el teléfono estas piezas no se usan.
import { comparar } from '@koontar/core';
import { type ReactNode } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { nombreConMoneda } from '@/features/patrimonio/logica';
import type { CuentaConSaldo } from '@/lib/tipos';
import { FondoMonto } from '@/ui/cinta';
import { Texto } from '@/ui/componentes';
import { simbolo, textoMonto } from '@/ui/dinero';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { TemaOscuro, useTema } from '@/ui/tema';

type DatosMonto = {
  titulo: string;
  /** Con comas, tal como se escribe; vacío si no hay nada. */
  valor: string;
  alEscribir: (x: string) => void;
  alEnviar: () => void;
  moneda: string;
  alCambiarMoneda?: () => void;
  entrada: boolean;
  error?: string;
  /** Lo que se cobra en la moneda de la cuenta, si el monto está en otra. */
  cobro?: { texto: string; lectura: string; alCorregir: () => void };
  /** Mide lo mismo que el primer apartado de al lado: las dos líneas quedan a la misma altura. */
  alto: number;
  /** La postura del dibujo: cada clase de movimiento tiene la suya. */
  giro?: number;
  /** Qué pasa con la cuenta: cuánto hay y cuánto queda. */
  efecto?: { texto: string; alerta: boolean } | null;
};

/** El monto, sobre el mismo fondo que las demás cifras que mandan en la app. */
export function MontoEscritorio(p: DatosMonto) {
  const t = useTema();
  return (
    <View
      style={{
        borderTopLeftRadius: t.radio.lg,
        borderTopRightRadius: t.radio.lg,
        overflow: 'hidden',
        minHeight: p.alto,
      }}
    >
      <FondoMonto giro={p.giro} />
      <TemaOscuro>
        <CuerpoMonto {...p} />
      </TemaOscuro>
    </View>
  );
}

function CuerpoMonto({
  titulo,
  valor,
  alEscribir,
  alEnviar,
  moneda,
  alCambiarMoneda,
  entrada,
  error,
  cobro,
  efecto,
}: DatosMonto) {
  const t = useTema();
  return (
    <View
      style={{
        flexGrow: 1,
        justifyContent: 'space-between',
        paddingHorizontal: t.esp.xl,
        paddingTop: 14,
        paddingBottom: 18,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 44,
        }}
      >
        <Texto rol="etiqueta" tono="suave">
          {titulo}
        </Texto>
        {alCambiarMoneda ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Moneda del monto: ${moneda}. Cambiar`}
            onPress={alCambiarMoneda}
            hitSlop={4}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 38,
              paddingLeft: 14,
              paddingRight: 10,
              borderRadius: t.radio.md,
              backgroundColor: t.c.paneles.base[hovered ? 0 : 2],
              borderWidth: 1,
              borderColor: t.c.tintaLinea,
            })}
          >
            <Texto rol="etiqueta" estilo={{ fontFamily: t.fuente('seminegrita') }}>
              {moneda}
            </Texto>
            <Icono nombre="caret-down" tamano={14} color={t.c.textoSuave} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Texto rol="cifraGrande" tono="suave">
          {simbolo(moneda)}
        </Texto>
        <TextInput
          autoFocus
          value={valor}
          onChangeText={alEscribir}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={t.c.textoTenue}
          accessibilityLabel="Monto"
          onSubmitEditing={alEnviar}
          style={[
            t.texto('cifraHeroe'),
            {
              flex: 1,
              minWidth: 0,
              minHeight: 64,
              color: entrada ? t.c.entrada : t.c.texto,
              ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as object) : null),
            },
          ]}
        />
      </View>
      {cobro ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cobro.lectura}
          onPress={cobro.alCorregir}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Texto rol="cuerpo">{cobro.texto}</Texto>
          <Icono nombre="pencil" tamano={16} color={t.c.textoSuave} />
        </Pressable>
      ) : null}
      <View style={{ gap: 12 }}>
        <View style={{ height: 1, backgroundColor: t.c.borde }} />
        <Texto
          rol="apoyo"
          color={error || efecto?.alerta ? t.c.peligroSobreTinta : t.c.textoSuave}
          rolAccesible={error ? 'alert' : undefined}
          lineas={1}
        >
          {error ?? efecto?.texto ?? ' '}
        </Texto>
      </View>
    </View>
  );
}

/** Lo que tiene o lo que debe una cuenta, en una línea. */
function saldoDe(c: CuentaConSaldo): string {
  return comparar(c.saldo, '0') < 0 && ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo)
    ? `Debes ${textoMonto(c.saldo.replace('-', ''), c.moneda)}`
    : textoMonto(c.saldo, c.moneda);
}

/** Una cuenta por ficha, con su saldo: se elige sabiendo cuánto hay. */
export function FichasCuenta({
  etiqueta,
  cuentas,
  elegida,
  alElegir,
  iconoDe,
  monedaBase,
}: {
  etiqueta: string;
  cuentas: CuentaConSaldo[];
  elegida: string | null;
  alElegir: (id: string) => void;
  iconoDe: (c: CuentaConSaldo) => NombreIcono;
  monedaBase: string;
}) {
  const t = useTema();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={etiqueta}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {cuentas.map((c) => {
        const activa = c.id === elegida;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="radio"
            aria-checked={activa}
            accessibilityLabel={`${nombreConMoneda(c, monedaBase)}, ${saldoDe(c)}`}
            onPress={() => {
              hapticos.toque();
              alElegir(c.id);
            }}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
              width:
                Platform.OS === 'web' ? ('calc((100% - 8px) / 2)' as unknown as number) : '48%',
              minHeight: 62,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 12,
              borderRadius: t.radio.md,
              borderWidth: 2,
              borderColor: activa ? t.c.primario : 'transparent',
              backgroundColor: activa ? t.c.primarioSuave : hovered ? t.c.superficieAlt : t.c.fondo,
            })}
          >
            <Icono nombre={iconoDe(c)} tamano={22} color={activa ? t.c.primario : t.c.textoSuave} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="etiqueta" lineas={1}>
                {c.nombre}
              </Texto>
              <Texto rol="nota" tono="suave" lineas={1} estilo={{ fontVariant: ['tabular-nums'] }}>
                {saldoDe(c)}
              </Texto>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Las dos columnas de la pantalla: cabecera, tarjetas y pie las comparten y así se alinean. */
export function DosColumnas({
  izquierda,
  derecha,
  centradas,
}: {
  izquierda: ReactNode;
  derecha: ReactNode;
  centradas?: boolean;
}) {
  const t = useTema();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: t.esp.xl,
        alignItems: centradas ? 'center' : 'stretch',
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>{izquierda}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{derecha}</View>
    </View>
  );
}

/** Los apartados de una tarjeta del formulario, separados por una línea. */
export function Apartados({
  children,
  alMedirPrimero,
}: {
  children: ReactNode[];
  alMedirPrimero?: (alto: number) => void;
}) {
  const t = useTema();
  const visibles = children.filter((x) => x !== null && x !== undefined && x !== false);
  return (
    <View style={{ flexGrow: 1, paddingHorizontal: t.esp.xl }}>
      {visibles.map((x, k) => (
        <View
          key={k}
          onLayout={
            k === 0 && alMedirPrimero
              ? (e) => alMedirPrimero(e.nativeEvent.layout.height)
              : undefined
          }
          style={{
            gap: t.esp.lg,
            paddingVertical: 20,
            borderTopWidth: k > 0 ? 1 : 0,
            borderTopColor: t.c.divisor,
          }}
        >
          {x}
        </View>
      ))}
    </View>
  );
}

/** Al pie, bajo la primera columna: lo que se va a guardar, dicho de corrido. */
export function ResumenRegistro({ monto, detalle }: { monto: string; detalle: string }) {
  return (
    <View accessibilityLiveRegion="polite">
      <Texto rol="cuerpoFuerte" lineas={1} estilo={{ fontVariant: ['tabular-nums'] }}>
        {monto}
      </Texto>
      <Texto rol="nota" tono="suave" lineas={1}>
        {detalle}
      </Texto>
    </View>
  );
}
