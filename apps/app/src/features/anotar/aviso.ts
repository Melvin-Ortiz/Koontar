// Entiende los avisos que manda el banco cuando mueves dinero (correo, SMS o notificación).
// Dos formas: con etiquetas ("Monto: RD$ 830.00") y en una frase ("Consumo de RD$450.00 en
// FARMACIA con tu tarjeta 1234"). Lógica pura.
import type { Fecha, TextoMonto } from '@koontar/core';

import { reconocerBanco, type IdBanco } from '../importar/lectura/bancos';
import type { MonedaEstado } from '../importar/lectura/tipos';
import { completarFecha, fechaAlInicio, normal } from '../importar/lectura/valores';

import { leerDinero, limpiarTexto } from './texto';

export type ClaseAviso =
  'compra' | 'retiro' | 'transferencia' | 'servicio' | 'deposito' | 'pago_tarjeta' | 'devolucion';

export type AvisoBanco = {
  banco: IdBanco | null;
  clase: ClaseAviso;
  monto: TextoMonto;
  moneda: MonedaEstado;
  fecha: Fecha;
  /** Comercio, beneficiario, quien envía o el servicio que se pagó. */
  quien: string | null;
  /** Lo que la persona escribió al transferir. */
  concepto: string | null;
  /** Los últimos cuatro de la cuenta o tarjeta de donde sale y a donde llega. */
  origen4: string | null;
  destino4: string | null;
  /** Impuesto o comisión que el mismo aviso dice que cobraron aparte. */
  cargo: TextoMonto | null;
  confirmacion: string | null;
  /** El banco echó atrás una compra que ya había avisado. */
  reversada?: boolean;
};

export type MotivoIgnorar =
  /** Trae un código de seguridad: no se lee ni se guarda. */
  | 'codigo'
  /** Todavía no se completa: llegará otro aviso cuando termine. */
  | 'en_proceso'
  | 'rechazada';

export type LecturaAviso = { avisos: AvisoBanco[] } | { ignorar: MotivoIgnorar } | null;

const RE_CODIGO =
  /codigo (?:de |unico |temporal |para |es\b|otp)?\s*(?:verific|validac|segur|autoriz|activac|confirmar|acceso|un solo uso|temporal)|\botp\b|token (?:digital )?(?:es|:)|clave (?:dinamica|temporal|de un solo uso)|no (?:lo |la )?compartas (?:este|tu|el) codigo/;
const RE_EN_PROCESO =
  /en proceso\b|pendiente de (?:aprobacion|procesar)|recibira una actualizacion/;
const RE_RECHAZADA =
  /rechazad|declinad|denegad|no (?:fue|pudo ser) (?:aprobad|procesad|completad)|fondos insuficientes/;

const cuatro = (t: string | null | undefined): string | null => {
  if (!t) return null;
  const g = /(\d{4})\s*(?:$|[^\d\sX*])/.exec(`${t.replace(/[\s-]+/g, ' ').trim()}$`);
  return g ? g[1]! : null;
};

function fechaDe(texto: string, hoy: Fecha): Fecha | null {
  for (const g of texto.matchAll(
    /\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2} (?:de )?[a-záéíóú]{3,10}\.?(?:,? (?:del? )?\d{4})?/gi,
  )) {
    const f = fechaAlInicio(g[0], 'dma');
    const x = f && completarFecha(f.fecha, hoy);
    if (x && x <= hoy) return x;
    // Un reloj adelantado o la hora de otro país: a lo más un día.
    if (x && x.slice(0, 7) === hoy.slice(0, 7)) return hoy;
  }
  return null;
}

// ------------------------------------------------------------------ con etiquetas

