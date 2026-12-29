// De lo que se entendió (una frase, un aviso del banco, una factura) a movimientos listos para
// revisar y guardar. Aquí se decide la cuenta, la categoría y si ya estaba. Lógica pura.
import { aCentavos, convertir, fechas, type Fecha, type TextoMonto } from '@koontar/core';

import type { Categoria, CuentaConSaldo } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';
import { nombreComercio } from '../historia/nombre';
import { normal } from '../importar/lectura/valores';
import {
  comercioDe,
  esDeuda,
  solicitudDe,
  sugerirCategoria,
  type CuentaConocida,
  type Historial,
} from '../importar/preparar';

import type { AvisoBanco } from './aviso';
import type { Factura } from './factura';
import type { FraseLeida } from './frase';

export type Borrador = {
  /** Identifica el envío: si se guarda dos veces lo mismo, el servidor no lo duplica. */
  solicitud: string;
  origen: 'frase' | 'aviso' | 'factura';
  tipo: 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda';
  monto: TextoMonto;
  moneda: string;
  descripcion: string;
  fecha: Fecha;
  cuentaId: string | null;
  otraCuentaId: string | null;
  categoriaId: string | null;
  factura: Factura | null;
  /** Los últimos cuatro que venían en el aviso, para aprender de qué cuenta son. */
  numeros: { origen: string | null; destino: string | null; banco: string | null } | null;
  /** Un movimiento que ya está y parece este mismo. */
  repetido: { id: string; nombre: string; fecha: Fecha } | null;
  /** Se guarda solo si está marcado. */
  incluido: boolean;
};

export type ContextoAnotar = {
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  historial: Historial;
  historia: readonly Hecho[];
  conocidas: readonly CuentaConocida[];
  moneda: string;
  hoy: Fecha;
};

/** Cuánta moneda principal vale una unidad de cada moneda; null si no se sabe. */
export type TasaDe = (moneda: string) => string | null;
const SIN_TASAS: TasaDe = () => null;

const vivas = (ctx: ContextoAnotar) => ctx.cuentas.filter((c) => !c.archivada_en);
const operable = (c: CuentaConSaldo) => ['efectivo', 'banco', 'ahorro', 'tarjeta'].includes(c.tipo);

/** La cuenta con la que la persona suele pagar en esa moneda. */
export function cuentaHabitual(ctx: ContextoAnotar, moneda: string): CuentaConSaldo | null {
  const c = vivas(ctx).filter((x) => operable(x) && x.moneda === moneda);
  return c.find((x) => x.principal) ?? c.find((x) => x.tipo !== 'tarjeta') ?? c[0] ?? null;
}

/** De qué cuenta son esos cuatro números. Dos cuentas posibles no se adivinan. */
export function cuentaPorNumero(
  cuatro: string | null,
  banco: string | null,
  ctx: ContextoAnotar,
): CuentaConSaldo | null {
  if (!cuatro) return null;
  const aprendida = ctx.conocidas.filter(
    (x) => x.ultimos4 === cuatro && (!banco || !x.institucion_id || x.institucion_id === banco),
  );
  const ids = new Set(aprendida.map((x) => x.cuenta_id));
  for (const c of vivas(ctx)) {
    if (!new RegExp(`(?<!\\d)${cuatro}(?!\\d)`).test(c.nombre)) continue;
    if (!banco || !c.institucion_id || c.institucion_id === banco) ids.add(c.id);
  }
  const cuales = vivas(ctx).filter((c) => ids.has(c.id));
  return cuales.length === 1 ? cuales[0]! : null;
}

/** Si ese banco tiene una sola cuenta en Koontar a la que no se le conoce otro número. */
function unicaDelBanco(
  banco: string | null,
  ctx: ContextoAnotar,
  sirve: (c: CuentaConSaldo) => boolean,
): CuentaConSaldo | null {
  if (!banco) return null;
  const c = vivas(ctx).filter((x) => x.institucion_id === banco && sirve(x));
  return c.length === 1 ? c[0]! : null;
}

