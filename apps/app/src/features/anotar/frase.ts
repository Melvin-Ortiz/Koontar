// "500 de comida en la tarjeta Popular y 200 de motoconcho" → dos gastos. Entiende lo que la
// persona escribe o dicta: varios movimientos por frase, montos en números o en palabras, la
// fecha, la cuenta y quién le pagó, le prestó o le debe. Cuando una frase se puede leer de dos
// formas, no escoge: devuelve la pregunta con sus respuestas. Lógica pura.
import { deCentavos, fechas, formatear, type Fecha, type TextoMonto } from '@koontar/core';

import type { CuentaConSaldo } from '@/lib/tipos';

import { normal } from '../importar/lectura/valores';

import { cortarAccion, lugarDe, nombrar, plano, sinCharla } from './charla';
import { buscarMontos, leerCantidad, type MontoLeido } from './numeros';

export type TipoFrase =
  | 'gasto'
  | 'ingreso'
  /** Dinero de una compra que vuelve: entra a la cuenta y baja lo gastado. */
  | 'devolucion'
  | 'transferencia'
  | 'pago_deuda'
  | 'me_deben'
  | 'le_debo';

type Lectura = {
  tipo: TipoFrase;
  monto: TextoMonto;
  moneda: string | null;
  descripcion: string;
  fecha: Fecha;
  cuentaId: string | null;
  otraCuentaId: string | null;
  /** Quién debe o a quién se le debe. */
  persona: string | null;
  /** En lo prestado: el dinero no pasó por ninguna cuenta ("Juan me debe 500"). */
  sinCuenta: boolean;
};

export type Respuesta = {
  etiqueta: string;
  /** Cómo queda con esa respuesta; null si entonces no hay nada que anotar. */
  cambio: Partial<Lectura> | null;
};
export type FraseLeida = Lectura & {
  /** Se puede entender de más de una forma: lo contesta la persona. */
  pregunta: { texto: string; respuestas: Respuesta[] } | null;
};

// "iPhone" ya viene como se escribe.
const mayuscula = (t: string) => t.replace(/^\p{Ll}(?!\p{Lu})/u, (c) => c.toUpperCase());

// ------------------------------------------------------------------ partes de la frase

const RE_PREP = /^\s*(?:de|del|en|para|pa|pal|por|con|a|al|que)\s/;
/** Una acción nueva empieza otro movimiento, aunque no haya ni coma ni "y". */
const RE_OTRA_ACCION =
  /\s(?:mis? [a-z]+ )?(?:(?:me|nos|le|les|te|se me|se nos) )?(?:gaste|gastamos|pague|pagamos|compre|compramos|di|dimos|preste|cobre|recibi|mande|pase|saque|eche|puse|transferi|vendi|deposite|retire|abone|debo|deben?|pag(?:o|aron)|deposit(?:o|aron)|prest(?:o|aron)|regal(?:o|aron)|mand(?:o|aron)|envi(?:o|aron)|dieron|dio|desayune|almorce|cene|merende|recargue|llene|fui)\s/g;
/** Dónde empieza esa acción; "700 que gasté en el dentista" sigue hablando de los 700. */
function otraAccion(medio: string): number {
  for (const g of medio.matchAll(RE_OTRA_ACCION)) {
    const previo = medio.slice(0, g.index);
    if (/\b(?:que|cuando|donde|porque|si|no|lo|la|yo)$/.test(previo)) continue;
    // "Juan me debe": quién va delante.
    const quien = / ([a-z]+)$/.exec(previo);
    return quien && /^ (?:me|nos) /.test(g[0]) && NOMBRES_DE_PILA.has(quien[1]!)
      ? quien.index + 1
      : g.index + 1;
  }
  return -1;
}
/** Dónde empieza otra cosa con su artículo: "de comida | la luz". "De la niña" no es otra. */
function otraCosa(medio: string): number {
  for (const g of medio.matchAll(/\s(?:el|la|los|las|un|una)\s(?=\S)/g)) {
    const previo = medio.slice(0, g.index).trim();
    if (
      previo.includes(' ') &&
      !/\b(?:de|del|en|para|pa|por|con|a|al|y|entre|que|como)$/.test(previo)
    )
      return g.index + 1;
  }
  return -1;
}
/** Con qué empieza algo nuevo después de una "y": un verbo, un día, un lugar. */
const RE_EMPIEZA =
  /^(?:(?:que|me|nos|le|les|te|se|tambien|luego|despues|hoy|ayer|anoche|anteayer|el|la|los|las|un|una|mi|mis|ahi|de|del|en|para|por|con|a|al|como|otros?|otras?|unos|unas)\s|\S+(?:e|i|o|amos|imos|aron|ieron)\s*$|$)/;

/** Corta la frase en un pedazo por monto: en la última "y", coma o punto entre dos montos. */
function partir(s: string, montos: readonly MontoLeido[]): { desde: number; hasta: number }[] {
  const cortes = [0];
  for (let i = 1; i < montos.length; i++) {
    const a = montos[i - 1]!.hasta;
    const b = montos[i]!.desde;
    const medio = s.slice(a, b);
    const uniones = [
      ...medio.matchAll(/\s(?:y|e|mas|luego|despues|tambien|pero|sino)\s|[,;.\n]+\s*/g),
    ];
    const u = uniones.at(-1);
    const trasUnion = u ? u.index + u[0].length : -1;
    const accion = otraAccion(medio);
    const luego = s.slice(montos[i]!.hasta, montos[i + 1]?.desde ?? s.length);
    // "Pan y leche le di 200 a Juan" se corta en "le di"; "15,000 y de una vez pagué", en la "y".
    const enUnion = u && (/[,;.\n]/.test(u[0]) || RE_EMPIEZA.test(medio.slice(trasUnion, accion)));
    if (accion > trasUnion && !enUnion) {
      cortes.push(a + accion);
    } else if (u) {
      // "300 en pan y leche 200 en carne": la leche va con el pan, no con la carne.
      const suelta =
        /\s(?:y|e)\s/.test(u[0]) &&
        RE_PREP.test(medio) &&
        RE_PREP.test(luego) &&
        !RE_EMPIEZA.test(medio.slice(trasUnion));
      cortes.push(suelta ? b : a + trasUnion);
    } else if (!medio.trim() || RE_PREP.test(medio)) {
      // "500 de comida la luz 1,900": el segundo se queda sin nombre si no se corta en "la luz".
      const sigue = !luego.trim() || /^\s*(?:y|e)\s|^\s*[,;.]/.test(luego);
      const otro = sigue ? otraCosa(medio) : -1;
      cortes.push(otro > 0 ? a + otro : b);
    } else {
      // "Arroz 400 habichuela 120": lo de antes de cada monto es lo que costó eso.
      const suyo = s.slice(cortes[i - 1]!, montos[i - 1]!.desde);
      cortes.push(conNombre(suyo) ? a + 1 : b);
    }
  }
  cortes.push(s.length);
  return montos.map((_, i) => ({ desde: cortes[i]!, hasta: cortes[i + 1]! }));
}

/** ¿Dice qué fue, además del verbo? "Compré arroz" sí; "hoy gasté" no. */
const conNombre = (t: string) => {
  const c = cortarAccion(t)?.tras ?? t;
  return (
    c.replace(RELLENO, '').replace(COLA, '').trim().length > 2 &&
    !/^\s*(?:hoy|ayer|anoche)\s*$/.test(c)
  );
};

// ------------------------------------------------------------------ cuándo

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Habla de algo que todavía no pasa: "voy a pagar", "tengo que comprar", "pagaré". */
const RE_POR_HACER =
  /\b(?:voy a|vamos a|van a|va a|tengo que|tenemos que|hay que|debo (?:de )?(?:pagar|comprar|mandar)|me tocan?|quiero|quisiera|necesito|pienso|planeo|pagare|pagaremos|comprare|gastare|mandare|cobrare|recibire|me pagaran|me depositaran|por pagar|falta pagar|me falta)\b/;

