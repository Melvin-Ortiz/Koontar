// Lectura de un estado de cuenta en CSV del banco. Lógica pura, sin interfaz: separa el
// texto en filas, encuentra la fila de encabezados, adivina qué columna es la fecha, la
// descripción y el monto (o débito y crédito), y convierte cada fila en un movimiento con
// monto firmado (negativo = sale dinero). Probada en csv.test.ts.
//
// Los montos nunca pasan por number: se leen con leerEntrada de @koontar/core y se
// combinan en centavos enteros.
import {
  aCentavos,
  deCentavos,
  fechas,
  leerEntrada,
  type Fecha,
  type TextoMonto,
} from '@koontar/core';

export type Separador = ',' | ';' | '\t' | '|';
export type FormatoFecha = 'dma' | 'mda' | 'amd';

export type Columnas = {
  fecha: number;
  descripcion: number | null;
  /** Una sola columna con signo (o con columna de tipo débito/crédito). */
  monto: number | null;
  debito: number | null;
  credito: number | null;
  /** Columna que dice si la fila es débito o crédito (DB/CR, D/C, Débito/Crédito). */
  naturaleza: number | null;
};

export type FilaCsv = {
  /** Número de línea en el archivo, desde 1. */
  linea: number;
  fecha: Fecha;
  descripcion: string;
  /** Monto con signo en la moneda de la cuenta: negativo sale, positivo entra. */
  monto: TextoMonto;
};

export type Omitida = { linea: number; motivo: string };

export type ResultadoCsv = {
  separador: Separador;
  encabezados: string[];
  /** Índice (desde 0) de la fila de encabezados, o -1 si el archivo no trae. */
  filaEncabezado: number;
  columnas: Columnas | null;
  formatoFecha: FormatoFecha;
  filas: FilaCsv[];
  omitidas: Omitida[];
};

// ------------------------------------------------------------------ separar

/** Cuenta un carácter fuera de comillas. */
function contarFuera(linea: string, c: string): number {
  let n = 0;
  let dentro = false;
  for (const x of linea) {
    if (x === '"') dentro = !dentro;
    else if (x === c && !dentro) n++;
  }
  return n;
}

/** El separador que aparece la misma cantidad de veces (y más de cero) en más líneas. */
export function detectarSeparador(texto: string): Separador {
  const lineas = texto
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== '')
    .slice(0, 30);
  let mejor: Separador = ',';
  let puntaje = -1;
  for (const s of [';', '\t', '|', ','] as Separador[]) {
    const cuentas = lineas.map((l) => contarFuera(l, s)).filter((n) => n > 0);
    if (cuentas.length === 0) continue;
    // La moda de las cuentas: las filas de datos tienen todas las mismas columnas.
    const freq = new Map<number, number>();
    for (const n of cuentas) freq.set(n, (freq.get(n) ?? 0) + 1);
    const repetidas = Math.max(...freq.values());
    const p = repetidas * 10 + cuentas.length;
    if (p > puntaje) {
      puntaje = p;
      mejor = s;
    }
  }
  return mejor;
}

/** Parte el texto en filas y celdas. Respeta comillas, comillas dobles escapadas y saltos dentro de comillas. */
export function partirCsv(texto: string, sep: Separador): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let dentro = false;
  const t = texto.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (dentro) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          celda += '"';
          i++;
        } else dentro = false;
      } else celda += c;
      continue;
    }
    if (c === '"') dentro = true;
    else if (c === sep) {
      fila.push(celda.trim());
      celda = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(celda.trim());
      filas.push(fila);
      fila = [];
      celda = '';
    } else celda += c;
  }
  if (celda !== '' || fila.length > 0) {
    fila.push(celda.trim());
    filas.push(fila);
  }
  return filas;
}

// ------------------------------------------------------------------ valores

const RE_DMA = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/;
const RE_AMD = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/;

/** Quita la hora que algunos bancos pegan a la fecha ("05/01/2027 10:32"). */
function soloFecha(texto: string): string {
  return texto.trim().split(/[\sT]/)[0] ?? '';
}