const positivo = (m: TextoMonto) => {
  const c = aCentavos(m);
  return c < 0n ? -c : c;
};

/** Uno que ya está: mismo monto y cuenta, y mismos días. Cada uno se usa una sola vez. */
export function buscarRepetido(
  b: Pick<Borrador, 'tipo' | 'monto' | 'fecha' | 'cuentaId' | 'otraCuentaId' | 'descripcion'>,
  ctx: ContextoAnotar,
  usados: Set<string>,
  dias: number,
): Borrador['repetido'] {
  const c = positivo(b.monto);
  const mio = comercioDe(b.descripcion);
  const entra = b.tipo === 'ingreso';
  for (const h of ctx.historia) {
    if (usados.has(h.id) || positivo(h.importe) !== c) continue;
    if (Math.abs(fechas.diasEntre(h.fecha, b.fecha)) > dias) continue;
    if ((h.tipo === 'ingreso') !== entra && h.tipo !== 'transferencia') continue;
    const suyas = [h.cuentaId, h.otraCuentaId];
    const mismaCuenta =
      b.cuentaId !== null &&
      suyas.includes(b.cuentaId) &&
      (!b.otraCuentaId || !h.otraCuentaId || suyas.includes(b.otraCuentaId));
    const suyo = comercioDe(h.nombre);
    const mismoNombre =
      mio.length > 2 && suyo.length > 2 && (mio.includes(suyo) || suyo.includes(mio));
    if (mismaCuenta ? dias > 0 || mismoNombre : mismoNombre && h.fecha === b.fecha) {
      usados.add(h.id);
      return { id: h.id, nombre: h.nombre, fecha: h.fecha };
    }
  }
  return null;
}

function armar(
  p: Omit<Borrador, 'categoriaId' | 'repetido' | 'incluido' | 'factura'> & {
    categoriaId?: string | null;
    factura?: Factura | null;
  },
  ctx: ContextoAnotar,
  usados: Set<string>,
  dias: number,
  texto = p.descripcion,
): Borrador {
  const conCategoria = p.tipo === 'gasto' || p.tipo === 'ingreso';
  const repetido = buscarRepetido(p, ctx, usados, dias);
  return {
    ...p,
    factura: p.factura ?? null,
    categoriaId: conCategoria
      ? (p.categoriaId ??
        sugerirCategoria(texto, p.tipo as 'gasto' | 'ingreso', ctx) ??
        porNombre(texto, p.tipo as 'gasto' | 'ingreso', ctx.categorias))
      : null,
    repetido,
    incluido: repetido === null,
  };
}

/** Palabras de todos los días → categoría de las que trae Koontar. */
const COTIDIANO: [string, RegExp][] = [
  [
    'Colmado y comida',
    /\bcomida\b|almuerzo|desayuno|\bcena\b|\bpan\b|colmado|platano|\bhielo\b|botellon|empanada|chimi|picadera/,
  ],
  ['Supermercado', /\bsuper\b|\bcompra del mes\b|\bviveres\b|\bmercado\b/],
  ['Combustible', /gasolina|gasoil|\bglp\b|\bgas (?:del|para el) carro\b/],
  [
    'Transporte',
    /motoconcho|concho|guagua|pasaje|\btaxi\b|\bmetro\b|teleferico|carro publico|\bmotor\b/,
  ],
  [
    'Salidas',
    /\bcafe\b|cerveza|\btrago|discoteca|\bcine\b|restaurante|\bpizza\b|helado|fiesta|\bromo\b/,
  ],
  ['Salud y farmacia', /pastillas?|medicina|medicamento|doctor|medico|consulta|dentista|analisis/],
  ['Recargas', /recarga|paquetico|minutos/],
  ['Luz', /\bluz\b/],
  ['Agua', /\bagua\b/],
  ['Internet y teléfono', /internet|telefono|celular|wifi|\bplan\b/],
  ['Alquiler o hipoteca', /alquiler|\brenta\b|hipoteca|la casa/],
  ['Colegio y estudios', /colegio|universidad|matricula|\blibros?\b|cuadernos?|\bcurso\b/],
  ['Ropa y cuidado personal', /ropa|zapatos?|\btenis\b|pelo|barberia|\bsalon\b|\bunas\b|perfume/],
  ['Hogar', /detergente|limpieza|bombillo|muebles?|cocina|\bgas\b/],
  ['Mascotas', /perr[oa]|gat[oa]s?\b|veterinari/],
  ['Regalos', /regalo|cumpleanos|ofrenda|diezmo|donacion/],
  ['Ayuda a la familia', /\bmama\b|\bpapa\b|\bhij[oa]s?\b|abuel[oa]|herman[oa]/],
];
const COTIDIANO_INGRESO: [string, RegExp][] = [
  ['Sueldo', /quincena|sueldo|salario|nomina|\bpagaron\b/],
  ['Negocio y ventas', /vendi|venta|trabajo|chiripa|cliente|proyecto/],
  ['Remesas recibidas', /remesa|\benviaron de\b/],
];