type Cuando = {
  fecha: Fecha;
  texto: RegExp;
  /** "El 3 de enero", dicho en diciembre: el que viene, si no es el que pasó. */
  otra?: Fecha;
};

function buscarFecha(s: string, hoy: Fecha, porHacer: boolean): Cuando | null {
  const en = (dias: number, texto: RegExp): Cuando => ({
    fecha: fechas.sumarDias(hoy, dias),
    texto,
  });
  const { anio, mes, dia } = fechas.partes(hoy);
  if (/\bpasado manana\b/.test(s)) return en(2, /\bpasado manana\b/);
  // "esta mañana" y "a las 8 de la mañana" son hoy.
  const manana = /\b(?:(esta|la|de|por|en la|cada|media) )?manana\b/.exec(s);
  if (manana && !manana[1]) return en(1, /\bmanana\b/);
  if (/\b(?:anteayer|antier|antes de ayer|antenoche)\b/.test(s))
    return en(-2, /\b(?:anteayer|antier|antes de ayer|antenoche)\b/);
  if (/\b(?:ayer|anoche)\b/.test(s)) return en(-1, /\b(?:ayer|anoche)\b/);
  if (/\bhoy\b/.test(s)) return en(0, /\bhoy\b/);
  const cuantos = /\b(hace|en|dentro de) (\d{1,2}|[a-z]+) (dias?|semanas?|mes(?:es)?)\b/.exec(s);
  const n0 = cuantos && leerCantidad(cuantos[2]!);
  if (cuantos && n0) {
    const n = cuantos[1] === 'hace' ? -n0 : n0;
    const texto = new RegExp(`\\b${cuantos[0]}\\b`);
    if (cuantos[3]!.startsWith('dia')) return en(n, texto);
    if (cuantos[3]!.startsWith('semana')) return en(n * 7, texto);
    return { fecha: fechas.sumarMeses(hoy, n), texto };
  }
  const relativa = /\bla semana (pasada|que viene|proxima|entrante)\b|\bla proxima semana\b/.exec(
    s,
  );
  if (relativa) return en(relativa[1] === 'pasada' ? -7 : 7, new RegExp(relativa[0]));
  const delMes = /\bel mes (pasado|que viene|proximo|entrante)\b|\bel proximo mes\b/.exec(s);
  if (delMes)
    return {
      fecha: fechas.sumarMeses(hoy, delMes[1] === 'pasado' ? -1 : 1),
      texto: new RegExp(delMes[0]),
    };
  const d = new RegExp(
    `\\b(?:(?:el |este )?(proximo ))?(?:el |este )?(${DIAS.join('|')})( pasado| que viene| proximo)?\\b`,
  ).exec(s);
  if (d) {
    const de = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
    const cual = DIAS.indexOf(d[2]!);
    const adelante =
      d[3] !== ' pasado' && (porHacer || !!d[1] || /que viene|proximo/.test(d[3] ?? ''));
    return en(adelante ? (cual - de + 7) % 7 || 7 : -((de - cual + 7) % 7 || 7), new RegExp(d[0]));
  }
  const n =
    /\b(?:el )?(?:dia )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)(?: (?:de |del )?(20\d\d))?\b/.exec(
      s,
    ) ??
    /\b(?:el dia |el |dia )(\d{1,2})(?:[/-](\d{1,2})(?:[/-](\d{2,4}))?)?\b(?! ?(?:mil|pesos|dolares))/.exec(
      s,
    );
  if (n) {
    const m = !n[2]
      ? mes
      : /^\d/.test(n[2])
        ? Number(n[2])
        : MESES.indexOf(n[2].replace('setiembre', 'septiembre')) + 1;
    const dd = Number(n[1]);
    if (dd >= 1 && dd <= 31 && m >= 1 && m <= 12) {
      const suAnio = n[3] ? Number(n[3].length === 2 ? `20${n[3]}` : n[3]) : anio;
      const armar = (a: number, mm: number) =>
        fechas.crear(a, mm, Math.min(dd, fechas.diasDelMes(a, mm)));
      let f = armar(suAnio, m);
      let otra: Fecha | undefined;
      if (!n[3]) {
        // Sin año: el más cercano hacia atrás, o hacia adelante si todavía no pasa.
        const vecino = fechas.partes(
          fechas.sumarMeses(fechas.crear(anio, mes, 1), porHacer ? 1 : -1),
        );
        if (porHacer ? f < hoy : f > hoy) {
          f = n[2] ? armar(anio + (porHacer ? 1 : -1), m) : armar(vecino.anio, vecino.mes);
        }
        if (n[2] && !porHacer) {
          const viene = armar(fechas.partes(f).anio + 1, m);
          if (viene > hoy && fechas.diasEntre(hoy, viene) <= 60) otra = viene;
        }
      }
      return { fecha: f, texto: new RegExp(n[0].replace(/\//g, '\\/')), otra };
    }
  }
  return null;
}

// ------------------------------------------------------------------ qué pasó

const PRONOMBRES = '(?:me|te|se|le|les|lo|la|los|las|nos)';
/** "No gasté 500", "no me pagaron", "nunca cobré": eso no pasó y no se anota. */
const RE_NO_PASO = new RegExp(
  `\\b(?:no|nunca|tampoco|jamas|nadie) (?:he |han? |hemos )?(?:${PRONOMBRES} ){0,2}(?:he |han? |hemos )?(?:gast|pag|compr|cobr|recib|gan|vend|deposit|transfer|mand|envi|pas|sa(?:que|co)|retir|abon|prest|deb(?:o|en?)\\b|devolv|entr|lleg|ca[iy]|di(?:o|eron|mos)?\\b|puse|eche|cog|fue|fueron|hubo|tuv)`,
);
const RE_GASTO =
  /\b(?:gaste|gastamos|gasto|gastando|pague|pagamos|pago|pagando|compre|compramos|compro|comprando|inverti|invertimos|done|regale|di|dimos|puse|eche|consumi|consumimos|coste|costo|costaron|salio en|salieron en)\b/;
/** El dinero que me quitaron, aunque la frase nombre el sueldo. */
const RE_ME_QUITARON =
  /\b(?:me|nos) (?:descont(?:o|aron)|rebaj(?:o|aron)|quit(?:o|aron)|cobr(?:o|aron)|retuv(?:o|ieron)|debit(?:o|aron)|sac(?:o|aron)|rob(?:o|aron)|cost(?:o|aron)|sali(?:o|eron)|gaste|compre|comi|bebi)\b|\bdescuento (?:de|del) (?:la )?(?:sueldo|nomina|salario|quincena)\b/;
/** Alguien me dio dinero: "me pagó", "me regaló", "nos depositaron". */
const RE_ME_DIERON =
  /\b(?:me|nos) (?:pag(?:o|aron)|deposit(?:o|aron)|dio|dieron|entr(?:o|aron)|envi(?:o|aron)|mand(?:o|aron)|transfir(?:io|ieron)|transferi(?:o|eron)|regal(?:o|aron)|pas(?:o|aron)|gir(?:o|aron)|pus(?:o|ieron)|abon(?:o|aron)|don(?:o|aron)|ca(?:yo|yeron)|lleg(?:o|aron)|gane|acredit(?:o|aron)|ingres(?:o|aron)|adelant(?:o|aron))\b/;
const RE_COBRE =
  /\b(?:cobre|cobramos|recibi|recibimos|gane|ganamos|vendi|vendimos|ingresaron|entraron|entro|cayeron|cayo|llego|llegaron)\b/;
const RE_NOMBRE_INGRESO =
  /^(?:(?:el|la|un|una|mi|de|del|por|pago de|cobro de|ingreso(?: de| por)?)\s+)*(?:sueldo|salario|quincena|nomina|regalia|remesas?|ingresos?|ventas?|propinas? recibidas?|bonificacion|bono)\b/;
const RE_DEVUELTO =
  /\b(?:(?:me |nos )?devolvi(?:o|eron)|(?:me |nos )?reembols(?:o|aron)|(?:me |nos )?reintegr(?:o|aron)|reembolso|reintegro|devolucion|reverso)\b/;
const RE_DEVOLVI = /\bdevolvi(?:mos)?\b/;
const RE_ME_DEBE = /\bme (?:deben?|qued(?:o|aron) debiendo)\b/;
const RE_PRESTE =
  /\b(?:(?:le|les|te) )?(?:preste|prestamos|estoy prestando|presto)\b(?! ?(?:de|del)\b)/;
const RE_FIE = /\b(?:le|les) (?:fie|fiamos)\b/;
const RE_LE_DEBO =
  /\b(?:(?:le|les|te) debo|(?:le|les) quede debiendo|debo|le debemos)\b(?! (?:pagar|comprar|de pagar|mandar))/;
const RE_ME_PRESTO =
  /\bme prest(?:o|aron)\b|\b(?:cogi|tome|pedi) (?:\S+ ){0,3}?prestad[oa]s?\b|\bprestad[oa]s?\b/;
const RE_ME_FIO = /\bme fi(?:o|aron)\b|\bfiad[oa]s?\b/;
const RE_PAGO_DEUDA =
  /\b(?:pague|pagamos|pago|pagar|abone|abono|abonar)\b.*\b(?:tarjeta|prestamo|deuda)\b/;
const RE_CON_TARJETA =
  /\b(?:con|en|por) (?:la |mi |el |una )?(?:tarjeta|credito)(?: de (?:credito|debito))?\b/;
const RE_TRANSFERIR =
  /\b(?:pase|pasamos|transferi|transferimos|movi|mande|mandamos|envie|guarde|ahorre|aparte|saque|sacamos|retire|deposite|depositamos)\b/;
/** Un nombre suelto que no dice si el dinero entró o salió. */
const RE_SIN_SENTIDO = /^(?:(?:una?|la|el)\s+)?(?:transferencia|deposito|giro|cobro)\b/;
/** "Sueldo de la muchacha": lo que yo pago, o el mío. */
const RE_SUELDO_DE =
  /^(?:(?:el|la)\s+)?(?:sueldo|salario|nomina|quincena) (?:de (?:la|los|las|mi)|del|de el) (?!quincena|mes|empresa|trabajo|semana)\w/;
const RE_REGALO_DE = /^(?:(?:un|el|del|de un)\s+)?regalo de (?:mi|mis|la|el|los)\b/;

// ------------------------------------------------------------------ con qué cuenta y quién

const GENERICAS = new Set([
  'cuenta',
  'tarjeta',
  'banco',
  'de',
  'la',
  'el',
  'mi',
  'credito',
  'debito',
  'us',
  'rd',
  'en',
]);
const POR_TIPO: [CuentaConSaldo['tipo'], RegExp][] = [
  ['efectivo', /\befectivo\b|\bcash\b|\bcartera\b|\bbilletera\b/],
  ['tarjeta', /\btarjeta\b|\bcredito\b/],
  ['ahorro', /\bahorros?\b/],
  ['prestamo', /\bprestamo\b/],
  ['banco', /\bnomina\b|\bbanco\b|\bcuenta\b|\bdebito\b/],
];

/** La cuenta que nombra un pedazo de texto, si solo puede ser una. */
export function cuentaNombrada(
  s: string,
  cuentas: readonly CuentaConSaldo[],
): CuentaConSaldo | null {
  const vivas = cuentas.filter((c) => !c.archivada_en);
  const puntos = vivas.map((c) => {
    const nombre = normal(c.nombre);
    const propias = nombre.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !GENERICAS.has(w));
    const dichas = propias.filter((w) => new RegExp(`\\b${w}\\b`).test(s)).length;
    const tipo = POR_TIPO.some(([tp, re]) => tp === c.tipo && re.test(s)) ? 1 : 0;
    return dichas > 0 ? dichas * 2 + tipo : tipo;
  });
  const mejor = Math.max(0, ...puntos);
  if (mejor === 0) return null;
  const cuales = vivas.filter((_, i) => puntos[i] === mejor);
  if (cuales.length === 1) return cuales[0]!;
  return cuales.find((c) => c.principal) ?? null;
}

/** Las cuentas que ese pedazo puede nombrar cuando no se sabe cuál: "en el popular" y hay dos. */
function cuentasPosibles(s: string, cuentas: readonly CuentaConSaldo[]): CuentaConSaldo[] {
  return cuentas.filter(
    (c) =>
      !c.archivada_en &&
      normal(c.nombre)
        .split(/[^a-z0-9]+/)
        .some((w) => w.length > 2 && !GENERICAS.has(w) && new RegExp(`\\b${w}\\b`).test(s)),
  );
}

/** ¿Nombra una deuda por una palabra que ninguna otra cuenta lleva? "Pagué 5,000 de la visa". */
function deudaPorNombre(s: string, cuentas: readonly CuentaConSaldo[]): CuentaConSaldo | null {
  const palabras = (c: CuentaConSaldo) =>
    normal(c.nombre)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !GENERICAS.has(w));
  const deOtras = new Set(cuentas.filter((c) => !esDeudaTipo(c)).flatMap(palabras));
  const suyas = cuentas.filter(
    (c) =>
      esDeudaTipo(c) &&
      palabras(c).some((w) => !deOtras.has(w) && new RegExp(`\\b${w}\\b`).test(s)),
  );
  return suyas.length > 1 ? cuentaNombrada(s, suyas) : (suyas[0] ?? null);
}

