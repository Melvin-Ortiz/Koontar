// Lo que sale de leer un estado de cuenta, venga de un PDF, una foto, un Excel, un CSV o un
// OFX. Un solo formato para todos: la pantalla de importar no sabe de qué archivo salió.
//
// Regla de signos: todo se mira desde el bolsillo de la persona. Negativo es dinero que sale
// o deuda que crece; positivo es dinero que entra o deuda que baja. En una tarjeta el saldo
// es lo que se debe, así que va en negativo. Con esa regla siempre se cumple
// saldoInicial + suma de líneas = saldoFinal, sea cuenta o tarjeta.
import type { Fecha, TextoMonto } from '@koontar/core';

import type { IdBanco } from './bancos';

export type MonedaEstado = 'DOP' | 'USD' | 'EUR';
export type Producto = 'cuenta' | 'tarjeta';

/** Un pedazo de texto con su lugar en la página. `y` crece hacia abajo. */
export type Trozo = {
  pagina: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  texto: string;
  /** De 0 a 100, cuando salió de reconocer una foto. */
  confianza?: number;
};

export type Celda = { x: number; fin: number; texto: string };
export type Renglon = { pagina: number; y: number; celdas: Celda[] };

export type LineaEstado = {
  /** Posición en el estado, desde 1. */
  numero: number;
  fecha: Fecha;
  /** Fecha en que el banco la asentó, cuando el estado trae las dos. */
  posteo: Fecha | null;
  descripcion: string;
  referencia: string | null;
  /** Con signo (ver la regla de arriba), en la moneda del estado. */
  monto: TextoMonto;
  /** Saldo que el banco imprime al lado, si lo trae. */
  saldo: TextoMonto | null;
  /** El archivo no dice claro si entra o sale: se dedujo del texto y conviene mirarla. */
  signoDudoso: boolean;
  /** El balance impreso no sale del anterior con este monto: aquí falta o sobra algo. */
  noCuadra: boolean;
};

export type DatosTarjeta = {
  limite: TextoMonto | null;
  pagoMinimo: TextoMonto | null;
  fechaLimite: Fecha | null;
};

export type Comprobacion = {
  /**
   * true: los movimientos leídos explican los saldos del banco. false: no los explican (falta
   * algo o algo se leyó mal). null: el archivo no trae saldos con qué comparar.
   */
  cuadra: boolean | null;
  /** Lo que falta para cuadrar (saldo final del banco menos lo que da la suma). */
  diferencia: TextoMonto | null;
};

export type Estado = {
  banco: IdBanco | null;
  /** null cuando el archivo no lo dice; la persona lo elige. */
  producto: Producto | null;
  ultimos4: string | null;
  moneda: MonedaEstado | null;
  desde: Fecha | null;
  hasta: Fecha | null;
  saldoInicial: TextoMonto | null;
  saldoFinal: TextoMonto | null;
  tarjeta: DatosTarjeta | null;
  lineas: LineaEstado[];
  omitidas: { texto: string; motivo: string }[];
  comprobacion: Comprobacion;
  /** Se leyó de una imagen: puede haber letras o números mal reconocidos. */
  deImagen: boolean;
};

export type MotivoFallo =
  | 'vacio'
  | 'sin_movimientos'
  | 'excel_viejo'
  | 'formato_desconocido'
  | 'danado'
  /** Es una página web guardada con nombre de estado (el banco devolvió un error). */
  | 'pagina_web'
  | 'muy_grande'
  | 'pide_clave'
  | 'clave_incorrecta'
  | 'imagen_ilegible'
  | 'foto_heic'
  | 'solo_en_la_web'
  | 'lector_no_cargo';

export class FalloLectura extends Error {
  constructor(public motivo: MotivoFallo) {
    super(motivo);
    this.name = 'FalloLectura';
  }
}