function porNombre(
  texto: string,
  tipo: 'gasto' | 'ingreso',
  categorias: readonly Categoria[],
): string | null {
  const t = normal(texto);
  if (!t) return null;
  const mias = categorias.filter((c) => c.tipo === tipo && !c.archivada_en && !c.sistema);
  // La persona dijo el nombre de su propia categoría.
  const directa = mias.find((c) => {
    const n = normal(c.nombre);
    return (
      n.length > 2 && (t === n || new RegExp(`\\b${n.replace(/[^a-z0-9 ]/g, '.')}\\b`).test(t))
    );
  });
  if (directa) return directa.id;
  for (const [nombre, re] of tipo === 'gasto' ? COTIDIANO : COTIDIANO_INGRESO) {
    if (!re.test(t)) continue;
    const n = normal(nombre);
    const c =
      mias.find((x) => normal(x.nombre) === n) ??
      mias.find((x) => normal(x.nombre).split(' ')[0] === n.split(' ')[0]);
    if (c) return c.id;
  }
  return null;
}

/** La categoría para un texto libre: lo aprendido, los comercios conocidos y lo cotidiano. */
export function categoriaPara(
  texto: string,
  tipo: 'gasto' | 'ingreso',
  ctx: Pick<ContextoAnotar, 'categorias' | 'historial'>,
): string | null {
  if (!texto.trim()) return null;
  return sugerirCategoria(texto, tipo, ctx) ?? porNombre(texto, tipo, ctx.categorias);
}

// ------------------------------------------------------------------ desde una frase

export function deFrase(
  leidas: readonly FraseLeida[],
  ctx: ContextoAnotar,
  solicitud: () => string,
  frase = '',
): Borrador[] {
  const usados = new Set<string>();
  return leidas.map((x) => {
    const cuenta =
      ctx.cuentas.find((c) => c.id === x.cuentaId) ??
      cuentaHabitual(ctx, x.moneda ?? ctx.moneda) ??
      cuentaHabitual(ctx, ctx.moneda);
    return armar(
      {
        solicitud: solicitud(),
        origen: 'frase',
        tipo: x.tipo,
        monto: x.monto,
        moneda: x.moneda ?? cuenta?.moneda ?? ctx.moneda,
        descripcion: x.descripcion,
        fecha: x.fecha,
        cuentaId: cuenta?.id ?? null,
        otraCuentaId: x.otraCuentaId,
        numeros: null,
      },
      ctx,
      usados,
      0,
      x.descripcion || (leidas.length === 1 ? frase : ''),
    );
  });
}

// ------------------------------------------------------------------ desde un aviso del banco