const operable = (c: CuentaConSaldo) =>
  ['efectivo', 'banco', 'ahorro', 'tarjeta', 'inversion'].includes(c.tipo);
const esDeudaTipo = (c: CuentaConSaldo) => ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo);

const RE_NO_ES_PERSONA =
  /^(?:que|se|no|ya|hoy|ayer|anoche|y|e|pero|tambien|luego|despues|porque|cuando|como|si|una?|el|la|los|las|en|de|del|al?|por|para|con|gaste|pague|compre|anota|registra|agrega|pon|dinero|efectivo|cuarto|cuartos)$/;

/** El nombre de una persona dentro de un pedazo, como la persona lo escribió. */
function persona(texto: string, desdeElFinal: boolean): string | null {
  const palabras = texto
    .replace(/[,;.:]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let p = palabras;
  if (desdeElFinal) {
    // "ayer Juan me debe": lo de antes del nombre sobra.
    while (p.length && RE_NO_ES_PERSONA.test(plano(p[0]!))) p = p.slice(1);
  } else {
    while (p.length && /^(?:a|al|el|la|los|las)$/.test(plano(p[0]!))) p = p.slice(1);
    const corte = p.findIndex((w) =>
      /^(?:de|del|para|por|con|en|desde|que|hoy|ayer|y|e|porque|cuando|hasta)$/.test(plano(w)),
    );
    if (corte >= 0) p = p.slice(0, corte);
  }
  const t = p.slice(0, 4).join(' ').slice(0, 40).trim();
  if (!t || /\d/.test(t) || /\b(?:tarjeta|cuenta|banco|prestamo|deuda)\b/.test(plano(t)))
    return null;
  return mayuscula(t);
}

// Los nombres de pila más comunes en RD: solo sirven para preguntar, nunca para decidir.
const NOMBRES_DE_PILA = new Set(
  `ana alejandra alejandro alberto alexander alexandra altagracia andrea andres angel angela antonio ariel
  arturo bryan camila carla carlos carmen carolina cesar claudia cristian cristina daniel daniela david diana
  diego edgar eduardo edwin elena elias elizabeth emilio enrique erick ernesto esteban esther eva
  fausto felipe felix fernando francis francisca francisco franklin gabriel gabriela genesis gerardo german
  gloria gustavo hector henry hilda ines isabel ivan jairo javier jennifer jesus joaquin joel jonathan jorge
  jose josefina juan juana julia karen karina kelvin laura leonardo leonel lucia luis luisa manuel
  marcos margarita maria mariano mario marlenys marta martin mayra melissa melvin miguel milagros
  mirian moises monica nelson nicole noel oscar osvaldo pablo pamela paola patricia paula pedro rafael ramon
  ramona raul rebeca ricardo robert roberto rosa rosanna ruben samuel sandra santiago sara sergio silvia
  sofia starling teresa tomas valentina vanessa vicente victor victoria wander wilson yamilet yesenia yokasta`.split(
    /\s+/,
  ),
);
const RE_FAMILIA =
  /^(?:mis? papa|(?:mis? )?(?:mama|madre|padre|herman[oa]s?|prim[oa]s?|ti[oa]s?|abuel[oa]s?|hij[oa]s?|novi[oa]|espos[oa]|suegr[oa]|cunad[oa]|sobrin[oa]s?|amig[oa]s?|vecin[oa]s?|jef[ea]|padrino|madrina|compadre|comadre))\b/;

/** Lo escrito es solo una persona: alguien con cuenta aquí, familia o un nombre de pila. */
function esSoloPersona(d: string, cuentas: readonly CuentaConSaldo[]): boolean {
  const n = normal(d).trim();
  const palabras = n.split(/\s+/);
  if (!n || palabras.length > 3) return false;
  if (cuentaDe(d, ['por_cobrar', 'otra_deuda'], cuentas)) return true;
  if (RE_FAMILIA.test(n))
    return palabras.length === (/^mis? /.test(n) ? 2 : 1) || NOMBRES_DE_PILA.has(palabras.at(-1)!);
  return (
    palabras.every((w) => NOMBRES_DE_PILA.has(w)) ||
    (palabras.length === 2 &&
      NOMBRES_DE_PILA.has(palabras[0]!) &&
      /^\p{Lu}\S+ \p{Lu}\S+$/u.test(d.trim()))
  );
}

/** "Mi primo" en medio de una frase: "Préstamo a mi primo". */
const enMedio = (p: string) => p.replace(/^Mi(?=s? )/, 'mi');
const sinPosesivo = (t: string) => normal(t).replace(/^(?:mi|mis|el|la|los|las)\s+/, '');

/** La cuenta de esa persona: lo que me debe o lo que le debo. */
function cuentaDe(
  quien: string | null,
  tipos: readonly CuentaConSaldo['tipo'][],
  cuentas: readonly CuentaConSaldo[],
): CuentaConSaldo | null {
  if (!quien) return null;
  const n = sinPosesivo(quien);
  const suyas = cuentas.filter((c) => !c.archivada_en && tipos.includes(c.tipo));
  const igual = suyas.filter((c) => sinPosesivo(c.nombre) === n);
  if (igual.length > 0) return igual[0]!;
  const parecidas = suyas.filter((c) => sinPosesivo(c.nombre).split(' ')[0] === n.split(' ')[0]);
  return parecidas.length === 1 ? parecidas[0]! : null;
}

/** Si esa persona ya tiene su lista, el nombre es el de la lista: "mi primo" y "Primo" es una. */
function nombreDe(
  quien: string | null,
  tipos: readonly CuentaConSaldo['tipo'][],
  cuentas: readonly CuentaConSaldo[],
): string | null {
  const c = cuentaDe(quien, tipos, cuentas);
  return c && quien && sinPosesivo(c.nombre) === sinPosesivo(quien) ? c.nombre : quien;
}

// ------------------------------------------------------------------ cuántos y a cómo

const RE_CADA =
  /^\s*(?:cada (?:un[oa]|[a-z]+)\b|c\/u\b|cu\b|por (?:unidad|cabeza|persona)\b|la (?:unidad|libra|caja|docena|pieza|noche|hora)\b|el (?:galon|kilo|paquete|saco|litro|par|pie|metro|dia)\b)/;
const RE_VARIOS =
  /^(\d{1,3}|[a-z]+) ((?!(?:de|del|a|en|por|mil|millones|pesos|dolares|euros)\b)[a-z]+)((?: (?!(?:a|por|y)\b)[a-z]+){0,3}?) (a|de|por|en) (?:rd\$|us\$|\$)?$/;

/** "3 camisas a 800 cada una": cuántas son y si el precio es de cada una o puede ser del total. */
function repetido(
  s: string,
  m: MontoLeido,
): { veces: number; seguro: boolean; desde: number; largo: number } | null {
  const despues = s.slice(m.hasta);
  const cada = RE_CADA.exec(despues);
  const antes = s.slice(0, m.desde);
  // "Hoy vendí dos pares de tenis a": se busca desde cada cantidad dicha.
  const desde = [...antes.matchAll(/(?:^|\s)(\d{1,3}|[a-z]+)(?=\s)/g)]
    .filter((x) => (leerCantidad(x[1]!) ?? 0) >= 2)
    .map((x) => x.index + x[0].length - x[1]!.length)
    .findLast((i) => RE_VARIOS.test(antes.slice(i)));
  if (desde === undefined) return null;
  const g = RE_VARIOS.exec(antes.slice(desde))!;
  const veces = leerCantidad(g[1]!)!;
  if (cada) return { veces, seguro: true, desde, largo: cada[0].length };
  // "2 cafés por 300" es el total. "2 cervezas a 250" y "2 boletas de 500" pueden ser las dos cosas.
  const plural = /s$/.test(g[2]!) && !/^(?:dias|meses|anos|semanas|horas|personas)$/.test(g[2]!);
  return plural && (g[4] === 'a' || (g[4] === 'de' && !g[3]))
    ? { veces, seguro: false, desde, largo: 0 }
    : null;
}

// ------------------------------------------------------------------ la descripción

const RELLENO =
  /^(?:(?:hoy|ayer|yo|tambien|voy a|vamos a|tengo que|tuve que|tuvimos que|acabo de|acabamos de|me toco|hay que|debo|quiero|necesito|me toca|gaste|gastamos|gastar|pague|pagamos|pago|pagar|pagare|compre|compramos|comprar|comprare|me gaste|se me fueron?|se nos fueron?|anota|registra|agrega|puse|hice|hicimos|deje|dejamos|pedi|pedimos|cogi|tome|tomamos|(?:me )?fui|(?:nos )?fuimos|eche|di|son|fueron|fue|un|una|unos|unas|de|del|en|por|para|la|el|los|las|a|al|con|y|e|pero|sino|que|me|se|le|les|como|solo|pa|pal|entre|ahi|eso|en total|total|todo|yo)\s+)+/;
/** La hora no dice en qué fue. */
const RE_HORA =
  /\b(?:a las? )?\d{1,2}(?::\d{2})? ?(?:am|pm|a\.m\.?|p\.m\.?|de la (?:manana|tarde|noche|madrugada))(?!\w)|\b(?:esta|en la|por la) (?:manana|tarde|noche|madrugada)\b/;
const COLA =
  /(?:\s+(?:luego|despues|tambien|pero|sino|y mas|que son|que fueron|que fue|que costo|(?:me )?costo|(?:me )?salio|llego|vino|vale|de una vez|son|fueron|fue|es|eran|era|en total|total|todo|ahi|como|que|unos|unas|de|del|en|por|para|la|el|los|las|a|al|con|y|e|mi|desde|me|se|pa|pero))+$/;

/** Ese pedazo cuenta algo que no pasó. "Gasté 500 porque no saqué comida" sí pasó. */
function noPaso(pedazo: string): boolean {
  const g = RE_NO_PASO.exec(pedazo);
  if (!g) return false;
  const previo = pedazo.slice(0, g.index);
  return ![RE_GASTO, RE_ME_DIERON, RE_ME_QUITARON, RE_COBRE].some((re) => re.test(previo));
}

export function diceQueNo(texto: string): boolean {
  return noPaso(plano(texto));
}

export function leerFrase(
  texto: string,
  cuentas: readonly CuentaConSaldo[],
  hoy: Fecha,
): FraseLeida[] {
  // Mismo largo que el original para poder recortar con sus acentos y mayúsculas.
  const original = sinCharla(texto.normalize('NFC').replace(/\s+/g, ' ').trim());
  const s = plano(original);
  const o = [...original].join('');
  if (s.length !== o.length) return [];
  const todos = buscarMontos(s);
  // "30 camisas a 800 cada una": el 30 es la cantidad, no otro gasto.
  const cantidades = todos.map((m) => repetido(s, m)?.desde ?? -1);
  const sueltos = todos.filter((m) => !cantidades.includes(m.desde));
  // "500 menos 100 de descuento" es un solo gasto de 400.
  const montos: (MontoLeido & { rebaja?: boolean })[] = [];
  for (const m of sueltos) {
    const a = montos.at(-1);
    if (a && /^ menos $/.test(s.slice(a.hasta, m.desde)) && a.centavos > m.centavos)
      montos[montos.length - 1] = {
        ...a,
        hasta: m.hasta,
        centavos: a.centavos - m.centavos,
        rebaja: true,
      };
    else montos.push(m);
  }
  if (montos.length === 0) return [];
  const partes = partir(s, montos);
  const primera = s.slice(0, montos[0]!.desde);
  const global = buscarFecha(primera, hoy, RE_POR_HACER.test(primera));
  const vivas = cuentas.filter((c) => !c.archivada_en);

  const leidas = montos.flatMap((m, i): FraseLeida[] => {
    const { desde, hasta } = partes[i]!;
    const entero = s.slice(desde, hasta);
    if (noPaso(entero)) return [];
    // "…porque no saqué comida" explica, no cuenta otro movimiento.
    const negada = RE_NO_PASO.exec(entero);
    const pedazo = negada ? entero.slice(0, negada.index) : entero;
    const antes = s.slice(desde, m.desde);
    const despues = s.slice(m.hasta, hasta);
    const porHacer = RE_POR_HACER.test(pedazo);
    // "Me prestó 1,000 y le pago el viernes": el viernes es para pagar, no cuándo fue.
    const alPagar =
      / (?:y|que|pero) (?:yo )?(?:(?:me|le|se|lo|los|te) ){1,2}(?:pago|paga|pagan|devuelv[eo]n?)\b.*$/;
    const cuando = buscarFecha(`${antes} ${despues.replace(alPagar, '')}`, hoy, porHacer) ?? global;
    const varios = repetido(s, m);
    const centavos = varios?.seguro ? m.centavos * BigInt(varios.veces) : m.centavos;

    // La descripción sale de lo que queda sin el monto, la fecha ni la cuenta.
    // De "fui al súper y gasté 500 con Ana" vale lo que sigue a "gasté"; si no sigue nada, el súper.
    const cola = o
      .slice(m.hasta + (varios?.largo ?? 0), hasta)
      .replace(/(\S.*?)\s(?:porque|ya que|es que|resulta que)\s.*$/iu, '$1')
      .replace(/\s(?:y )?ya (?:lo|la|los|las) pagu[eé]\s*$/iu, '');
    const dicho = plano(cola);
    const nego = RE_NO_PASO.exec(dicho);
    const inicio = o.slice(desde, m.desde).replace(/\s(?:que )?(?:son|fueron|eran)\s*$/iu, ' ');
    const corte = cortarAccion(inicio);
    let previo = corte?.previo.trim() ?? '';
    const hastaNo = nego ? dicho.slice(0, nego.index) : '';
    let d = `${(corte ? corte.tras : inicio).replace(/^\s*en (?:el |la |los |las )?\S+ (?=(?:un|una|unos|unas)\s)/i, '')} ${
      nego ? cola.slice(0, (/^.*(?=\s(?:y|pero)\s)/.exec(hastaNo)?.[0] ?? hastaNo).length) : cola
    }`;
    const quitados: RegExp[] = [];
    const quitar = (re: RegExp) => {
      quitados.push(re);
      const g = re.exec(plano(d));
      if (g) d = `${d.slice(0, g.index)} ${d.slice(g.index + g[0].length)}`;
    };
    if (cuando) quitar(cuando.texto);
    quitar(RE_HORA);
    quitar(/\b(?:los |lo )?que (?:le|les|te) debia\b|\s(?:y|e) hice (?:una |la )?compras?\b/);
    if (m.rebaja) quitar(/\b(?:de |del )?(?:descuento|rebaja)\b/);
    // "800 entre 4", "1,500 de la cena, la mitad es de Luis", "20 % de 3,000".
    const entre =
      /^ (?:entre|para|dividido(?: entre)?) (\d{1,2}|[a-z]+)(?: (?:personas|amigos|gente|de nosotros))?(?= |$)/.exec(
        despues,
      );
    const mitad =
      /\b(?:a la mitad|(?:pero )?la mitad (?:es|era|fue)? ?(?:de |mia).*|a medias)\b/.exec(despues);
    const pct = /(\d{1,2}(?:\.\d+)?) ?(?:%|por ciento) (?:de|del) (?:los )?$/.exec(antes);
    const entreCuantos = entre
      ? /^ para/.test(entre[0]) && !/personas/.test(entre[0])
        ? null
        : leerCantidad(entre[1]!)
      : mitad
        ? 2
        : null;
    let parte: { texto: string; mia: bigint; etiqueta: string } | null = null;
    if (entreCuantos && entreCuantos > 1 && entreCuantos <= 60) {
      parte = {
        texto: '¿Cuánto salió de tu dinero?',
        mia: centavos / BigInt(entreCuantos),
        etiqueta: 'Mi parte',
      };
      quitar(new RegExp((entre ?? mitad!)[0].trim().replace(/[^a-z0-9 ]/g, '.')));
    } else if (pct) {
      const cien = BigInt(Math.round(Number(pct[1]) * 100));
      parte = {
        texto: '¿Cuánto fue?',
        mia: (centavos * cien) / 10_000n,
        etiqueta: `El ${pct[1]} %`,
      };
      quitar(/\d{1,2}(?:\.\d+)? ?(?:%|por ciento) (?:de|del)(?: los)?\b/);
    }
    const limpiar = () => {
      d = d
        .replace(/[,;.\s]+/g, ' ')
        // Al quitar el monto pueden quedar dos preposiciones seguidas: "regalo de para mi mamá".
        .replace(/(^|\s)(?:de|en|por|a|con)\s+(?=(?:al?|para|por|en|con|del?)\s)/gi, '$1')
        .trim();
      const ini = RELLENO.exec(`${plano(d)} `);
      if (ini) d = d.slice(ini[0].length).trim();
      const fin = COLA.exec(` ${plano(d)}`);
      if (fin) d = d.slice(0, Math.max(0, fin.index - 1)).trim();
      // "Necesitaba gomas y pagué 9,500 por las cuatro": cuatro no dice qué fue.
      if (previo && leerCantidad(plano(d))) d = '';
      if (!d && previo) {
        const c = cortarAccion(previo);
        d = ` ${c && c.tras.trim().length > 2 ? c.tras : lugarDe(c ? c.previo : previo)} `;
        previo = '';
        for (const re of [...quitados]) quitar(re);
        limpiar();
      }
      d = nombrar(d);
    };

    const base: Lectura = {
      tipo: 'gasto',
      monto: deCentavos(centavos),
      moneda: m.moneda,
      descripcion: '',
      fecha: cuando?.fecha ?? hoy,
      cuentaId: null,
      otraCuentaId: null,
      persona: null,
      sinCuenta: false,
    };
    let pregunta: FraseLeida['pregunta'] = null;
    const pasado = [RE_GASTO, RE_ME_DIERON, RE_ME_QUITARON, RE_COBRE].some((re) => re.test(pedazo));
    const listo = (c: Partial<Lectura>): FraseLeida[] => {
      const x: Lectura = { ...base, ...c };
      if (x.persona)
        x.persona = nombreDe(
          x.persona,
          x.tipo === 'me_deben' ? ['por_cobrar'] : ['otra_deuda', 'prestamo'],
          vivas,
        );
      x.descripcion = mayuscula(x.descripcion).slice(0, 80);
      if (!pregunta && parte && parte.mia > 0n) {
        const cifra = (c: bigint) => formatear(deCentavos(c), { decimales: c % 100n !== 0n });
        pregunta = {
          texto: parte.texto,
          respuestas: [
            {
              etiqueta: `${parte.etiqueta}: ${cifra(parte.mia)}`,
              cambio: { monto: deCentavos(parte.mia) },
            },
            { etiqueta: `Todo: ${cifra(centavos)}`, cambio: {} },
          ],
        };
      }
      if (!pregunta && varios && !varios.seguro && x.tipo === 'gasto') {
        const junto = deCentavos(centavos * BigInt(varios.veces));
        pregunta = {
          texto: '¿Ese precio es de cada uno o de todo?',
          respuestas: [
            { etiqueta: 'De cada uno', cambio: { monto: junto } },
            { etiqueta: 'De todo', cambio: {} },
          ],
        };
      }
      if (!pregunta && cuando?.otra && !pasado)
        pregunta = {
          texto: '¿De qué año es?',
          respuestas: [cuando.otra, cuando.fecha].map((fecha) => ({
            etiqueta: fecha.slice(0, 4),
            cambio: { fecha },
          })),
        };
      // Lo que está por hacer sin decir cuándo no se da por pagado.
      if (!pregunta && porHacer && (!cuando || cuando.fecha <= hoy))
        pregunta = {
          texto: x.tipo === 'ingreso' ? '¿Ya te entró?' : '¿Ya lo pagaste?',
          respuestas: [
            { etiqueta: 'Sí', cambio: {} },
            { etiqueta: 'Todavía no', cambio: null },
          ],
        };
      return [{ ...x, pregunta }];
    };

    const con =
      /\b(?:con|en|a|del|de|por|desde)\s+(?:la |el |mi )?((?:tarjeta|cuenta|efectivo|cash|banco|nomina|ahorros?|credito|debito)\b.*)$/.exec(
        pedazo,
      );
    const operables = vivas.filter(operable);
    const quitarCuenta = (c: CuentaConSaldo | null) => {
      if (!c) return;
      quitar(
        /\s(?:con|en|por|de|del|desde)\s+(?:la |el |mi )?(?:tarjeta|cuenta|efectivo|cash|banco|nomina|ahorros?|credito|debito)\b.*$/,
      );
      const nombre = normal(c.nombre)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 1 && !GENERICAS.has(w));
      for (const w of nombre)
        quitar(new RegExp(`\\s(?:con|en|desde)\\s+(?:la |el |mi )?${w}\\b.*$`));
    };
    const cuentaDicha = (entrada = false): CuentaConSaldo | null => {
      // "…con la Popular": el nombre propio de la cuenta, sin decir tarjeta.
      const g = /\b(?:con|desde)\s+(?:la |el |mi )?(.+)$/.exec(pedazo);
      const e = /\b(?:en|a|al)\s+(?:la |el |mi )?(.+)$/.exec(despues);
      return (
        (con ? cuentaNombrada(con[1]!, operables) : null) ??
        (g ? cuentaNombrada(g[1]!, operables) : null) ??
        // "Me depositaron en el Popular": a una tarjeta no se le deposita el sueldo.
        (entrada && e
          ? cuentaNombrada(
              e[1]!,
              operables.filter((c) => c.tipo !== 'tarjeta'),
            )
          : null)
      );
    };

    // ---------------------------------------------------------- entre personas

    const verbo = (re: RegExp) => {
      const g = re.exec(pedazo);
      if (!g) return null;
      const ii = desde + g.index;
      return { antes: o.slice(desde, ii), despues: o.slice(ii + g[0].length, hasta) };
    };
    // Quién: antes del verbo ("Juan me debe"), con "a" ("le presté a Juan") o al final.
    const quien = (re: RegExp, sujeto: boolean): string | null => {
      const v = verbo(re);
      if (!v) return null;
      const cola = `${v.despues}`.replace(o.slice(m.desde, m.hasta), ' ');
      const a = /\b(?:a|al)\s+(.+)$/i.exec(cola);
      const de = /\bde\s+(.+)$/i.exec(cola);
      const suelta = /^\s*(?:a|al|la|el|los|las|una?|de|del|en|por|con|para)\s/i.test(`${cola} `);
      return sujeto
        ? (persona(v.antes.replace(o.slice(m.desde, m.hasta), ' '), true) ??
            (suelta ? null : persona(cola, false)))
        : ((a ? persona(a[1]!, false) : null) ??
            (/prestad/.test(pedazo) && de ? persona(de[1]!, false) : null));
    };
    const paraQue = (p: string | null) => {
      const g = /\b(?:para|por|de|del)\s+(.+)$/.exec(despues);
      if (!g) return '';
      const t = o.slice(m.hasta + g.index + g[0].length - g[1]!.length, hasta).trim();
      if (p && sinPosesivo(t).startsWith(sinPosesivo(p))) return '';
      const c = cuentaDicha();
      return c && cuentaNombrada(plano(t), [c]) ? '' : t.replace(/^(?:la|el|los|las)\s+/i, '');
    };
    const conTarjetaODeuda = /\b(?:tarjeta|prestamo|banco)\b/.test(pedazo);

    if (RE_ME_DEBE.test(pedazo) || RE_FIE.test(pedazo)) {
      const p = RE_ME_DEBE.test(pedazo) ? quien(RE_ME_DEBE, true) : quien(RE_FIE, false);
      return listo({ tipo: 'me_deben', persona: p, sinCuenta: true, descripcion: paraQue(p) });
    }
    if (RE_PRESTE.test(pedazo) && !RE_ME_PRESTO.test(pedazo)) {
      const p = quien(RE_PRESTE, false);
      return listo({
        tipo: 'me_deben',
        persona: p,
        cuentaId: cuentaDicha()?.id ?? null,
        descripcion: paraQue(p) || (p ? `Préstamo a ${enMedio(p)}` : 'Préstamo'),
      });
    }
    if (RE_ME_FIO.test(pedazo) || RE_ME_PRESTO.test(pedazo)) {
      const re = RE_ME_FIO.test(pedazo) ? RE_ME_FIO : RE_ME_PRESTO;
      const donde = re === RE_ME_FIO && /\ben (?:el |la |lo )?(.+)$/.exec(despues);
      const p =
        quien(re, true) ??
        quien(re, false) ??
        (donde ? persona(o.slice(hasta - donde[1]!.length, hasta), false) : null);
      return listo({
        tipo: 'le_debo',
        persona: p,
        sinCuenta: re === RE_ME_FIO,
        cuentaId: re === RE_ME_FIO ? null : (cuentaDicha()?.id ?? null),
        descripcion: paraQue(p) || (p ? `Préstamo de ${enMedio(p)}` : 'Préstamo'),
      });
    }
    if (RE_LE_DEBO.test(pedazo)) {
      if (conTarjetaODeuda) {
        const otra = cuentaNombrada(pedazo, vivas.filter(esDeudaTipo));
        pregunta = {
          texto: '¿Lo pagaste o solo lo debes?',
          respuestas: [
            { etiqueta: 'Lo pagué', cambio: {} },
            { etiqueta: 'Solo lo debo', cambio: null },
          ],
        };
        return listo({
          tipo: 'pago_deuda',
          otraCuentaId: otra?.id ?? null,
          descripcion: otra ? `Pago de ${otra.nombre}` : 'Pago de deuda',
        });
      }
      const p = quien(RE_LE_DEBO, false);
      return listo({ tipo: 'le_debo', persona: p, sinCuenta: true, descripcion: paraQue(p) });
    }

    // ---------------------------------------------------------- pagos de deuda y pases

    const sinTarjeta = pedazo.replace(RE_CON_TARJETA, ' ');
    // "Mi cuenta de ahorro" es una sola cosa: el "de" no dice de dónde salió.
    const pase = despues.replace(
      /\b(?:cuenta|tarjeta) de (?=(?:ahorros?|nomina|credito|debito|prestamo)\b)/g,
      '',
    );
    const de = /\b(?:de|del|desde|con)\s+(?:la |el |mi )?(.+?)(?=\s+(?:a|al|para|hacia)\s|$)/.exec(
      pase,
    );
    const a =
      /\b(?:a|al|para|hacia|en)\s+(?:la |el |mi )?(.+?)(?=\s+(?:de|del|desde|con)\s|$)/.exec(pase);
    // "Pagué 5,000 de la visa": sin decir tarjeta. Con "con" o "en" es con qué o dónde pagó.
    const nombrada =
      /\b(?:pague|pagamos|pago|abone|abonamos|abono)\b/.test(pedazo) &&
      deudaPorNombre(pedazo.replace(/\b(?:con|en|desde)\b.*$/, ' '), vivas);
    if ((nombrada || RE_PAGO_DEUDA.test(sinTarjeta)) && !RE_ME_DIERON.test(pedazo)) {
      const deudas = vivas.filter(esDeudaTipo);
      const otra = nombrada || cuentaNombrada(sinTarjeta, deudas);
      const desdeCual =
        /\b(?:con|desde)\s+(?:la |el |mi )?(?!tarjeta|prestamo|deuda)(.+)$/.exec(pedazo) ??
        /\b(?:de|del)\s+(?:la |el |mi )?(?!tarjeta|prestamo|deuda)(.+)$/.exec(despues);
      const cuenta = desdeCual
        ? cuentaNombrada(
            desdeCual[1]!,
            operables.filter((c) => c.tipo !== 'tarjeta'),
          )
        : null;
      if (otra)
        return listo({
          tipo: 'pago_deuda',
          cuentaId: cuenta?.id ?? null,
          otraCuentaId: otra.id,
          descripcion: `Pago de ${otra.nombre}`,
        });
    }

    // Lo que le devuelvo a quien me prestó, o lo que le mando a quien ya me debe.
    const aQuien = /\b(?:le|les)\b/.test(pedazo) || RE_TRANSFERIR.test(pedazo) ? a : null;
    const destinatario = aQuien
      ? persona(o.slice(m.hasta + aQuien.index, hasta).replace(/^\S+\s+/, ''), false)
      : null;
    if (destinatario && !RE_ME_DIERON.test(pedazo)) {
      const debo = cuentaDe(destinatario, ['otra_deuda', 'prestamo'], vivas);
      if (debo && debo.saldo.startsWith('-'))
        return listo({
          tipo: 'pago_deuda',
          cuentaId: cuentaDicha()?.id ?? null,
          otraCuentaId: debo.id,
          descripcion: `Pago a ${debo.nombre}`,
        });
      const meDebe = cuentaDe(destinatario, ['por_cobrar'], vivas);
      if (meDebe) {
        pregunta = {
          texto: `¿Se lo prestaste a ${meDebe.nombre}?`,
          respuestas: [
            {
              etiqueta: 'Sí, me lo debe',
              cambio: {
                tipo: 'me_deben',
                persona: meDebe.nombre,
                descripcion: `Préstamo a ${meDebe.nombre}`,
              },
            },
            { etiqueta: 'No, es un gasto', cambio: {} },
          ],
        };
        return listo({
          cuentaId: cuentaDicha()?.id ?? null,
          descripcion: paraQue(destinatario) || destinatario,
        });
      }
    }

    if (RE_TRANSFERIR.test(pedazo) && !RE_ME_DIERON.test(pedazo)) {
      const propias = vivas.filter((c) => c.tipo !== 'por_cobrar' && c.tipo !== 'san');
      const origen = de && cuentaNombrada(de[1]!, propias);
      const destino = a && cuentaNombrada(a[1]!, propias);
      const cajero = /\b(?:saque|sacamos|retire)\b/.test(pedazo);
      const efectivo = vivas.find((c) => c.tipo === 'efectivo');
      const otra =
        destino ??
        (cajero
          ? (efectivo ?? null)
          : /\b(?:ahorre|guarde|aparte)\b/.test(pedazo)
            ? cuentaNombrada('ahorro', propias)
            : null);
      const cuenta = origen ?? (/\bdeposit/.test(pedazo) && !origen ? (efectivo ?? null) : null);
      if (otra && otra.id !== cuenta?.id)
        return listo({
          tipo: esDeudaTipo(otra) ? 'pago_deuda' : 'transferencia',
          cuentaId: cuenta?.id ?? null,
          otraCuentaId: otra.id,
          descripcion: esDeudaTipo(otra) ? `Pago de ${otra.nombre}` : `A ${otra.nombre}`,
        });
      // "Deposité 10,000 en el popular" y hay dos del Popular: es un pase, falta saber a cuál.
      const cuales = a
        ? cuentasPosibles(
            a[1]!,
            propias.filter((c) => c.id !== cuenta?.id),
          )
        : [];
      if (cuales.length > 1 && cuales.length <= 5) {
        const aCual = (c: CuentaConSaldo) => ({
          tipo: esDeudaTipo(c) ? ('pago_deuda' as const) : ('transferencia' as const),
          otraCuentaId: c.id,
          descripcion: esDeudaTipo(c) ? `Pago de ${c.nombre}` : `A ${c.nombre}`,
        });
        pregunta = {
          texto: '¿A cuál cuenta?',
          respuestas: cuales.map((c) => ({ etiqueta: c.nombre, cambio: aCual(c) })),
        };
        return listo({ ...aCual(cuales[0]!), cuentaId: cuenta?.id ?? null });
      }
      // "Le mandé 500 a María" es un gasto; "saqué 1000" sin efectivo, también.
      quitarCuenta(cuenta);
      limpiar();
      quitar(
        /^(?:pase|pasamos|transferi|transferimos|movi|mande|mandamos|envie|saque|sacamos|retire|deposite)\b/,
      );
      limpiar();
      return listo({
        cuentaId: cuenta?.id ?? null,
        descripcion: d || destinatario || '',
      });
    }

    // ---------------------------------------------------------- entró o salió

    const cuenta = cuentaDicha(RE_ME_DIERON.test(pedazo) || RE_COBRE.test(pedazo));
    quitarCuenta(cuenta);
    if (cuenta && !con)
      for (const w of normal(cuenta.nombre).split(/[^a-z0-9]+/))
        if (w.length > 2 && !GENERICAS.has(w))
          quitar(new RegExp(`\\s(?:en|a|al)\\s+(?:la |el |mi )?${w}\\b.*$`));
    const meDieron = RE_ME_DIERON.test(pedazo);
    const devuelto =
      RE_DEVUELTO.test(pedazo) || (RE_DEVOLVI.test(pedazo) && !/\b(?:le|les)\b/.test(pedazo));

    if (meDieron || (devuelto && /\bme\b/.test(pedazo))) {
      const p = quien(meDieron ? RE_ME_DIERON : RE_DEVUELTO, true);
      const suya = cuentaDe(p, ['por_cobrar'], vivas);
      const plural = /\bme (?:\w+aron|\w+ieron)\b/.test(pedazo);
      // Lo que me paga quien me debe vuelve a mi cuenta: no es un ingreso.
      if (suya && !plural && !suya.saldo.startsWith('-') && !/^0(?:\.0+)?$/.test(suya.saldo))
        return listo({
          tipo: 'transferencia',
          cuentaId: suya.id,
          otraCuentaId: cuenta?.id ?? null,
          descripcion: `Pago de ${suya.nombre}`,
        });
    }
    if (devuelto && !RE_ME_QUITARON.test(pedazo)) {
      quitar(
        /\b(?:(?:me |nos )?(?:devolvi(?:o|eron|mos)?|reembols(?:o|aron)|reintegr(?:o|aron))|reembolso|reintegro|devolucion|reverso)\b/,
      );
      quitar(/\bme (?:dieron|dio)\b/);
      quitar(/\by\b\s*$/);
      const conDe = /^\s*(de|del)\b/.exec(plano(d).trimStart());
      limpiar();
      const resto = conDe && /^\s*de la /.test(plano(o.slice(m.hasta, hasta))) ? `la ${d}` : d;
      return listo({
        tipo: 'devolucion',
        cuentaId: cuenta?.id ?? null,
        descripcion: resto ? `Devolución de ${resto}` : 'Devolución',
      });
    }
    if (RE_ME_QUITARON.test(pedazo)) {
      // "El banco me cobró 175 de comisión": lo que fue es la comisión.
      if (/\bbanco me cobr/.test(pedazo) && /^ (?:de|por) (?:la )?\w/.test(despues))
        quitar(/\bel banco\b|\bbanco\b/);
      const robo = /\bme robaron\b/.test(pedazo);
      const descuento = /\bme (?:descont|rebaj|retuv)|\bdescuento\b/.test(pedazo);
      quitar(
        /\b(?:me|nos) (?:descont(?:o|aron)|rebaj(?:o|aron)|quit(?:o|aron)|cobr(?:o|aron)|retuv(?:o|ieron)|debit(?:o|aron)|sac(?:o|aron)|rob(?:o|aron)|cost(?:o|aron)|sali(?:o|eron)|gaste|compre|comi|bebi)\b/,
      );
      limpiar();
      if (
        descuento &&
        /\ben (?:la|el|una?)\b/.test(despues) &&
        !/sueldo|nomina|quincena|salario/.test(pedazo)
      )
        pregunta = {
          texto: '¿Te lo quitaron o te lo ahorraste?',
          respuestas: [
            { etiqueta: 'Me lo quitaron', cambio: {} },
            { etiqueta: 'Me lo ahorré', cambio: null },
          ],
        };
      return listo({
        cuentaId: cuenta?.id ?? null,
        descripcion: descuento
          ? /^descuento/i.test(d)
            ? d
            : `Descuento${d ? ` de ${d}` : ''}`.replace('de sueldo', 'del sueldo')
          : robo && !d
            ? 'Robo'
            : d,
      });
    }

    const gasto = !meDieron && RE_GASTO.test(pedazo) && !/\bme pag/.test(pedazo);
    const cabeza = plano(d.replace(/[,;.\s]+/g, ' ').trim());
    const entra = meDieron || (!gasto && (RE_COBRE.test(pedazo) || RE_NOMBRE_INGRESO.test(cabeza)));

    if (!meDieron && !gasto && !RE_COBRE.test(pedazo)) {
      const sinSentido =
        RE_SUELDO_DE.test(cabeza) ||
        (RE_SIN_SENTIDO.test(cabeza) && !/\b(?:a|al|para)\b/.test(cabeza));
      if (sinSentido || RE_REGALO_DE.test(cabeza)) {
        limpiar();
        pregunta = {
          texto: '¿Ese dinero te entró o te salió?',
          respuestas: [
            { etiqueta: 'Me entró', cambio: { tipo: 'ingreso' } },
            { etiqueta: 'Me salió', cambio: { tipo: 'gasto' } },
          ],
        };
        return listo({ cuentaId: cuenta?.id ?? null, descripcion: d });
      }
    }

    // "Juan pagó 500 de la cena": lo pagó otra persona.
    if (gasto && /(?:^|[^\p{L}])(?:pagó|compró|gastó)(?![\p{L}])/iu.test(o.slice(desde, hasta)))
      pregunta = {
        texto: '¿Salió de tu dinero?',
        respuestas: [
          { etiqueta: 'Sí', cambio: {} },
          { etiqueta: 'No, lo pagó otra persona', cambio: null },
        ],
      };
    limpiar();
    // "Juan 500": se sabe quién, pero no si le pagué, me pagó o fue un préstamo.
    if (!entra && !gasto && !pregunta && esSoloPersona(d, vivas)) {
      const p =
        nombreDe(mayuscula(d), ['por_cobrar', 'otra_deuda', 'prestamo'], vivas) ?? mayuscula(d);
      const suya = cuentaDe(p, ['por_cobrar'], vivas);
      const debe = !!suya && !suya.saldo.startsWith('-') && !/^0(?:\.0+)?$/.test(suya.saldo);
      const el = enMedio(p);
      pregunta = {
        texto: `¿Qué pasó con ${el}?`,
        respuestas: [
          { etiqueta: 'Le pagué', cambio: { descripcion: `Pago a ${el}` } },
          {
            etiqueta: 'Me pagó',
            cambio: debe
              ? {
                  tipo: 'transferencia',
                  cuentaId: suya.id,
                  otraCuentaId: cuenta?.id ?? null,
                  descripcion: `Pago de ${suya.nombre}`,
                }
              : { tipo: 'ingreso', descripcion: `Pago de ${el}` },
          },
          {
            etiqueta: 'Le presté',
            cambio: { tipo: 'me_deben', persona: p, descripcion: `Préstamo a ${el}` },
          },
          {
            etiqueta: 'Me prestó',
            cambio: { tipo: 'le_debo', persona: p, descripcion: `Préstamo de ${el}` },
          },
        ],
      };
    }
    if (entra) {
      const p = meDieron ? quien(RE_ME_DIERON, true) : null;
      const regalo = /\b(?:me|nos) regal/.test(pedazo);
      const resto = d
        .replace(
          /^(?:.*?\b)?(?:me |nos )?(?:pag(?:[oó]|aron)|deposit(?:[oó]|aron)|dio|dieron|entr(?:[oó]|aron)|envi(?:[oó]|aron)|mand(?:[oó]|aron)|transfiri(?:[oó]|eron)|regal(?:[oó]|aron)|pas(?:[oó]|aron)|gir(?:[oó]|aron)|pus(?:o|ieron)|abon(?:[oó]|aron)|don(?:[oó]|aron)|cay(?:[oó]|eron)|lleg(?:[oó]|aron)|acredit(?:[oó]|aron)|adelant(?:[oó]|aron)|ingres(?:[oó]|aron)|cobr(?:[eé]|amos)|recib(?:[ií]|imos)|gan(?:[eé]|amos)|vend(?:[ií]|imos))(?![\p{L}])\s*(?:de |por |del |la |el |un |una )*/iu,
          '',
        )
        .trim();
      // "200 de propina que me dieron": lo que fue va antes del verbo.
      const previo = resto
        ? null
        : /^(?:de |por )?(?:la |el |una? )?([a-z]+) que (?:me|nos) /.exec(cabeza);
      const suSujeto = p && !/\bme \w+(?:aron|ieron)\b/.test(pedazo) ? p : null;
      d = previo ? previo[1]! : resto;
      limpiar();
      if (suSujeto && (!d || normal(d) === normal(suSujeto)))
        d = `${regalo ? 'Regalo de' : /\b(?:me|nos) pag/.test(pedazo) ? 'Pago de' : 'De'} ${enMedio(suSujeto)}`;
    }
    // "Me depositaron en el banco 32,000 del sueldo": el banco se fue con lo que le seguía.
    if (!d && entra) {
      d = paraQue(null);
      limpiar();
    }
    return listo({
      tipo: entra ? 'ingreso' : 'gasto',
      cuentaId: cuenta?.id ?? null,
      descripcion: d,
    });
  });
  // "100 de pasaje y luego otros 100": los otros también son de pasaje.
  leidas.forEach((x, i) => {
    const a = leidas[i - 1];
    if (
      a &&
      a.tipo === x.tipo &&
      /^(?:otr[oa]s?|lo mismo|igual)?$/i.test(x.descripcion) &&
      /\b(?:otr[oa]s?|lo mismo|igual)\b/.test(s)
    )
      leidas[i] = { ...x, descripcion: a.descripcion };
  });
  return leidas;
}
