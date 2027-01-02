// De lo que se entendió (una frase, un aviso del banco, una factura) a movimientos listos para
// revisar y guardar. Aquí se decide la cuenta, la categoría y si ya estaba. Lógica pura.
import { aCentavos, convertir, fechas, type Fecha, type TextoMonto } from '@koontar/core';

import type { Categoria, CuentaConSaldo, Viaje } from '@/lib/tipos';

import type { Hecho } from '../historia/datos';
import { nombreComercio } from '../historia/nombre';
import { normal } from '../importar/lectura/valores';
import {
  aprendida,
  categoriaLlamada,
  comercioDe,
  esDeuda,
  porComercio,
  solicitudDe,
  sugerirCategoria,
  type CuentaConocida,
  type Historial,
} from '../importar/preparar';

import type { AvisoBanco } from './aviso';
import { conPalabras, cotidianas } from './cotidiano';
import type { Factura } from './factura';
import type { FraseLeida, TipoFrase } from './frase';
import type { Lista } from './papel';

export type Borrador = {
  /** Identifica el envío: si se guarda dos veces lo mismo, el servidor no lo duplica. */
  solicitud: string;
  origen: 'frase' | 'aviso' | 'factura';
  tipo: TipoFrase;
  monto: TextoMonto;
  moneda: string;
  descripcion: string;
  fecha: Fecha;
  cuentaId: string | null;
  otraCuentaId: string | null;
  categoriaId: string | null;
  /** Lo gastado durante un viaje se suma a ese viaje. */
  viajeId: string | null;
  /** Quién me debe o a quién le debo; en esos tipos, cuentaId null es "no pasó por una cuenta". */
  persona: string | null;
  /** Lo que se puede entender de dos formas: hasta que se contesta no se guarda. */
  pregunta: Pregunta | null;
  factura: Factura | null;
  /** Los últimos cuatro que venían en el aviso, para aprender de qué cuenta son. */
  numeros: { origen: string | null; destino: string | null; banco: string | null } | null;
  /** Un movimiento que ya está y parece este mismo. */
  repetido: { id: string; nombre: string; fecha: Fecha } | null;
  /** Una cifra que no se leyó clara en la foto: se pide compararla. */
  dudoso?: boolean;
  /** Se guarda solo si está marcado. */
  incluido: boolean;
};

export type Pregunta = {
  texto: string;
  respuestas: { etiqueta: string; cambio: Partial<Borrador> }[];
};

export type ContextoAnotar = {
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  historial: Historial;
  historia: readonly Hecho[];
  conocidas: readonly CuentaConocida[];
  moneda: string;
  hoy: Fecha;
  viajes?: readonly Pick<Viaje, 'id' | 'desde' | 'hasta'>[];
};

/** Cuánta moneda principal vale una unidad de cada moneda; null si no se sabe. */
export type TasaDe = (moneda: string) => string | null;
const SIN_TASAS: TasaDe = () => null;

const vivas = (ctx: ContextoAnotar) => ctx.cuentas.filter((c) => !c.archivada_en);
/** ¿Es entre la persona y alguien más, no entre sus cuentas? */
export const entrePersonas = (tipo: TipoFrase) => tipo === 'me_deben' || tipo === 'le_debo';
/** Lo que lleva categoría, y de qué tipo: una devolución va en la del gasto que baja. */
export const tipoCategoria = (tipo: TipoFrase): 'gasto' | 'ingreso' | null =>
  tipo === 'ingreso' ? 'ingreso' : tipo === 'gasto' || tipo === 'devolucion' ? 'gasto' : null;

