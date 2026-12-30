// Piezas de interfaz del área Plan, hechas solo con la biblioteca de UI.
import { estadoMeta, fechas, proporcion, type Fecha } from '@koontar/core';
import { Children, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { CuentaConSaldo, Meta } from '@/lib/tipos';
import {
  Barra,
  BotonIcono,
  Etiqueta,
  FichaIcono,
  Insignia,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { CuadriculaIconos } from '@/ui/cuadricula';
import { Monto, textoMonto } from '@/ui/dinero';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { rejilla } from '@/ui/ventana';

import { ESTADO_META, nombrePeriodo } from './logica';

/** Rejilla que llena el ancho disponible: una columna en teléfono, dos o más si cabe. */
export function Rejilla({
  children,
  minimo = 300,
  maximo = 2,
}: {
  children: ReactNode;
  minimo?: number;
  maximo?: number;
}) {
  const t = useTema();
  const [ancho, setAncho] = useState(0);
  const hijos = Children.toArray(children);
  const { columnas, celda } = rejilla(Math.max(ancho, 1), minimo, t.esp.md, maximo);
  return (
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.md }}
    >
      {hijos.map((h, i) => (
        <View key={i} style={{ width: ancho === 0 || columnas === 1 ? '100%' : celda }}>
          {h}
        </View>
      ))}
    </View>
  );
}

/** Navegación entre meses: anterior, nombre del mes y siguiente. */
export function NavegadorMes({
  periodo,
  alCambiar,
  maximo,
  minimo,
}: {
  periodo: string;
  alCambiar: (delta: number) => void;
  maximo?: string;
  minimo?: string;
}) {
  const nombre = nombrePeriodo(periodo);
  const puedeSiguiente = !maximo || periodo < maximo;
  const puedeAnterior = !minimo || periodo > minimo;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {puedeAnterior ? (
        <BotonIcono icono="caret-left" etiqueta="Mes anterior" alPresionar={() => alCambiar(-1)} />
      ) : (
        <View style={{ width: 44 }} />
      )}
      <View style={{ minWidth: 140, alignItems: 'center' }} accessibilityLiveRegion="polite">
        <Texto rol="cuerpoFuerte">{nombre}</Texto>
      </View>
      {puedeSiguiente ? (
        <BotonIcono icono="caret-right" etiqueta="Mes siguiente" alPresionar={() => alCambiar(1)} />
      ) : (
        <View style={{ width: 44 }} />
      )}
    </View>
  );
}

/** Tarjeta de una meta: icono, nombre, progreso con barra y estado en texto. */
export function TarjetaMeta({
  meta,
  moneda,
  hoy,
  completa,
  alPresionar,
}: {
  meta: Meta;
  moneda: string;
  hoy: Fecha;
  completa: boolean;
  alPresionar: () => void;
}) {
  const t = useTema();
  const e = estadoMeta({
    objetivo: meta.objetivo,
    apartado: meta.apartado,
    creada: meta.creado_en.slice(0, 10),
    fechaObjetivo: meta.fecha_objetivo,
    hoy,
  });
  const info = ESTADO_META[e.estado];
  const pct = Math.round(proporcion(meta.apartado, meta.objetivo) * 100);
  return (
    <Tarjeta
      alPresionar={alPresionar}
      etiqueta={`${meta.nombre}: ${textoMonto(meta.apartado, moneda, { decimales: false })} de ${textoMonto(meta.objetivo, moneda, { decimales: false })}, ${info.texto}`}
    >
      <View style={{ gap: t.esp.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
          <FichaIcono nombre={meta.icono} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto rol="cuerpoFuerte" lineas={2}>
              {meta.nombre}
            </Texto>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
              <View style={{ flex: 1 }}>
                <Texto rol="nota" tono="tenue" lineas={t.escalaLetra > 1 ? 3 : 2}>
                  {meta.fecha_objetivo
                    ? `Para ${fechas.nombreMes(meta.fecha_objetivo)}`
                    : 'Sin fecha límite'}
                </Texto>
              </View>
              <Insignia etiqueta={info.texto} tono={info.tono} />
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
          <Monto valor={meta.apartado} moneda={moneda} rol="cifraGrande" decimales={false} />
          <Texto rol="apoyo" tono="suave">
            de {textoMonto(meta.objetivo, moneda, { decimales: false })} · {pct} %
          </Texto>
        </View>
        <Barra
          valor={proporcion(meta.apartado, meta.objetivo)}
          tono={e.estado === 'en_riesgo' ? 'aviso' : 'entrada'}
          motiva
          etiqueta={`Progreso de ${meta.nombre}: ${pct} %`}
        />
        {completa && e.aportePorPeriodo ? (
          <Texto rol="nota" tono="suave">
            Aparta {textoMonto(e.aportePorPeriodo, moneda, { decimales: false })} al mes y llegas.
          </Texto>
        ) : null}
      </View>
    </Tarjeta>
  );
}

/** Elegir un icono de la lista cerrada. */
const ICONOS_META = [
  'target',
  'piggy-bank',
  'airplane',
  'house',
  'car',
  'graduation-cap',
  'gift',
  'laptop',
  'confetti',
] as const satisfies readonly NombreIcono[];

export function SelectorIcono({
  valor,
  alCambiar,
}: {
  valor: string;
  alCambiar: (v: NombreIcono) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Etiqueta>Ícono</Etiqueta>
      <CuadriculaIconos
        etiqueta="Ícono de la meta"
        valor={valor}
        alCambiar={alCambiar}
        primero={ICONOS_META}
      />
    </View>
  );
}

export function iconoCuenta(c: Pick<CuentaConSaldo, 'tipo'>): NombreIcono {
  return (
    {
      efectivo: 'money',
      banco: 'bank',
      ahorro: 'piggy-bank',
      tarjeta: 'credit-card',
      prestamo: 'bank',
      certificado: 'vault',
      inversion: 'chart-line-up',
      bien: 'house',
      otra_deuda: 'handshake',
      san: 'users-three',
      por_cobrar: 'hand-coins',
    } as const
  )[c.tipo];
}

/** Cuentas desde las que se puede pagar o a las que puede entrar dinero. */
export function cuentasOperables(cuentas: readonly CuentaConSaldo[] | undefined): CuentaConSaldo[] {
  return (cuentas ?? []).filter(
    (c) => !['prestamo', 'bien', 'san', 'certificado', 'otra_deuda', 'por_cobrar'].includes(c.tipo),
  );
}

/** "15 de marzo de 2027". */
export function fechaLarga(f: Fecha): string {
  return `${fechas.partes(f).dia} de ${fechas.nombreMes(f).replace(' ', ' de ')}`;
}
