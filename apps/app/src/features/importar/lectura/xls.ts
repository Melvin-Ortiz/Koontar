// El Excel de antes (.xls, 97 a 2003), que varios bancos todavía entregan. Es un archivo con
// carpetas por dentro (CFB) y, en la hoja "Workbook", una lista de registros (BIFF8). Aquí solo
// se leen los valores de las celdas: nada de fórmulas, macros ni formato.
import { FalloLectura } from './tipos';

const LIBRE = 0xfffffffa;
const MAX_HOJAS = 40;

const danado = () => new FalloLectura('danado');

/** El contenido de una hoja interna del archivo, por su nombre. */
function hojaInterna(b: Uint8Array, nombres: readonly string[]): Uint8Array | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 512) throw danado();
  const lado = 1 << v.getUint16(30, true);
  const ladoMini = 1 << v.getUint16(32, true);
  if (lado < 128 || lado > 4096 || ladoMini < 16 || ladoMini > lado) throw danado();
  const corteMini = v.getUint32(56, true);
  const inicio = (s: number) => 512 + s * lado;
  const u32 = (p: number) => {
    if (p + 4 > b.length) throw danado();
    return v.getUint32(p, true);
  };

  const sectoresFat: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = u32(76 + i * 4);
    if (s < LIBRE) sectoresFat.push(s);
  }
  let extra = u32(68);
  for (let n = 0; extra < LIBRE && n < 1000; n++) {
    for (let i = 0; i < lado / 4 - 1; i++) {
      const s = u32(inicio(extra) + i * 4);
      if (s < LIBRE) sectoresFat.push(s);
    }
    extra = u32(inicio(extra) + lado - 4);
  }
  const fat = (s: number) => {
    const hoja = sectoresFat[Math.floor(s / (lado / 4))];
    return hoja === undefined ? 0xffffffff : u32(inicio(hoja) + (s % (lado / 4)) * 4);
  };
  const cadena = (primero: number, siguiente: (s: number) => number) => {
    const lista: number[] = [];
    // Un archivo dañado puede morderse la cola: nunca más pasos que sectores posibles.
    for (let s = primero; s < LIBRE; s = siguiente(s)) {
      lista.push(s);
      if (lista.length > b.length / ladoMini) throw danado();
    }
    return lista;
  };
  const unir = (partes: Uint8Array[], largo: number) => {
    const salida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
    let p = 0;
    for (const x of partes) {
      salida.set(x, p);
      p += x.length;
    }
    return salida.subarray(0, largo);
  };
  const leer = (primero: number, largo = Infinity) =>
    unir(
      cadena(primero, fat).map((s) => b.subarray(inicio(s), inicio(s) + lado)),
      largo,
    );

  const carpeta = leer(u32(48));
  const c = new DataView(carpeta.buffer, carpeta.byteOffset, carpeta.byteLength);
  let raiz: { s: number; n: number } | null = null;
  let hallada: { s: number; n: number } | null = null;
  for (let p = 0; p + 128 <= carpeta.length; p += 128) {
    const letras = Math.max(0, c.getUint16(p + 64, true) / 2 - 1);
    let nombre = '';
    for (let i = 0; i < Math.min(letras, 31); i++)
      nombre += String.fromCharCode(c.getUint16(p + i * 2, true));
    const entrada = { s: c.getUint32(p + 116, true), n: c.getUint32(p + 120, true) };
    if (carpeta[p + 66] === 5) raiz = entrada;
    if (carpeta[p + 66] === 2 && nombres.includes(nombre.toLowerCase())) hallada ??= entrada;
  }
  if (!hallada) return null;
  if (hallada.n >= corteMini) return leer(hallada.s, hallada.n);
  if (!raiz) throw danado();
  const mini = leer(raiz.s, raiz.n);
  const tablaMini = leer(u32(60));
  const t = new DataView(tablaMini.buffer, tablaMini.byteOffset, tablaMini.byteLength);
  return unir(
    cadena(hallada.s, (s) =>
      s * 4 + 4 <= tablaMini.length ? t.getUint32(s * 4, true) : LIBRE,
    ).map((s) => mini.subarray(s * ladoMini, (s + 1) * ladoMini)),
    hallada.n,
  );
}

type Registro = { tipo: number; datos: Uint8Array; cortes: number[] };

/** Los registros del libro. Los que siguen en otro (CONTINUE) llegan unidos, con sus cortes. */
function registros(b: Uint8Array): Registro[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const salida: Registro[] = [];
  let p = 0;
  while (p + 4 <= b.length) {
    const tipo = v.getUint16(p, true);
    const n = v.getUint16(p + 2, true);
    if (tipo === 0 && n === 0) break;
    const datos = b.subarray(p + 4, p + 4 + n);
    const previo = salida.at(-1);
    if (tipo === 0x3c && previo?.tipo === 0xfc) {
      const junto = new Uint8Array(previo.datos.length + datos.length);
      junto.set(previo.datos);
      junto.set(datos, previo.datos.length);
      previo.cortes.push(previo.datos.length);
      previo.datos = junto;
    } else salida.push({ tipo, datos, cortes: [] });
    p += 4 + n;
  }
  return salida;
}

