// Piezas de interfaz del área Plan, hechas solo con la biblioteca de UI.
import { estadoMeta, fechas, proporcion, type Fecha } from '@koontar/core';
import { Children, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import type { CuentaConSaldo, Meta } from '@/lib/tipos';
import { Barra, BotonIcono, Insignia, Tarjeta, Texto, IconoCategoria } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { hapticos } from '@/ui/hapticos';
import { ICONOS_CATEGORIA, Icono, type NombreIcono } from '@/ui/iconos';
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
          <IconoCategoria nombre={meta.icono} tamano={24} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto rol="cuerpoFuerte" lineas={2}>
              {meta.nombre}
            </Texto>
            <Texto rol="nota" tono="tenue">
              {meta.fecha_objetivo
                ? `Para el ${fechaLarga(meta.fecha_objetivo)}`
                : 'Sin fecha límite'}
            </Texto>
          </View>
          <Insignia etiqueta={info.texto} tono={info.tono} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
          <Monto valor={meta.apartado} moneda={moneda} rol="cifraGrande" decimales={false} />
          <Texto rol="etiqueta" tono="suave">
            de {textoMonto(meta.objetivo, moneda, { decimales: false })} · {pct} %
          </Texto>
        </View>
        <Barra
          valor={proporcion(meta.apartado, meta.objetivo)}
          tono={e.estado === 'en_riesgo' ? 'aviso' : 'entrada'}
          etiqueta={`Progreso de ${meta.nombre}: ${pct} %`}
        />
        {completa && e.aportePorPeriodo ? (
          <Texto rol="nota" tono="suave">
            Aparta unos {textoMonto(e.aportePorPeriodo, moneda, { decimales: false })} al mes para
            llegar a tiempo.
          </Texto>
        ) : null}
      </View>
    </Tarjeta>
  );
}

/** Elegir un icono de la lista cerrada. */
export function SelectorIcono({
  valor,
  alCambiar,
}: {
  valor: string;
  alCambiar: (v: NombreIcono) => void;
}) {
  const t = useTema();
  return (
    <View style={{ gap: 8 }}>
      <Texto rol="etiqueta" tono="suave">
        Icono
      </Texto>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Icono de la meta"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
      >
        {ICONOS_CATEGORIA.map((n) => {
          const activo = n === valor;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={n.replace(/-/g, ' ')}
              accessibilityState={{ checked: activo }}
              onPress={() => {
                hapticos.toque();
                alCambiar(n);
              }}
              style={{
                width: 44,
                height: 44,
                borderRadius: t.radio.md,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: activo ? t.c.primario : 'transparent',
                boxShadow: activo ? undefined : t.sombra.control,
                backgroundColor: activo ? t.c.primarioSuave : t.c.superficie,
              }}
            >
              <Icono nombre={n} tamano={22} color={activo ? t.c.primario : t.c.textoSuave} />
            </Pressable>
          );
        })}
      </View>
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