/** El viaje que estaba en curso ese día. */
export function viajeDe(tipo: TipoFrase, fecha: Fecha, ctx: ContextoAnotar): string | null {
  if (tipoCategoria(tipo) !== 'gasto') return null;
  return ctx.viajes?.find((v) => v.desde <= fecha && fecha <= v.hasta)?.id ?? null;
}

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
    if (!new RegExp(`(?:^|\\D)${cuatro}(?!\\d)`).test(c.nombre)) continue;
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
  const entra = b.tipo === 'ingreso' || b.tipo === 'devolucion';
  if (entrePersonas(b.tipo)) return null;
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
  p: Omit<
    Borrador,
    'categoriaId' | 'repetido' | 'incluido' | 'factura' | 'viajeId' | 'persona' | 'pregunta'
  > & {
    persona?: string | null;
    categoriaId?: string | null;
    factura?: Factura | null;
  },
  ctx: ContextoAnotar,
  usados: Set<string>,
  dias: number,
  texto = p.descripcion,
): Borrador {
  const conCategoria = tipoCategoria(p.tipo);
  const repetido = buscarRepetido(p, ctx, usados, dias);
  return {
    ...p,
    factura: p.factura ?? null,
    persona: p.persona ?? null,
    pregunta: null,
    viajeId: viajeDe(p.tipo, p.fecha, ctx),
    categoriaId: conCategoria
      ? (p.categoriaId ??
        // El banco y la factura nombran el comercio; lo demás lo dijo la persona.
        (p.origen === 'frase' ? null : sugerirCategoria(texto, conCategoria, ctx)) ??
        categoriaPara(texto, conCategoria, ctx))
      : null,
    repetido,
    incluido: repetido === null,
  };
}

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
  return directa?.id ?? null;
}

/** La categoría para un texto libre: lo aprendido, los comercios conocidos y lo cotidiano. */
export function categoriaPara(
  texto: string,
  tipo: 'gasto' | 'ingreso',
  ctx: Pick<ContextoAnotar, 'categorias' | 'historial'>,
): string | null {
  if (!texto.trim()) return null;
  const mias = ctx.categorias.filter((c) => c.tipo === tipo && !c.archivada_en);
  const dicha = (cuales: 'claras' | 'vagas', masQue = 0) => {
    for (const { categoria, fuerza } of cotidianas(texto, tipo, cuales)) {
      const id = fuerza > masQue ? categoriaLlamada(categoria, mias) : null;
      if (id) return id;
    }
    return null;
  };
  const suya = mias.find((c) => c.id === porNombre(texto, tipo, mias));
  // «Botellón de agua» no es la factura del agua, aunque haya una categoría que se llame Agua.
  const masConcreta = suya && conPalabras(suya.nombre) ? dicha('claras', suya.nombre.length) : null;
  // «Camisas en La Sirena» es ropa aunque la tienda sea un súper: lo que se compró va primero.
  return (
    aprendida(texto, tipo, ctx) ??
    masConcreta ??
    suya?.id ??
    dicha('claras') ??
    porComercio(texto, tipo, mias) ??
    dicha('vagas')
  );
}

// ------------------------------------------------------------------ desde una frase

export function deFrase(
  leidas: readonly FraseLeida[],
  ctx: ContextoAnotar,
  solicitud: () => string,
  frase = '',
): Borrador[] {
  const usados = new Set<string>();
  const hacer = (x: Omit<FraseLeida, 'pregunta'>, id: string, vistos: Set<string>): Borrador => {
    const habitual = cuentaHabitual(ctx, x.moneda ?? ctx.moneda) ?? cuentaHabitual(ctx, ctx.moneda);
    const mia = ctx.cuentas.find((c) => c.id === x.cuentaId) ?? (x.sinCuenta ? null : habitual);
    // "Juan me pagó 500": sale de lo que Juan debía y entra a la cuenta de siempre.
    const cobro = x.tipo === 'transferencia' && mia?.tipo === 'por_cobrar';
    // "Pasé 1000 al ahorro" sin decir de dónde, cuando la de siempre es ese mismo ahorro.
    const otra = x.otraCuentaId ?? (cobro ? (habitual?.id ?? null) : null);
    const cuenta =
      mia && mia.id === otra
        ? (vivas(ctx).find((c) => operable(c) && c.id !== otra && c.moneda === mia.moneda) ?? null)
        : mia;
    return armar(
      {
        solicitud: id,
        origen: 'frase',
        tipo: x.tipo,
        monto: x.monto,
        moneda: x.moneda ?? cuenta?.moneda ?? ctx.moneda,
        descripcion: x.descripcion,
        fecha: x.fecha,
        cuentaId: cuenta?.id ?? null,
        otraCuentaId: otra,
        persona: x.persona,
        numeros: null,
      },
      ctx,
      vistos,
      0,
      x.descripcion || (leidas.length === 1 ? frase : ''),
    );
  };
  return leidas.map(({ pregunta, ...x }) => {
    const id = solicitud();
    const b = hacer(x, id, usados);
    if (!pregunta) return b;
    return {
      ...b,
      pregunta: {
        texto: pregunta.texto,
        respuestas: pregunta.respuestas.map((r) => ({
          etiqueta: r.etiqueta,
          cambio: {
            ...(r.cambio ? hacer({ ...x, ...r.cambio }, id, new Set()) : { incluido: false }),
            pregunta: null,
          },
        })),
      },
    };
  });
}

