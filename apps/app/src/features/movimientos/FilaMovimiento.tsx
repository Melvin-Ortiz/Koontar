// Una fila de la lista de movimientos y los catálogos (cuentas, categorías, etiquetas) que
// necesita para nombrar cada cosa. La usan la lista, la vista de dos columnas y la búsqueda.
import { useMemo } from 'react';
import { View } from 'react-native';

import { useCategorias, useCuentas, useEtiquetas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto as acortar } from '@/lib/nombres';
import type { Categoria, CuentaConSaldo, Etiqueta, MovimientoFila } from '@/lib/tipos';
import { Boton, BotonIcono, Fila } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import type { NombreIcono } from '@/ui/iconos';
import { usePreferencias } from '@/ui/preferencias';
import { useVentana } from '@/ui/ventana';

import { esDevolucion, NOMBRE_TIPO, partirCuota, resumir } from './logica';

export type Catalogos = {
  cuentas: Map<string, CuentaConSaldo>;
  categorias: Map<string, Categoria>;
  etiquetas: Map<string, Etiqueta>;
};

/** Cuentas (también archivadas: un movimiento viejo puede ser de una), categorías y etiquetas por id. */
export function useCatalogos(): Catalogos & { cargando: boolean } {
  const cuentas = useCuentas(true);
  const categorias = useCategorias();
  const etiquetas = useEtiquetas();
  return useMemo(
    () => ({
      cuentas: new Map((cuentas.data ?? []).map((c) => [c.id, c])),
      categorias: new Map((categorias.data ?? []).map((c) => [c.id, c])),
      etiquetas: new Map((etiquetas.data ?? []).map((e) => [e.id, e])),
      cargando: cuentas.isPending || categorias.isPending,
    }),
    [cuentas.data, categorias.data, etiquetas.data, cuentas.isPending, categorias.isPending],
  );
}

const ICONO_TIPO: Record<MovimientoFila['tipo'], NombreIcono> = {
  gasto: 'arrow-up',
  ingreso: 'arrow-down',
  transferencia: 'transfer',
  pago_deuda: 'credit-card',
  ajuste: 'sliders',
  apertura: 'flag',
};

/** Título visible de un movimiento: descripción, comercio, su categoría o su tipo. */
export function tituloMovimiento(m: MovimientoFila, cat: Catalogos): string {
  const primera = m.categorias[0] ? cat.categorias.get(m.categorias[0].categoria_id) : undefined;
  return (
    m.descripcion ??
    m.comercio ??
    (esDevolucion(m) ? 'Devolución' : m.categorias.length === 1 ? primera?.nombre : undefined) ??
    NOMBRE_TIPO[m.tipo]
  );
}

export function iconoMovimiento(m: MovimientoFila, cat: Catalogos): NombreIcono | string {
  if ((m.tipo === 'gasto' || m.tipo === 'ingreso') && m.categorias.length === 1) {
    return cat.categorias.get(m.categorias[0]!.categoria_id)?.icono ?? ICONO_TIPO[m.tipo];
  }
  return ICONO_TIPO[m.tipo];
}

/** Línea de debajo: estado, categoría (o reparto) y cuentas. */
export function subtituloMovimiento(m: MovimientoFila, cat: Catalogos, corto = false): string {
  const r = resumir(m);
  const partes: string[] = [];
  if (m.estado === 'por_confirmar') {
    // En el teléfono, el icono ya dice la categoría: lo que falta decir es que espera.
    if (corto) return 'Por confirmar';
    partes.push('Por confirmar');
  }
  if (esDevolucion(m) && (m.descripcion || m.comercio)) partes.push('Devolución');
  if (m.tipo === 'gasto' || m.tipo === 'ingreso') {
    if (m.categorias.length > 1) partes.push(`Dividido en ${m.categorias.length} categorías`);
    else if (m.descripcion || m.comercio) {
      const c = m.categorias[0] ? cat.categorias.get(m.categorias[0].categoria_id) : undefined;
      if (c) partes.push(c.nombre);
    }
  }
  const origen = r.origen ? cat.cuentas.get(r.origen)?.nombre : undefined;
  const destino = r.destino ? cat.cuentas.get(r.destino)?.nombre : undefined;
  if (m.tipo === 'ajuste' || m.tipo === 'apertura') partes.push(origen ?? NOMBRE_TIPO[m.tipo]);
  else if (origen && destino)
    partes.push(`${acortar(origen, corto ? 18 : 32)} a ${acortar(destino, corto ? 18 : 32)}`);
  else if (m.tipo !== 'gasto' && m.tipo !== 'ingreso' && (m.descripcion || m.comercio))
    partes.push(NOMBRE_TIPO[m.tipo]);
  // En el teléfono basta con la categoría: la cuenta se ve al abrirlo.
  else if (origen && !(corto && partes.length > 0)) partes.push(origen);
  return partes.join(' · ');
}

export function FilaMovimiento({
  m,
  cat,
  alPresionar,
  seleccionada,
  accion,
}: {
  m: MovimientoFila;
  cat: Catalogos;
  alPresionar?: () => void;
  seleccionada?: boolean;
  accion?: { etiqueta: string; alPresionar: () => void; cargando?: boolean; icono?: NombreIcono };
}) {
  const v = useVentana();
  const { moneda: base } = useEspacio();
  const { ocultarMontos } = usePreferencias();
  const r = resumir(m);
  // Corregir un saldo no es ganar dinero: sin el verde de lo que entra.
  const ajuste = m.tipo === 'ajuste' || m.tipo === 'apertura';
  const moneda = (r.origen ? cat.cuentas.get(r.origen)?.moneda : undefined) ?? base;
  const { titulo, cuota } = partirCuota(tituloMovimiento(m, cat));
  const subtitulo = [cuota, subtituloMovimiento(m, cat, !v.amplia)].filter(Boolean).join(' · ');
  const signo =
    r.sentido === 'entrada' ? 'entrada de ' : r.sentido === 'salida' ? 'salida de ' : '';
  const etiqueta = [
    titulo,
    subtitulo,
    ocultarMontos ? 'monto oculto' : `${signo}${textoMonto(r.monto, moneda)}`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Fila
      titulo={titulo}
      unaLinea
      flecha={false}
      subtitulo={subtitulo || undefined}
      icono={iconoMovimiento(m, cat)}
      valor={
        <Monto
          valor={r.monto}
          moneda={moneda}
          tipo={ajuste && r.sentido === 'entrada' ? 'neutro' : r.sentido}
          signo={ajuste || undefined}
        />
      }
      valorSub={
        m.moneda_original && m.monto_original
          ? textoMonto(m.monto_original, m.moneda_original)
          : undefined
      }
      alPresionar={alPresionar}
      seleccionada={seleccionada}
      etiquetaAccesible={etiqueta}
      finTocable={!!accion}
      fin={
        // En el teléfono, con la palabra entera no cabría el nombre del movimiento.
        accion?.icono && !v.amplia ? (
          <BotonIcono
            icono={accion.icono}
            etiqueta={`${accion.etiqueta}: ${titulo}`}
            activo
            alPresionar={() => {
              if (!accion.cargando) accion.alPresionar();
            }}
          />
        ) : accion ? (
          <View>
            <Boton
              variante="secundario"
              etiqueta={accion.etiqueta}
              icono={accion.icono}
              cargando={accion.cargando}
              etiquetaAccesible={`${accion.etiqueta}: ${titulo}`}
              alPresionar={accion.alPresionar}
            />
          </View>
        ) : undefined
      }
    />
  );
}