export function deAviso(a: AvisoBanco, ctx: ContextoAnotar, turno = 0): Borrador[] {
  const usados = new Set<string>();
  const deLaMoneda = (c: CuentaConSaldo | null) => (c && c.moneda === a.moneda ? c : null);
  const origen =
    deLaMoneda(cuentaPorNumero(a.origen4, a.banco, ctx)) ??
    (a.clase === 'deposito'
      ? null
      : deLaMoneda(unicaDelBanco(a.banco, ctx, (c) => operable(c) && c.moneda === a.moneda)));
  let destino = deLaMoneda(cuentaPorNumero(a.destino4, null, ctx));
  if (destino && destino.id === origen?.id) destino = null;

  const clave = a.confirmacion
    ? `aviso|${a.banco}|${a.confirmacion}|${a.monto}`
    : `aviso|${a.banco}|${a.clase}|${a.monto}|${a.fecha}|${normal(a.quien ?? '')}|${a.origen4}|${turno}`;
  const base = {
    solicitud: solicitudDe(clave),
    origen: 'aviso' as const,
    monto: a.monto,
    moneda: a.moneda,
    fecha: a.fecha,
    numeros: { origen: a.origen4, destino: a.destino4, banco: a.banco },
  };
  const quien = a.quien ?? a.concepto ?? '';
  const nombre = [a.quien && nombreComercio(a.quien), a.concepto]
    .filter(Boolean)
    .join(', ')
    .slice(0, 80);

  let b: Omit<Parameters<typeof armar>[0], keyof typeof base>;
  const efectivo = vivas(ctx).find((c) => c.tipo === 'efectivo' && c.moneda === a.moneda);
  if (a.clase === 'retiro' && efectivo) {
    b = {
      tipo: 'transferencia',
      descripcion: nombre || 'Retiro en cajero',
      cuentaId: origen?.id ?? null,
      otraCuentaId: efectivo.id,
    };
  } else if (a.clase === 'pago_tarjeta') {
    const tarjeta =
      destino ??
      deLaMoneda(unicaDelBanco(a.banco, ctx, (c) => c.tipo === 'tarjeta' && c.moneda === a.moneda));
    const paga = origen && !esDeuda(origen.tipo) ? origen : null;
    b = tarjeta
      ? {
          tipo: 'pago_deuda',
          descripcion: `Pago de ${tarjeta.nombre}`,
          cuentaId: paga?.id ?? cuentaHabitual(ctx, a.moneda)?.id ?? null,
          otraCuentaId: tarjeta.id,
        }
      : {
          tipo: 'gasto',
          descripcion: nombre || 'Pago de tarjeta',
          cuentaId: paga?.id ?? null,
          otraCuentaId: null,
        };
  } else if (a.clase === 'deposito') {
    const mia =
      destino ??
      deLaMoneda(cuentaPorNumero(a.origen4, a.banco, ctx)) ??
      deLaMoneda(
        unicaDelBanco(
          a.banco,
          ctx,
          (c) => operable(c) && c.tipo !== 'tarjeta' && c.moneda === a.moneda,
        ),
      );
    b = {
      tipo: 'ingreso',
      descripcion: nombre || 'Depósito',
      cuentaId: mia?.id ?? null,
      otraCuentaId: null,
    };
  } else if (origen && destino) {
    // Entre dos cuentas suyas: ni gasto ni ingreso.
    b = {
      tipo: esDeuda(destino.tipo) ? 'pago_deuda' : 'transferencia',
      descripcion: a.concepto ?? `A ${destino.nombre}`,
      cuentaId: origen.id,
      otraCuentaId: destino.id,
    };
  } else if (destino && !origen && a.clase === 'transferencia') {
    b = {
      tipo: 'ingreso',
      descripcion: nombre || 'Transferencia recibida',
      cuentaId: destino.id,
      otraCuentaId: null,
    };
  } else {
    b = {
      tipo: 'gasto',
      descripcion: nombre || 'Compra',
      cuentaId: origen?.id ?? null,
      otraCuentaId: null,
    };
  }
  const salida = [armar({ ...base, ...b }, ctx, usados, 2, `${quien} ${a.concepto ?? ''}`)];

  // El impuesto o la comisión que el mismo aviso dice que cobraron.
  if (a.cargo && b.tipo !== 'ingreso') {
    const texto = 'Impuesto por transferencia';
    salida.push(
      armar(
        {
          ...base,
          solicitud: solicitudDe(`${clave}|cargo`),
          tipo: 'gasto',
          monto: a.cargo,
          descripcion: texto,
          cuentaId: b.cuentaId,
          otraCuentaId: null,
          categoriaId:
            ctx.categorias.find(
              (c) =>
                !c.archivada_en &&
                (c.sistema === 'intereses' || normal(c.nombre) === 'intereses y cargos'),
            )?.id ?? null,
        },
        ctx,
        usados,
        2,
        texto,
      ),
    );
  }
  return salida;
}