function anio(a: string): number {
  const n = Number(a);
  return a.length === 2 ? 2000 + n : n;
}

/** Fecha del banco → AAAA-MM-DD, o null. dd/mm/aaaa por defecto (República Dominicana). */
export function leerFecha(texto: string, formato: FormatoFecha = 'dma'): Fecha | null {
  const s = soloFecha(texto);
  let a: number, m: number, d: number;
  const amd = RE_AMD.exec(s);
  if (amd) {
    a = Number(amd[1]);
    m = Number(amd[2]);
    d = Number(amd[3]);
  } else {
    const dma = RE_DMA.exec(s);
    if (!dma) return null;
    const x = Number(dma[1]);
    const y = Number(dma[2]);
    a = anio(dma[3]!);
    if (formato === 'mda') {
      m = x;
      d = y;
    } else {
      d = x;
      m = y;
    }
  }
  if (m < 1 || m > 12 || d < 1) return null;
  const f = fechas.crear(a, m, d);
  return fechas.esFecha(f) ? f : null;
}

/** Con las fechas de una columna, decide si son día/mes o mes/día. */
export function detectarFormatoFecha(valores: string[]): FormatoFecha {
  let diaPrimero = false;
  let mesPrimero = false;
  let soloAmd = true;
  for (const v of valores) {
    const s = soloFecha(v);
    if (RE_AMD.test(s)) continue;
    const m = RE_DMA.exec(s);
    if (!m) continue;
    soloAmd = false;
    if (Number(m[1]) > 12) diaPrimero = true;
    if (Number(m[2]) > 12) mesPrimero = true;
  }
  if (soloAmd) return 'amd';
  if (mesPrimero && !diaPrimero) return 'mda';
  return 'dma';
}

/**
 * Monto de una celda → texto decimal con signo, o null si está vacía o no es un monto.
 * Acepta "1,250.50", "-1,250.50", "RD$ 1,250.50", "(1,250.50)" y "1,250.50-" como negativos.
 */
export function leerMonto(texto: string): TextoMonto | null {
  let s = texto.trim();
  if (s === '' || s === '-') return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) {
    negativo = true;
    s = s.slice(1, -1);
  }
  if (/-\s*$/.test(s) && !/^\s*-/.test(s)) {
    negativo = true;
    s = s.replace(/-\s*$/, '');
  }
  if (!/\d/.test(s)) return null;
  const m = leerEntrada(s);
  if (m === null) return null;
  return negativo && !m.startsWith('-') ? deCentavos(-aCentavos(m)) : m;
}

// ------------------------------------------------------------------ columnas