const ETIQUETAS: [keyof Campos, RegExp][] = [
  ['origen', /^(?:producto|cuenta|tarjeta) (?:de )?(?:origen|debitada|debito)|^(?:origen|desde)\b/],
  [
    'destino',
    /^(?:producto|cuenta|tarjeta) (?:de )?(?:destino|acreditada|credito)|^(?:destino|hacia)\b/,
  ],
  ['estado', /^estado\b/],
  [
    'monto',
    /^(?:monto|importe|valor|total)(?: de la transaccion| de la compra| transferido| pagado| total| debitado| acreditado)?\b/,
  ],
  ['comercio', /^(?:comercio|establecimiento|lugar|localidad)\b/],
  [
    'beneficiario',
    /^(?:nombre (?:del )?)?beneficiario|^enviado (?:a|por)\b|^ordenante\b|^remitente\b/,
  ],
  ['servicio', /^(?:proveedor(?: del servicio)?|empresa|institucion)\b/],
  ['concepto', /^(?:descripcion|concepto|motivo|comentario|nota del pago)\b/],
  [
    'confirmacion',
    /^(?:numero|no\.?|codigo) (?:de )?(?:confirmacion|transaccion|autorizacion|aprobacion|referencia)\b|^(?:confirmacion|autorizacion|aprobacion|referencia)\b/,
  ],
  ['fecha', /^fecha\b/],
  ['tipo', /^tipo(?: de transaccion)?\b|^transaccion\b/],
  ['cargo', /^(?:impuestos?|comision(?:es)?|cargos?)\b/],
  ['moneda', /^moneda\b/],
  ['tarjeta', /^(?:tarjeta|cuenta|producto)\b/],
  ['nada', /^(?:servicio|numero|no\.?|codigo|hora|saldo|balance|disponible)\b/],
];
type Campos = Record<
  | 'origen'
  | 'destino'
  | 'estado'
  | 'monto'
  | 'comercio'
  | 'beneficiario'
  | 'servicio'
  | 'concepto'
  | 'confirmacion'
  | 'fecha'
  | 'tipo'
  | 'cargo'
  | 'moneda'
  | 'tarjeta'
  | 'nada',
  string
>;

function etiquetaDe(texto: string): { campo: keyof Campos; resto: string } | null {
  const g = /^([^:|]{2,45}?)\s*(?::|\|)\s*\|?\s*(.*)$/.exec(texto);
  if (!g) return null;
  const n = normal(g[1]!);
  for (const [campo, re] of ETIQUETAS) if (re.test(n)) return { campo, resto: g[2]!.trim() };
  return null;
}

/** "Etiqueta: valor" en el mismo renglón o con el valor en los de abajo. */
function leerCampos(renglones: readonly string[]): { campos: Partial<Campos>; tras: string[] } {
  const campos: Partial<Campos> = {};
  const tras: string[] = [];
  for (let i = 0; i < renglones.length; i++) {
    const e = etiquetaDe(renglones[i]!);
    if (!e) continue;
    let valor = e.resto.replace(/^\||\|$/g, '').trim();
    if (!valor) {
      const sig = renglones[i + 1];
      if (sig && !etiquetaDe(sig)) {
        valor = sig;
        // Banreservas pone el concepto suelto debajo del monto.
        if (e.campo === 'monto') {
          const otro = renglones[i + 2];
          if (otro && !etiquetaDe(otro) && !/^\W*$/.test(otro) && otro.length <= 80)
            tras.push(otro);
        }
      }
    }
    if (valor && !campos[e.campo]) campos[e.campo] = valor;
  }
  return { campos, tras };
}

const limpio = (t: string | null | undefined, largo = 80): string | null => {
  const x = (t ?? '')
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return x && !/^[-.\s]+$/.test(x) ? x.slice(0, largo) : null;
};

const RE_DEVOLUCION =
  /\brevers(?:o|ion|ad[oa]|amos|aron)\b|\bdevolucion|\bdevuelt[oa]\b|\breembols|\breintegr|\banulaci|\banulad[oa]\b|nota de credito|\bcontracargo/;

function claseDe(texto: string): ClaseAviso {
  const t = normal(texto);
  // Va primero: "Reverso de consumo" y "Devolución de compra" nombran la compra que se devuelve.
  if (RE_DEVOLUCION.test(t)) return 'devolucion';
  if (
    /pago (?:de |a )?(?:tu |su |la )?(?:tarjeta|\btc\b)|pag(?:o|aste) .{0,25}\ba (?:tu|su|la) (?:tarjeta|tc)\b/.test(
      t,
    )
  )
    return 'pago_tarjeta';
  if (/retiro|avance de efectivo|cajero/.test(t)) return 'retiro';
  if (/pago de servicio|pago de impuesto|pago de factura|recarga/.test(t)) return 'servicio';
  if (
    /deposito|has recibido|recibiste|te (?:han |ha )?(?:transferid|enviad|depositad)|credito (?:a|en) (?:tu|su) cuenta|nomina/.test(
      t,
    )
  )
    return 'deposito';
  if (
    /transf|transaccion(?:es)? entre|\bach\b|lbtr|pago al instante|pagos al instante|envio/.test(t)
  )
    return 'transferencia';
  return 'compra';
}