// ------------------------------------------------------------------ desde una factura

export function deFactura(f: Factura, ctx: ContextoAnotar, solicitud: () => string): Borrador {
  const cuenta = cuentaHabitual(ctx, f.moneda) ?? cuentaHabitual(ctx, ctx.moneda);
  return armar(
    {
      solicitud: f.rnc && f.ncf ? solicitudDe(`factura|${f.rnc}|${f.ncf}`) : solicitud(),
      origen: 'factura',
      tipo: 'gasto',
      monto: f.total ?? '0',
      moneda: f.moneda,
      descripcion: f.comercio ? nombreComercio(f.comercio) : '',
      fecha: f.fecha ?? ctx.hoy,
      cuentaId: cuenta?.id ?? null,
      otraCuentaId: null,
      numeros: null,
      factura: f,
    },
    ctx,
    new Set(),
    // La compra pudo entrar por un aviso del banco uno o dos días después.
    2,
  );
}

// ------------------------------------------------------------------ revisar y enviar

export type FaltaBorrador = 'monto' | 'cuenta' | 'otra' | 'moneda';

/** Lo que falta para poder guardarlo. */
export function falta(
  b: Borrador,
  cuentas: readonly CuentaConSaldo[],
  tasaDe: TasaDe = SIN_TASAS,
): FaltaBorrador | null {
  if (aCentavos(b.monto) <= 0n) return 'monto';
  const c = cuentas.find((x) => x.id === b.cuentaId);
  if (!c) return 'cuenta';
  const simple = b.tipo === 'gasto' || b.tipo === 'ingreso';
  // Un gasto en dólares se puede pagar con la cuenta en pesos, si se sabe a cuánto.
  if (c.moneda !== b.moneda && !(simple && tasaDe(b.moneda) && tasaDe(c.moneda))) return 'moneda';
  if (b.tipo === 'transferencia' || b.tipo === 'pago_deuda') {
    const o = cuentas.find((x) => x.id === b.otraCuentaId);
    if (!o || o.id === c.id) return 'otra';
    if (o.moneda !== c.moneda) return 'moneda';
  }
  return null;
}

/** El cuerpo de registrar_movimiento. */
export function aEnvio(
  b: Borrador,
  espacioId: string,
  cuentas: readonly CuentaConSaldo[] = [],
  tasaDe: TasaDe = SIN_TASAS,
) {
  const simple = b.tipo === 'gasto' || b.tipo === 'ingreso';
  const cuenta = cuentas.find((c) => c.id === b.cuentaId);
  const de = tasaDe(b.moneda);
  const a = cuenta && tasaDe(cuenta.moneda);
  const enOtra = simple && cuenta && cuenta.moneda !== b.moneda && de && a;
  return {
    espacio_id: espacioId,
    solicitud_id: b.solicitud,
    tipo: b.tipo,
    fecha: b.fecha,
    cuenta_id: b.cuentaId,
    monto: enOtra ? convertir(b.monto, de, a) : b.monto,
    ...(enOtra ? { moneda_original: b.moneda, monto_original: b.monto } : null),
    descripcion: b.descripcion.trim() || null,
    ...(simple ? { categoria_id: b.categoriaId } : { cuenta_destino_id: b.otraCuentaId }),
  };
}