function normal(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NOMBRES = {
  fecha:
    /^(fecha|date|fecha (de )?(la )?(transaccion|operacion|movimiento|posteo|valor|efectiva)|f (operacion|valor)|dia)$|^fecha/,
  descripcion:
    /descrip|concepto|detalle|referencia|comercio|memo|narrativa|transaccion|movimiento|establecimiento|beneficiario|glosa/,
  debito: /debito|cargo|retiro|debit|egreso|salida|withdraw/,
  credito: /credito|abono|deposito|credit|ingreso|entrada/,
  monto: /^(monto|importe|valor|amount|cantidad|total)|monto|importe/,
  naturaleza: /^(tipo|naturaleza|db cr|d c|dr cr|tipo (de )?(transaccion|movimiento))$/,
};

/** Columnas por el nombre de los encabezados; null si no aparece la fecha y algún monto. */
export function columnasPorNombre(encabezados: string[]): Columnas | null {
  const n = encabezados.map(normal);
  const buscar = (re: RegExp, usadas: Set<number>) => {
    const i = n.findIndex((x, k) => !usadas.has(k) && x !== '' && re.test(x));
    return i >= 0 ? i : null;
  };
  const usadas = new Set<number>();
  const marcar = (i: number | null) => {
    if (i !== null) usadas.add(i);
    return i;
  };
  const fecha = marcar(buscar(NOMBRES.fecha, usadas));
  if (fecha === null) return null;
  // Débito y crédito antes que monto: "Monto débito" es débito, no monto.
  const debito = marcar(buscar(NOMBRES.debito, usadas));
  const credito = marcar(buscar(NOMBRES.credito, usadas));
  const naturaleza = marcar(buscar(NOMBRES.naturaleza, usadas));
  const monto = debito === null && credito === null ? marcar(buscar(NOMBRES.monto, usadas)) : null;
  const descripcion = marcar(buscar(NOMBRES.descripcion, usadas));
  if (monto === null && debito === null && credito === null) return null;
  return {
    fecha,
    descripcion,
    monto,
    debito,
    credito,
    naturaleza: monto !== null ? naturaleza : null,
  };
}

/** Sin encabezados: la columna donde todo es fecha, la de números y la de texto más largo. */
export function columnasPorContenido(filas: string[][]): Columnas | null {
  if (filas.length === 0) return null;
  const ancho = Math.max(...filas.map((f) => f.length));
  const proporcion = (k: number, prueba: (s: string) => boolean) => {
    const llenas = filas.map((f) => f[k] ?? '').filter((s) => s !== '');
    if (llenas.length === 0) return 0;
    return llenas.filter(prueba).length / llenas.length;
  };
  let fecha: number | null = null;
  for (let k = 0; k < ancho; k++) {
    if (proporcion(k, (s) => leerFecha(s) !== null || leerFecha(s, 'mda') !== null) >= 0.8) {
      fecha = k;
      break;
    }
  }
  if (fecha === null) return null;
  const numericas: number[] = [];
  for (let k = 0; k < ancho; k++) {
    if (k === fecha) continue;
    if (
      proporcion(k, (s) => /^[\s()$A-Za-z]*-?[\d.,]+[-)\s]*$/.test(s) && leerMonto(s) !== null) >=
      0.8
    )
      numericas.push(k);
  }
  if (numericas.length === 0) return null;
  let descripcion: number | null = null;
  let largo = 0;
  for (let k = 0; k < ancho; k++) {
    if (k === fecha || numericas.includes(k)) continue;
    const prom = filas.reduce((s, f) => s + (f[k]?.length ?? 0), 0) / filas.length;
    if (prom > largo) {
      largo = prom;
      descripcion = k;
    }
  }
  // Sin nombres no se sabe qué número es el saldo; se toma el primero como monto.
  return {
    fecha,
    descripcion,
    monto: numericas[0]!,
    debito: null,
    credito: null,
    naturaleza: null,
  };
}

function esDebito(valor: string): boolean | null {
  const v = normal(valor);
  if (/^(d|db|dr|deb|debito|debit|cargo|retiro|egreso)$/.test(v)) return true;
  if (/^(c|cr|cred|credito|credit|abono|deposito|ingreso)$/.test(v)) return false;
  return null;
}

/** El monto con signo de una fila según las columnas; null si la fila no trae monto. */
export function montoDeFila(fila: string[], c: Columnas): TextoMonto | null {
  if (c.monto !== null) {
    const m = leerMonto(fila[c.monto] ?? '');
    if (m === null) return null;
    if (c.naturaleza !== null) {
      const deb = esDebito(fila[c.naturaleza] ?? '');
      if (deb !== null) {
        const abs = m.startsWith('-') ? m.slice(1) : m;
        return deb ? deCentavos(-aCentavos(abs)) : abs;
      }
    }
    return m;
  }
  const d = c.debito !== null ? leerMonto(fila[c.debito] ?? '') : null;
  const k = c.credito !== null ? leerMonto(fila[c.credito] ?? '') : null;
  if (d === null && k === null) return null;
  // El débito sale, venga con signo o sin él; el crédito entra.
  let centavos = 0n;
  if (d !== null) {
    const x = aCentavos(d);
    centavos -= x < 0n ? -x : x;
  }
  if (k !== null) {
    const y = aCentavos(k);
    centavos += y < 0n ? -y : y;
  }
  return deCentavos(centavos);
}

// ------------------------------------------------------------------ todo junto