function conEtiquetas(
  renglones: readonly string[],
  todo: string,
  banco: IdBanco | null,
  hoy: Fecha,
): AvisoBanco | null {
  const { campos, tras } = leerCampos(renglones);
  const dinero = campos.monto ? leerDinero(campos.monto.split('|')[0]!) : null;
  if (!dinero) return null;
  // Un renglón "Monto:" suelto en una promoción no es un movimiento.
  if (!campos.fecha && !campos.origen && !campos.comercio && !campos.tarjeta) return null;
  const clase = claseDe(campos.tipo ?? todo);
  const concepto = limpio(campos.concepto ?? tras[0]);
  const origenNombre =
    campos.origen && /,/.test(campos.origen) ? campos.origen.split(',')[0]! : null;
  return {
    banco,
    clase,
    monto: dinero.monto,
    moneda: dinero.moneda ?? (/us|dol/i.test(campos.moneda ?? '') ? 'USD' : 'DOP'),
    fecha: fechaDe(campos.fecha ?? '', hoy) ?? hoy,
    quien: limpio(campos.comercio ?? campos.servicio ?? campos.beneficiario ?? origenNombre, 60),
    concepto,
    origen4: cuatro(campos.origen) ?? cuatro(campos.tarjeta),
    destino4: cuatro(campos.destino),
    cargo: campos.cargo ? (leerDinero(campos.cargo)?.monto ?? null) : null,
    confirmacion: limpio(campos.confirmacion, 60),
  };
}

// ------------------------------------------------------------------ tabla del BHD

const RE_TABLA =
  /(\d{1,2}\/\d{1,2}\/\d{4})\s+(?:\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?)\s+(RD|DOP|US|USD|EU|EUR)\$?\s+(?:RD|US)?\$?\s?([\d,]+\.\d{2})\s+(.+?)\s+(aprobada|declinada|rechazada|denegada|reversada)\s+(compra|retiro|avance|pago|consumo|devoluci[oó]n|reverso)/gi;

function enTabla(corrido: string, banco: IdBanco | null, hoy: Fecha): LecturaAviso {
  const avisos: AvisoBanco[] = [];
  let rechazadas = 0;
  const ultimos = cuatro(
    /(?:visa|mastercard|tarjeta|d[eé]bito|cr[eé]dito)[^#\d]{0,40}#?\s*[X*\s-]*(\d{4})\b/i.exec(
      corrido,
    )?.[1],
  );
  for (const g of corrido.matchAll(RE_TABLA)) {
    const reversada = /reversada/i.test(g[5]!);
    if (!/aprobada/i.test(g[5]!) && !reversada) {
      rechazadas++;
      continue;
    }
    const dinero = leerDinero(g[3]!);
    if (!dinero) continue;
    avisos.push({
      banco,
      clase:
        reversada || /devoluci/i.test(g[6]!)
          ? 'devolucion'
          : /retiro|avance/i.test(g[6]!)
            ? 'retiro'
            : 'compra',
      ...(reversada ? { reversada } : null),
      monto: dinero.monto,
      moneda: /^US/i.test(g[2]!) ? 'USD' : /^EU/i.test(g[2]!) ? 'EUR' : 'DOP',
      fecha: fechaDe(g[1]!, hoy) ?? hoy,
      quien: limpio(g[4], 60),
      concepto: null,
      origen4: ultimos,
      destino4: null,
      cargo: null,
      confirmacion: null,
    });
  }
  if (avisos.length > 0) return { avisos };
  return rechazadas > 0 ? { ignorar: 'rechazada' } : null;
}

// ------------------------------------------------------------------ en una frase