// ------------------------------------------------------------------ desde un aviso del banco

/** La compra que se está devolviendo: el mismo monto en la misma cuenta, hasta 90 días antes. */
function compraDevuelta(a: AvisoBanco, cuentaId: string | null, ctx: ContextoAnotar): Hecho | null {
  const c = positivo(a.monto);
  const suyo = comercioDe(a.quien ?? '');
  const iguales = ctx.historia.filter((h) => {
    const dias = fechas.diasEntre(h.fecha, a.fecha);
    return (
      h.tipo === 'gasto' &&
      positivo(h.importe) === c &&
      dias >= 0 &&
      dias <= 90 &&
      (!cuentaId || h.cuentaId === cuentaId)
    );
  });
  return (
    iguales.find((h) => suyo.length > 2 && comercioDe(h.nombre).includes(suyo)) ??
    (suyo.length > 2 ? null : (iguales[0] ?? null))
  );
}

export function deAviso(a: AvisoBanco, ctx: ContextoAnotar, turno = 0): Borrador[] {
  const usados = new Set<string>();
  const deLaMoneda = (c: CuentaConSaldo | null) => (c && c.moneda === a.moneda ? c : null);
  const origen =
    deLaMoneda(cuentaPorNumero(a.origen4, a.banco, ctx)) ??
    (a.clase === 'deposito' || a.clase === 'devolucion'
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
  } else if (a.clase === 'devolucion') {
    // Vuelve a la tarjeta o cuenta con que se pagó, y a la categoría de esa compra.
    const mia =
      destino ??
      origen ??
      deLaMoneda(unicaDelBanco(a.banco, ctx, (c) => operable(c) && c.moneda === a.moneda));
    const compra = compraDevuelta(a, mia?.id ?? null, ctx);
    b = {
      tipo: 'devolucion',
      descripcion: nombre ? `Devolución de ${nombre}`.slice(0, 80) : 'Devolución',
      cuentaId: mia?.id ?? null,
      otraCuentaId: null,
      categoriaId: compra?.categorias.length === 1 ? compra.categorias[0]!.id : undefined,
    };
    // "Reversada" sin la compra anotada: nunca salió de las cuentas de Koontar.
    if (a.reversada && !compra) return [];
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
  if (a.cargo && b.tipo !== 'ingreso' && b.tipo !== 'devolucion') {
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

/** De qué fue, por lo que se compró: la categoría que junta más de la mitad del dinero. */
function categoriaPorArticulos(f: Factura, ctx: ContextoAnotar): string | null {
  const votos = new Map<string, bigint>();
  let todo = 0n;
  for (const a of f.articulos) {
    const c = aCentavos(a.monto);
    todo += c;
    const id = categoriaPara(a.nombre, 'gasto', ctx);
    if (id) votos.set(id, (votos.get(id) ?? 0n) + c);
  }
  return [...votos].find(([, c]) => c * 2n > todo)?.[0] ?? null;
}

/** La cuenta con que se pagó, por los cuatro números de la tarjeta o porque fue en efectivo. */
function cuentaDelPago(f: Factura, ctx: ContextoAnotar): CuentaConSaldo | null {
  const mias = vivas(ctx).filter((c) => operable(c) && c.moneda === f.moneda);
  const unica = (x: readonly CuentaConSaldo[]) => (x.length === 1 ? x[0]! : null);
  return (
    cuentaPorNumero(f.pago?.ultimos4 ?? null, null, ctx) ??
    (f.pago?.forma === 'efectivo'
      ? (mias.find((c) => c.tipo === 'efectivo') ?? null)
      : f.pago?.forma === 'tarjeta'
        ? unica(mias.filter((c) => c.tipo === 'tarjeta'))
        : null) ??
    cuentaHabitual(ctx, f.moneda) ??
    cuentaHabitual(ctx, ctx.moneda)
  );
}

const YA_PAGADO = (texto: string): Pregunta => ({
  texto,
  respuestas: [
    { etiqueta: 'Sí, ya pagué', cambio: { pregunta: null } },
    { etiqueta: 'Todavía no', cambio: { incluido: false, pregunta: null } },
  ],
});

export function deFactura(f: Factura, ctx: ContextoAnotar, solicitud: () => string): Borrador {
  const id = f.rnc && f.ncf ? solicitudDe(`factura|${f.rnc}|${f.ncf}`) : solicitud();
  const comercio = f.comercio ? nombreComercio(f.comercio) : '';
  const conocida = cuentaPorNumero(f.pago?.ultimos4 ?? null, null, ctx);
  // Lo que todavía no se ha pagado, si se paga, es hoy.
  const sinPagar = f.clase === 'cotizacion' || f.clase === 'por_pagar';
  const hacer = (tipo: TipoFrase): Borrador => {
    const entra = tipo === 'ingreso';
    const nomina = f.clase === 'nomina';
    const descripcion = nomina
      ? `Sueldo${comercio ? ` de ${comercio}` : ''}`
      : f.clase === 'recibo'
        ? f.concepto || comercio
        : f.clase === 'devolucion'
          ? `Devolución${comercio ? ` de ${comercio}` : ''}`
          : comercio || f.concepto || '';
    const cuenta = entra
      ? (vivas(ctx).find(
          (c) => c.principal && operable(c) && c.tipo !== 'tarjeta' && c.moneda === f.moneda,
        ) ??
        vivas(ctx).find((c) => operable(c) && c.tipo !== 'tarjeta' && c.moneda === f.moneda) ??
        null)
      : cuentaDelPago(f, ctx);
    const b = armar(
      {
        solicitud: id,
        origen: 'factura',
        tipo,
        monto: f.total ?? '0',
        moneda: f.moneda,
        descripcion: descripcion.slice(0, 80),
        fecha: sinPagar ? ctx.hoy : (f.fecha ?? ctx.hoy),
        cuentaId: cuenta?.id ?? null,
        otraCuentaId: null,
        numeros:
          conocida && !entra ? { origen: f.pago!.ultimos4, destino: null, banco: null } : null,
        factura: f,
      },
      ctx,
      new Set(),
      // La compra pudo entrar por un aviso del banco uno o dos días después.
      2,
      nomina ? 'sueldo' : f.clase === 'devolucion' ? comercio : descripcion,
    );
    return {
      ...b,
      dudoso: !f.seguro,
      categoriaId:
        b.categoriaId ??
        (tipoCategoria(tipo) === 'gasto'
          ? (categoriaPara(f.giro ?? '', 'gasto', ctx) ?? categoriaPorArticulos(f, ctx))
          : null),
    };
  };
  const b = hacer(
    f.clase === 'nomina' ? 'ingreso' : f.clase === 'devolucion' ? 'devolucion' : 'gasto',
  );
  if (f.clase === 'recibo')
    return {
      ...b,
      pregunta: {
        texto: '¿Pagaste tú o te pagaron?',
        respuestas: [
          { etiqueta: 'Pagué yo', cambio: { pregunta: null } },
          { etiqueta: 'Me pagaron', cambio: { ...hacer('ingreso'), pregunta: null } },
        ],
      },
    };
  if (sinPagar)
    return {
      ...b,
      pregunta: YA_PAGADO(
        f.clase === 'cotizacion'
          ? 'Es una cotización. ¿Ya la pagaste?'
          : f.vence
            ? `${f.vence < ctx.hoy ? 'Venció' : 'Vence'} el ${fechas.corta(f.vence, ctx.hoy)}. ¿Ya la pagaste?`
            : 'Es una factura por pagar. ¿Ya la pagaste?',
      ),
    };
  return b;
}

// ------------------------------------------------------------------ desde una lista escrita

export function deLista(
  lista: Lista,
  ctx: ContextoAnotar,
  solicitud: (n: number, monto: string) => string,
): Borrador[] {
  const usados = new Set<string>();
  // La suma no da el total escrito y todas se leyeron claras: no se sabe cuál es.
  const todas = lista.cuadra === false && !lista.apuntes.some((a) => a.dudoso);
  return lista.apuntes.map((a, n): Borrador => {
    const moneda = a.moneda ?? ctx.moneda;
    const cuenta = cuentaHabitual(ctx, moneda) ?? cuentaHabitual(ctx, ctx.moneda);
    return {
      ...armar(
        {
          solicitud: solicitud(n, a.monto),
          origen: 'frase',
          tipo: a.tipo,
          monto: a.monto,
          moneda,
          descripcion: entrePersonas(a.tipo) ? '' : a.texto[0]!.toUpperCase() + a.texto.slice(1),
          persona: entrePersonas(a.tipo) ? a.texto : null,
          fecha: a.fecha ?? ctx.hoy,
          // Apuntar quién debe no dice que el dinero saliera hoy de una cuenta.
          cuentaId: entrePersonas(a.tipo) ? null : (cuenta?.id ?? null),
          otraCuentaId: null,
          numeros: null,
        },
        ctx,
        usados,
        0,
      ),
      dudoso: a.dudoso || todas,
      pregunta: lista.porPagar && a.tipo === 'gasto' ? YA_PAGADO('¿Ya lo pagaste?') : null,
    };
  });
}

// ------------------------------------------------------------------ revisar y enviar

export type FaltaBorrador =
  'respuesta' | 'monto' | 'cuenta' | 'otra' | 'moneda' | 'tasa' | 'persona';

/** Lo que falta para poder guardarlo. */
export function falta(
  b: Borrador,
  cuentas: readonly CuentaConSaldo[],
  tasaDe: TasaDe = SIN_TASAS,
): FaltaBorrador | null {
  if (b.pregunta) return 'respuesta';
  if (aCentavos(b.monto) <= 0n) return 'monto';
  const c = cuentas.find((x) => x.id === b.cuentaId);
  if (entrePersonas(b.tipo)) {
    if (!b.persona?.trim()) return 'persona';
    // Sin cuenta solo se anota la deuda; con cuenta, el dinero va en la moneda de esa cuenta.
    return c && c.moneda !== b.moneda ? 'moneda' : null;
  }
  if (!c) return 'cuenta';
  const simple = tipoCategoria(b.tipo) !== null;
  // Un gasto en dólares se puede pagar con la cuenta en pesos, si se sabe a cuánto.
  if (c.moneda !== b.moneda && !(simple && tasaDe(b.moneda) && tasaDe(c.moneda)))
    return simple ? 'tasa' : 'moneda';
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
  const simple = tipoCategoria(b.tipo) !== null;
  const cuenta = cuentas.find((c) => c.id === b.cuentaId);
  const de = tasaDe(b.moneda);
  const a = cuenta && tasaDe(cuenta.moneda);
  const enOtra = simple && cuenta && cuenta.moneda !== b.moneda && de && a;
  return {
    espacio_id: espacioId,
    solicitud_id: b.solicitud,
    tipo: b.tipo === 'devolucion' ? 'ingreso' : b.tipo,
    ...(b.tipo === 'devolucion' ? { devolucion: true } : null),
    fecha: b.fecha,
    cuenta_id: b.cuentaId,
    monto: enOtra ? convertir(b.monto, de, a) : b.monto,
    ...(enOtra ? { moneda_original: b.moneda, monto_original: b.monto } : null),
    descripcion: b.descripcion.trim() || null,
    ...(simple
      ? { categoria_id: b.categoriaId, viaje_id: b.tipo === 'ingreso' ? null : b.viajeId }
      : { cuenta_destino_id: b.otraCuentaId }),
  };
}

/** El cuerpo de anotar_me_deben o anotar_le_debo. */
export function aEnvioPersona(b: Borrador, espacioId: string) {
  const comun = {
    espacio_id: espacioId,
    solicitud_id: b.solicitud,
    fecha: b.fecha,
    cuenta_id: b.cuentaId,
    moneda: b.moneda,
    descripcion: b.descripcion.trim() || null,
  };
  const persona = b.persona!.trim();
  return b.tipo === 'me_deben'
    ? {
        rpc: 'anotar_me_deben' as const,
        p: { ...comun, total: b.monto, partes: [{ persona, monto: b.monto }] },
      }
    : { rpc: 'anotar_le_debo' as const, p: { ...comun, persona, monto: b.monto } };
}