/** Busca la fila de encabezados entre las primeras (los bancos ponen datos de la cuenta arriba). */
function buscarEncabezado(filas: string[][]): { indice: number; columnas: Columnas } | null {
  for (let i = 0; i < Math.min(filas.length, 25); i++) {
    const c = columnasPorNombre(filas[i]!);
    if (c) return { indice: i, columnas: c };
  }
  return null;
}

/**
 * Lee un CSV de banco. `columnas` y `formatoFecha` fuerzan lo que la persona eligió en la
 * vista previa; si faltan se detectan.
 */
export function leerCsv(
  texto: string,
  opciones: { columnas?: Columnas; formatoFecha?: FormatoFecha; separador?: Separador } = {},
): ResultadoCsv {
  const separador = opciones.separador ?? detectarSeparador(texto);
  const todas = partirCsv(texto, separador);
  const encontrado = buscarEncabezado(todas);
  const filaEncabezado = encontrado?.indice ?? -1;
  const encabezados = encontrado ? todas[filaEncabezado]! : [];
  const cuerpo = todas.slice(filaEncabezado + 1);
  const conLinea = cuerpo
    .map((celdas, k) => ({ celdas, linea: filaEncabezado + 2 + k }))
    .filter((x) => x.celdas.some((c) => c !== ''));
  const columnas =
    opciones.columnas ??
    encontrado?.columnas ??
    columnasPorContenido(conLinea.map((x) => x.celdas).slice(0, 50));
  const formatoFecha =
    opciones.formatoFecha ??
    (columnas ? detectarFormatoFecha(conLinea.map((x) => x.celdas[columnas.fecha] ?? '')) : 'dma');
  const filas: FilaCsv[] = [];
  const omitidas: Omitida[] = [];
  if (columnas) {
    for (const { celdas, linea } of conLinea) {
      const fecha = leerFecha(celdas[columnas.fecha] ?? '', formatoFecha);
      if (!fecha) {
        omitidas.push({ linea, motivo: 'No tiene una fecha que se pueda leer.' });
        continue;
      }
      const monto = montoDeFila(celdas, columnas);
      if (monto === null) {
        omitidas.push({ linea, motivo: 'No tiene monto.' });
        continue;
      }
      if (aCentavos(monto) === 0n) {
        omitidas.push({ linea, motivo: 'El monto es cero.' });
        continue;
      }
      const descripcion = (
        columnas.descripcion !== null ? (celdas[columnas.descripcion] ?? '') : ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      filas.push({ linea, fecha, descripcion, monto });
    }
  }
  return { separador, encabezados, filaEncabezado, columnas, formatoFecha, filas, omitidas };
}

// ------------------------------------------------------------------ duplicados

export type Existente = { fecha: Fecha; monto: TextoMonto; descripcion: string | null };

/**
 * Índices de las filas que probablemente ya están registradas: mismo monto con el mismo
 * signo y fecha a menos de `dias` días. Cada movimiento existente cuenta una sola vez, así
 * dos cafés iguales en el archivo y uno registrado marcan solo uno.
 */
export function marcarDuplicados(
  filas: readonly Pick<FilaCsv, 'fecha' | 'monto'>[],
  existentes: readonly Existente[],
  dias = 2,
): Set<number> {
  const libres = existentes.map((e) => ({ ...e, c: aCentavos(e.monto) }));
  const usados = new Set<number>();
  const marcadas = new Set<number>();
  filas.forEach((f, i) => {
    const c = aCentavos(f.monto);
    let mejor = -1;
    let distancia = Infinity;
    libres.forEach((e, k) => {
      if (usados.has(k) || e.c !== c) return;
      const d = Math.abs(fechas.diasEntre(e.fecha, f.fecha));
      if (d <= dias && d < distancia) {
        mejor = k;
        distancia = d;
      }
    });
    if (mejor >= 0) {
      usados.add(mejor);
      marcadas.add(i);
    }
  });
  return marcadas;
}

/** Clave estable de una fila, para que su identificador de solicitud no cambie al volver a leer. */
export function claveFila(f: FilaCsv): string {
  return `${f.linea}|${f.fecha}|${f.monto}|${f.descripcion}`;
}