const MONTO = String.raw`((?:RD|US)?\$\s?[\d,]+(?:\.\d{1,2})?|(?:DOP|USD|EUR)\s?\$?\s?[\d,]+(?:\.\d{1,2})?|[\d,]+\.\d{2}\s?(?:DOP|USD|pesos))`;
const RE_VERBO =
  /revers|devoluci[oó]n|devuelt|reembols|reintegr|anulaci[oó]n|consumo|compra|transacci[oó]n|retiro|pago|pagaste|compraste|transferencia|transferiste|enviaste|recibiste|dep[oó]sito|avance|cargo|d[eé]bito|cr[eé]dito|recarga/i;

function enFrase(corrido: string, banco: IdBanco | null, hoy: Fecha): AvisoBanco | null {
  const g = new RegExp(MONTO, 'i').exec(corrido);
  if (!g || !RE_VERBO.test(corrido)) return null;
  const dinero = leerDinero(
    g[1]!.replace(/pesos/i, 'DOP').replace(/^([\d,.]+)\s?(DOP|USD)$/i, '$2 $1'),
  );
  if (!dinero) return null;
  const clase = claseDe(corrido);
  const sinMonto = corrido.slice(g.index + g[0].length);
  const FIN = String.raw`(?=\s+(?:con (?:tu|su|la|cargo)|en (?:tu|su)|desde (?:tu|su)|de tu|a trav[eé]s|usando|por (?:un )?(?:valor|monto)|el (?:d[ií]a )?\d|el \w+ \d|en fecha|a las|terminad|fecha|aprob|autoriz|ref|disp|balance|si no|no\.|\d{1,2}[/-])|[.,;]\s|[.,;]?$)`;
  const buscar = (re: string) => limpio(new RegExp(re, 'i').exec(sinMonto)?.[1], 60);
  const quien =
    clase === 'deposito'
      ? buscar(String.raw`\bde\s+(?!tu |su |la |una? )(.{2,60}?)${FIN}`)
      : clase === 'transferencia'
        ? buscar(String.raw`\ba\s+(?!tu |su |las? |trav)(.{2,60}?)${FIN}`)
        : buscar(String.raw`\b(?:en|a favor de|a)\s+(?!tu |su |las? \d|l[ií]nea)(.{2,60}?)${FIN}`);
  const numeros = [
    ...corrido.matchAll(
      /(?:tarjeta|tc|td|visa|mastercard|cuenta|cta|producto|terminad[ao] en|finalizad[ao] en)[^\d]{0,30}?[X*•\s#-]*(\d{4})\b/gi,
    ),
  ].map((x) => x[1]!);
  // Sin tarjeta, cuenta ni comercio no se sabe de qué habla.
  if (!quien && numeros.length === 0) return null;
  const entra = clase === 'deposito';
  return {
    banco,
    clase,
    monto: dinero.monto,
    moneda: dinero.moneda ?? 'DOP',
    fecha: fechaDe(corrido, hoy) ?? hoy,
    quien,
    concepto: null,
    origen4: entra ? null : (numeros[0] ?? null),
    destino4: entra ? (numeros[0] ?? null) : (numeros[1] ?? null),
    cargo: null,
    confirmacion: limpio(
      /(?:aprobaci[oó]n|autorizaci[oó]n|confirmaci[oó]n|referencia|ref\.?)(?: no\.?| n[uú]mero)?[:#\s]+([A-Z0-9-]{4,30})/i.exec(
        corrido,
      )?.[1],
    ),
  };
}

export function leerAviso(texto: string, hoy: Fecha, asunto = ''): LecturaAviso {
  const renglones = limpiarTexto(texto);
  const corrido = renglones
    .join(' ')
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ');
  const n = normal(`${asunto} ${corrido}`);
  if (RE_CODIGO.test(n)) return { ignorar: 'codigo' };
  const banco = reconocerBanco(n);
  const tabla = enTabla(corrido, banco, hoy);
  if (tabla) return tabla;
  const encabezado = n.slice(0, 700);
  if (RE_EN_PROCESO.test(encabezado)) return { ignorar: 'en_proceso' };
  const aviso =
    conEtiquetas(renglones, `${asunto} ${corrido}`, banco, hoy) ?? enFrase(corrido, banco, hoy);
  if (!aviso) return null;
  if (RE_RECHAZADA.test(encabezado)) return { ignorar: 'rechazada' };
  return { avisos: [aviso] };
}
