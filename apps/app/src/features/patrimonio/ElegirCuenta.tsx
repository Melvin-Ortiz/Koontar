// Elegir una cuenta sabiendo cuánto hay en ella: fichas a la vista o un renglón que abre la lista.
import { comparar } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { sinTildes } from '@/lib/nombres';
import type { Categoria, CuentaConSaldo } from '@/lib/tipos';
import { Campo, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { FichasElegir, FilaElegir, type OpcionFicha } from '@/ui/formulario';
import type { NombreIcono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';

import { ICONO_TIPO, nombreConMoneda } from './logica';

/** Más de estas no se ven de un vistazo: van por páginas, o en una lista aparte en el teléfono. */
export const MUCHAS = 10;

/** Con más de dos páginas, pasar de una en una cansa: se busca por el nombre. */
export const PARA_BUSCAR = 16;

export const hallar = (cuentas: readonly CuentaConSaldo[], texto: string) => {
  const q = sinTildes(texto.trim());
  return q ? cuentas.filter((c) => sinTildes(c.nombre).includes(q)) : cuentas;
};

export function BuscarCuenta({
  value,
  onChangeText,
}: {
  value: string;
  onChangeText: (x: string) => void;
}) {
  return (
    <Campo
      etiqueta="Buscar por nombre"
      sinEtiqueta
      icono="search"
      placeholder="Buscar por nombre"
      value={value}
      onChangeText={onChangeText}
      maxLength={60}
    />
  );
}

export function NadaHallado() {
  return (
    <Texto rol="apoyo" tono="suave">
      Nada con ese nombre.
    </Texto>
  );
}

/** Lo que tiene, lo que debes o lo que te deben en una cuenta, en una línea. */
export function saldoDe(c: CuentaConSaldo): string {
  const signo = comparar(c.saldo, '0');
  if (c.tipo === 'por_cobrar')
    return signo > 0 ? `Te debe ${textoMonto(c.saldo, c.moneda)}` : 'Está al día';
  return signo < 0 && ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo)
    ? `Debes ${textoMonto(c.saldo.replace('-', ''), c.moneda)}`
    : textoMonto(c.saldo, c.moneda);
}

/** Categorías para una lista, cada una con su dibujo. */
export const listaCategorias = (
  categorias: readonly Pick<Categoria, 'id' | 'nombre' | 'icono'>[],
): OpcionFicha<string>[] =>
  categorias.map((c) => ({ valor: c.id, titulo: c.nombre, icono: c.icono as NombreIcono }));

/** Cuentas para una lista: cada una con lo que tiene o lo que debe. */
export const listaCuentas = (
  cuentas: readonly CuentaConSaldo[],
  monedaBase?: string,
): OpcionFicha<string>[] =>
  cuentas.map((c) => ({
    valor: c.id,
    titulo: c.nombre,
    detalle: saldoDe(c),
    icono: ICONO_TIPO[c.tipo] as NombreIcono,
    lectura: monedaBase ? nombreConMoneda(c, monedaBase) : undefined,
  }));

export function ElegirCuenta({
  etiqueta,
  cuentas,
  elegida,
  alElegir,
  monedaBase,
  extra = [],
  fila,
  caja,
  columnas,
  porPagina = 8,
  sinBuscar,
}: {
  etiqueta: string;
  cuentas: readonly CuentaConSaldo[];
  elegida: string | null;
  alElegir: (id: string) => void;
  monedaBase: string;
  /** Una respuesta que no es una cuenta ("Ya me lo debía"). */
  extra?: readonly OpcionFicha<string>[];
  /** Un renglón que abre la lista, en vez de todas a la vista. */
  fila?: boolean;
  caja?: boolean | 'hoja';
  columnas?: number;
  /** Menos por página cuando hay varios grupos uno debajo del otro. */
  porPagina?: number;
  /** Ya hay un buscador arriba, para todos los grupos. */
  sinBuscar?: boolean;
}) {
  // Con tantas que van por páginas, la que viene puesta abre la primera; no se mueve al elegir otra.
  const [puesta] = useState(elegida);
  const [busca, setBusca] = useState('');
  const conBuscar = !fila && !sinBuscar && cuentas.length > PARA_BUSCAR;
  const halladas = conBuscar ? hallar(cuentas, busca) : cuentas;
  const muchas = !fila && halladas.length > porPagina + 2;
  const lista = muchas
    ? [...halladas.filter((c) => c.id === puesta), ...halladas.filter((c) => c.id !== puesta)]
    : halladas;
  const opciones: OpcionFicha<string>[] = [
    ...listaCuentas(lista, monedaBase),
    // Por páginas, esa respuesta se queda a la vista en todas.
    ...(muchas ? [] : extra),
  ];
  if (fila)
    return (
      <FilaElegir
        etiqueta={etiqueta}
        vacio="Elegir cuenta"
        icono="wallet"
        opciones={opciones}
        valor={elegida}
        alElegir={alElegir}
        caja={caja}
      />
    );
  const fichas = (suyas: readonly OpcionFicha<string>[]) => (
    <FichasElegir
      etiqueta={etiqueta}
      opciones={suyas}
      elegidas={elegida ? [elegida] : []}
      alElegir={alElegir}
      columnas={columnas}
    />
  );
  const rejilla = muchas ? (
    <ListaPaginas
      // Cada búsqueda empieza por su primera página.
      key={busca}
      items={opciones}
      porPagina={porPagina}
      que="cuentas"
      enCaja={false}
      juntos={(suyas) => fichas([...suyas, ...extra])}
    />
  ) : (
    fichas(opciones)
  );
  if (!conBuscar) return rejilla;
  return (
    <View style={{ gap: 10 }}>
      <BuscarCuenta value={busca} onChangeText={setBusca} />
      {halladas.length === 0 ? <NadaHallado /> : rejilla}
    </View>
  );
}