/** Los textos del libro, que las celdas nombran por su número. */
function textosDelLibro(r: Registro): string[] {
  const v = new DataView(r.datos.buffer, r.datos.byteOffset, r.datos.byteLength);
  const fin = r.datos.length;
  const cortes = new Set(r.cortes);
  const salida: string[] = [];
  const cuantos = v.getUint32(4, true);
  let p = 8;
  while (salida.length < cuantos && p + 3 <= fin) {
    let faltan = v.getUint16(p, true);
    let modo = r.datos[p + 2]!;
    p += 3;
    const formatos = modo & 8 ? v.getUint16(p, true) : 0;
    if (modo & 8) p += 2;
    const fonetica = modo & 4 ? v.getUint32(p, true) : 0;
    if (modo & 4) p += 4;
    let texto = '';
    while (faltan > 0 && p < fin) {
      // Un texto partido entre registros vuelve a decir, en el corte, si va a uno o dos bytes.
      if (cortes.has(p)) modo = r.datos[p++]!;
      if (modo & 1) {
        if (p + 2 > fin) break;
        texto += String.fromCharCode(v.getUint16(p, true));
        p += 2;
      } else texto += String.fromCharCode(r.datos[p++]!);
      faltan--;
    }
    p += formatos * 4 + fonetica;
    salida.push(texto.trim());
  }
  return salida;
}

/** Un número guardado en 30 bits. */
function numeroCorto(n: number): number {
  let x: number;
  if (n & 2) x = n >> 2;
  else {
    const d = new DataView(new ArrayBuffer(8));
    d.setInt32(4, n & ~3, true);
    x = d.getFloat64(0, true);
  }
  return n & 1 ? x / 100 : x;
}

const suelto = (d: Uint8Array, p: number, largo: number, ancho: boolean) => {
  let s = '';
  for (let i = 0; i < largo; i++) {
    s += ancho
      ? String.fromCharCode((d[p + i * 2] ?? 0) | ((d[p + i * 2 + 1] ?? 0) << 8))
      : String.fromCharCode(d[p + i] ?? 0);
  }
  return s.trim();
};

export type CeldaVieja = string | { numero: number; formato: number };

/**
 * Las hojas de un .xls. `mostrar` decide cómo se escribe un número según su formato (fecha o
 * cifra), igual que en un .xlsx.
 */
export function hojasDeExcelViejo(
  bytes: Uint8Array,
  esFecha: (id: number, codigo: string | undefined) => boolean,
  mostrar: (numero: number, fecha: boolean, desde1904: boolean) => string,
): string[][][] {
  const libro = hojaInterna(bytes, ['workbook', 'book']);
  if (!libro) throw new FalloLectura('formato_desconocido');
  const codigos = new Map<number, string>();
  const estilos: number[] = [];
  let textos: string[] = [];
  let desde1904 = false;
  const hojas: string[][][] = [];
  let hoja: Map<number, string[]> | null = null;
  let nivel = 0;
  let esperando: [number, number] | null = null;

  const poner = (fila: number, col: number, x: string) => {
    if (!hoja || col > 200 || x === '') return;
    const f = hoja.get(fila) ?? [];
    while (f.length < col) f.push('');
    f[col] = x;
    hoja.set(fila, f);
  };
  const numero = (n: number, estilo: number) => {
    const id = estilos[estilo] ?? 0;
    return mostrar(n, esFecha(id, codigos.get(id)), desde1904);
  };

  for (const { tipo, datos: d, cortes } of registros(libro)) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const u16 = (p: number) => (p + 2 <= d.length ? v.getUint16(p, true) : 0);
    if (tipo === 0x809) {
      // BIFF8 nada más: los de antes de 1997 guardan los textos de otra manera.
      if (u16(0) !== 0x600) throw new FalloLectura('excel_viejo');
      nivel++;
      if (nivel === 1 && u16(2) === 0x10) hoja = new Map();
    } else if (tipo === 0x0a) {
      nivel--;
      if (nivel === 0 && hoja) {
        hojas.push([...hoja].sort((a, b) => a[0] - b[0]).map(([, f]) => f));
        hoja = null;
        if (hojas.length >= MAX_HOJAS) break;
      }
    } else if (nivel !== 1) continue;
    else if (tipo === 0x2f) throw new FalloLectura('excel_viejo');
    else if (tipo === 0x22) desde1904 = u16(0) === 1;
    else if (tipo === 0x41e) codigos.set(u16(0), suelto(d, 5, u16(2), (d[4]! & 1) === 1));
    else if (tipo === 0xe0) estilos.push(u16(2));
    else if (tipo === 0xfc) textos = textosDelLibro({ tipo, datos: d, cortes });
    else if (tipo === 0xfd) poner(u16(0), u16(2), textos[v.getUint32(6, true)] ?? '');
    else if (tipo === 0x204) poner(u16(0), u16(2), suelto(d, 9, u16(6), (d[8]! & 1) === 1));
    else if (tipo === 0x203) poner(u16(0), u16(2), numero(v.getFloat64(6, true), u16(4)));
    else if (tipo === 0x27e)
      poner(u16(0), u16(2), numero(numeroCorto(v.getInt32(6, true)), u16(4)));
    else if (tipo === 0xbd) {
      for (let p = 4, col = u16(2); p + 6 <= d.length - 2; p += 6, col++)
        poner(u16(0), col, numero(numeroCorto(v.getInt32(p + 2, true)), u16(p)));
    } else if (tipo === 0x06) {
      // Una fórmula guarda su último resultado: un número, o un texto en el registro siguiente.
      if (u16(12) !== 0xffff) poner(u16(0), u16(2), numero(v.getFloat64(6, true), u16(4)));
      else if (d[6] === 0) esperando = [u16(0), u16(2)];
    } else if (tipo === 0x207 && esperando) {
      poner(esperando[0], esperando[1], suelto(d, 3, u16(0), (d[2]! & 1) === 1));
      esperando = null;
    }
  }
  return hojas;
}
