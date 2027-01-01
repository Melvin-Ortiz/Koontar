// Elegir una cuenta sabiendo cuánto hay en ella: fichas a la vista o un renglón que abre la lista.
import { comparar } from '@koontar/core';

import type { CuentaConSaldo } from '@/lib/tipos';
import { textoMonto } from '@/ui/dinero';
import { FichasElegir, FilaElegir, type OpcionFicha } from '@/ui/formulario';
import type { NombreIcono } from '@/ui/iconos';

import { ICONO_TIPO, nombreConMoneda } from './logica';

/** Lo que tiene, lo que debes o lo que te deben en una cuenta, en una línea. */
export function saldoDe(c: CuentaConSaldo): string {
  const signo = comparar(c.saldo, '0');
  if (c.tipo === 'por_cobrar')
    return signo > 0 ? `Te debe ${textoMonto(c.saldo, c.moneda)}` : 'Está al día';
  return signo < 0 && ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo)
    ? `Debes ${textoMonto(c.saldo.replace('-', ''), c.moneda)}`
    : textoMonto(c.saldo, c.moneda);
}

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
  caja?: boolean;
  columnas?: number;
}) {
  const opciones: OpcionFicha<string>[] = [
    ...cuentas.map((c) => ({
      valor: c.id,
      // Con el saldo al lado, la moneda ya se ve.
      titulo: c.nombre,
      detalle: saldoDe(c),
      icono: ICONO_TIPO[c.tipo] as NombreIcono,
      lectura: nombreConMoneda(c, monedaBase),
    })),
    ...extra,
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
  return (
    <FichasElegir
      etiqueta={etiqueta}
      opciones={opciones}
      elegidas={elegida ? [elegida] : []}
      alElegir={alElegir}
      columnas={columnas}
    />
  );
}
