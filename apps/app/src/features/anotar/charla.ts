// Quien dicta habla como en una nota de voz: saluda, se corrige, explica y se despide. Aquí se
// quita lo que no dice nada del dinero, sin tocar lo que sí. Lógica pura.
import { buscarMontos } from './numeros';

export const plano = (t: string) =>
  [...t].map((c) => c.normalize('NFD')[0]!.toLowerCase()).join('');

const SIGNOS = '[\\s,.;:!¡¿?…]*';
const FIN = '(?![\\p{L}\\d])';
const PEDIR =
  '(?:(?:me )?(?:anot|registr|apunt|agreg|guard)(?:a|ame|alo|amelo|as|es|en|ar|arme|arlo)|ponme|pon|poner|(?:me )?pongas)';

/** Saludos, muletillas y "anótame ahí que…": con lo que se empieza a hablar. */
const RE_SALUDO = new RegExp(
  `^${SIGNOS}(?:${[
    'hola',
    'buen(?:os|as) (?:dias|tardes|noches)',
    'buenas',
    'saludos',
    'hey|ey|epa|klk|oye|oiga|oyeme|escucha(?:me)?|atiende',
    'que (?:lo que|tal|hay|hubo)',
    'como (?:tu )?(?:estas|esta|ta|andas|te va|amaneciste)(?: tu)?',
    'mira|mire|miren|ve|vea|fijate',
    'ay|ah|eh|ehh|em|este(?! (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|mes|ano|fin))|a ver|vamos a ver|deja ver|dejame ver',
    '(?:dame|espera(?:te|me)?|deja) (?:un |una )?(?:momento|momentito|segundo|chin|chance)|espera(?:te)?',
    'bueno|pues|entonces|ok|okey|okay|oki|dale|listo|nada',
    '(?:mi|mis) (?:amor|vida|reina|rey|cielo|corazon|gente|hermanito|hermanita)|amor|cari(?:n|ñ)o|bebe|corazon',
    'manit[oa]|loc[oa]|bro|brother|pana|compai|tiguere|papi|mami',
    'koontar|contar|cuntar|kuntar',
    '(?:te|le|les) (?:cuento|digo|aviso|informo)(?: que)?|dejame (?:contarte|decirte)(?: que)?',
    'para (?:contarte|decirte|informarte|que sepas)(?: que)?',
    '(?:resulta|sabes|acuerdate|recuerda|dile|que) que|para que',
    '(?:(?:quiero|necesito|quisiera|queria|puedes|podrias|favor(?: de)?|por favor|voy a|vamos a|ayudame a|hazme el favor de)(?: que)? )?' +
      `${PEDIR}(?: (?:ahi|aqui|eso|esto|este|esta|por favor|porfa))*(?: que)?(?: (?:un|una|el|este) (?:nuevo )?(?:gasto|pago|movimiento|compra)(?= (?:de|por|que|en) ))?(?: (?:de|por)(?= (?:rd\\$|\\$|\\d)))?`,
  ].join('|')})${FIN}`,
  'u',
);
/** Cómo se termina: "…y ya eso fue todo, gracias". */
const RE_DESPEDIDA = new RegExp(
  `(?:^|[\\s,.;])(?:${[
    '(?:muchas |mil )?gracias(?: mi amor| amor)?',
    'por favor|porfa(?:vor)?',
    '(?:y )?(?:ya )?(?:eso|esto|ese) (?:es|fue|era|seria) (?:to|todo|lo que gaste|lo que hay)(?: (?:por )?(?:hoy|ahora))?',
    '(?:y )?(?:nada mas|mas nada|ya|ya esta|ya ta|listo|eso|okey|okay|ok|dale|nada|punto)',
    '(?:y )?(?:tu sabes|ya tu sabes|me entiendes|entiendes|verdad|oiste|oite|viste|tu ve)',
    'chao|bye|adios|hablamos(?: luego| ahorita)?|te quiero|un beso|cuidate|bendiciones|hasta luego',
    'mi amor|amor|manit[oa]|papi|mami|koontar',
  ].join('|')})${SIGNOS}$`,
  'u',
);

/** ¿Queda algo además del monto? "Amor 500" no se queda en blanco. */
const diceAlgo = (t: string) =>
  /\p{L}{2,}/u.test(
    buscarMontos(t)
      .reduceRight((x, m) => `${x.slice(0, m.desde)} ${x.slice(m.hasta)}`, t)
      .replace(/\b(?:de|en|por|para|con|a|al|el|la|un|una|y|hoy|ayer)\b/g, ' '),
  );

function pelar(texto: string): string {
  let t = texto;
  for (let i = 0; i < 12; i++) {
    const g = RE_SALUDO.exec(plano(t));
    const resto = g && g[0].trim() ? t.slice(g[0].length).replace(/^[\s,.;:!?]+/, '') : t;
    if (resto === t || !diceAlgo(plano(resto))) break;
    t = resto;
  }
  for (let i = 0; i < 6; i++) {
    const g = RE_DESPEDIDA.exec(plano(t));
    const resto = g ? t.slice(0, g.index).trimEnd() : t;
    if (resto === t || !diceAlgo(plano(resto))) break;
    t = resto;
  }
  return t;
}

const ARREPENTIRSE =
  '(?:ay |ah |eh )?(?:no )?(?:perdon(?:ame)?|disculpa|digo|mentira|miento|quise decir|quiero decir|mejor dicho|corrijo|correccion|me equivoque|espera(?:te)?|no no|o sea)';
const SON = '(?:(?: que)? (?:son|fueron|fue|eran|era|es|como))*(?: (?:de|en|a))?';
/** "500 perdón 600", "de comida, no, perdón, fueron 600", "500, no, 600". */
const RE_CORRIGE = new RegExp(
  `^(.*?)(?:^|[\\s,.;])(?:${ARREPENTIRSE}(?:[\\s,.;]+(?:no|si|ay))*[\\s,.;]*${SON}|(?:ay |ah )?no[\\s,.;]+(?:son|fueron|fue|eran|era)(?: como)?)[\\s,.;]*$`,
);
/** "900 de la basura, no, perdón, del agua": lo corregido es en qué fue. */
const RE_CORRIGE_QUE = new RegExp(
  `^(\\s*(?:de|del|en|para|por)\\s.*?)[\\s,.;]+${ARREPENTIRSE}(?:[\\s,.;]+(?:no|si|ay))*[\\s,.;]+(?:(?:que )?(?:era|es|fue) )?(?=(?:de|del|en|para|por)\\s)`,
);
const RE_NO_SOLO = /^[\s,.;]*no[\s,.;]*$/;

/** El monto que la persona corrigió sobre la marcha se cambia por el bueno. */
function corregir(texto: string): string {
  let t = texto;
  for (let i = 0; i < 6; i++) {
    const p = plano(t);
    const m = buscarMontos(p);
    const k = m.findIndex((a, j) => {
      const b = m[j + 1];
      if (!b) return false;
      const medio = p.slice(a.hasta, b.desde);
      return RE_NO_SOLO.test(medio) || RE_CORRIGE.test(medio);
    });
    if (k < 0) break;
    const a = m[k]!;
    const b = m[k + 1]!;
    const medio = p.slice(a.hasta, b.desde);
    const que = (RE_CORRIGE.exec(medio)?.[1] ?? '').replace(
      /(?:^|[\s,.;]+)(?:no|ay)[\s,.;]*$|[\s,.;]+$/,
      '',
    );
    const moneda = b.moneda || !a.moneda ? '' : ` ${/\S+$/.exec(t.slice(a.desde, a.hasta))![0]}`;
    t = [
      t.slice(0, a.desde).trimEnd(),
      `${t.slice(b.desde, b.hasta)}${/\d$/.test(moneda) ? '' : moneda}`,
      t.slice(a.hasta, a.hasta + que.length).trim(),
      t.slice(b.hasta).trim(),
    ]
      .filter(Boolean)
      .join(' ');
  }
  const p = plano(t);
  const ultimo = buscarMontos(p).at(-1);
  const g = ultimo && RE_CORRIGE_QUE.exec(p.slice(ultimo.hasta));
  return g ? `${t.slice(0, ultimo.hasta)} ${t.slice(ultimo.hasta + g[0].length)}` : t;
}

const RE_TOTAL_TRAS =
  /^ ?(?:pesos )?(?:en|de|por) total\b[\s,:.]*(?:que fueron|fueron|son)?|^ ?entre todo\b/;
const RE_TOTAL_ANTES =
  /(?:^|[\s,.;])(?:y )?(?:(?:en |por )?total|todo(?: eso| junto)?|(?:en total )?(?:eso|todo) (?:fue|fueron|son|suma|da|me salio)|suman?|serian)(?: (?:es|son|fue|fueron|de|en|suma|da|me salio(?: en)?))*[\s:]*$/;

/** "1,000 en total: 600 de comida y 400 de gasolina": el total no es otro gasto. */
function sinTotal(texto: string): string {
  const p = plano(texto);
  const m = buscarMontos(p);
  if (m.length < 3) return texto;
  const suma = m.reduce((x, y) => x + y.centavos, 0n);
  for (const [k, a] of [
    [0, m[0]!],
    [m.length - 1, m.at(-1)!],
  ] as const) {
    if (a.centavos * 2n !== suma) continue;
    const tras = RE_TOTAL_TRAS.exec(p.slice(a.hasta));
    const antes = RE_TOTAL_ANTES.exec(p.slice(0, a.desde));
    if (!tras && !antes) continue;
    const desde = antes ? antes.index : a.desde;
    const hasta = a.hasta + (tras ? tras[0].length : 0);
    return `${texto.slice(0, desde)}${k ? '' : ' '}${texto.slice(hasta)}`.trim();
  }
  return texto;
}

/** Lo dicho, sin los saludos, con las correcciones aplicadas y sin repetir el total. */
export function sinCharla(texto: string): string {
  return sinTotal(corregir(pelar(texto)))
    .replace(/\s+/g, ' ')
    .replace(/[\s,;]+$/, '')
    .trim();
}

/** ¿Es la continuación de lo anterior ("no, perdón, fueron 600") y no otro movimiento? */
export const corrigeLoAnterior = (renglon: string): boolean => {
  const p = plano(renglon);
  const m = buscarMontos(p)[0];
  return !!m && (RE_NO_SOLO.test(p.slice(0, m.desde)) || RE_CORRIGE.test(p.slice(0, m.desde)));
};

// ------------------------------------------------------------------ de qué fue

const RE_ACCION =
  /(?:^|[\s,])(?:(?:me|nos) )?(?:gaste|gastamos|gastado|pague|pagamos|compre|compramos|(?:tuve que|tuvimos que|acabo de|me toco) (?:pagar|comprar|gastar|dar|poner)|(?:se (?:me|nos) )(?:fue|fueron|han ido))(?![\p{L}])(?: (?:como|unos|unas|alrededor de|casi))?/gu;
const RE_IDA =
  /(?:^|[\s,])(?:fui|fuimos|estuve|estuvimos|estaba|estabamos|pase|pasamos|sali|salimos|vine|entre|llegue|ando|vengo)(?: (?:hoy|ayer|un momento|rapido))?(?: con (?:mis? |la |el |los |las )?\S+)? (?:de |a |al |en |por |para |donde |del )/gu;
const COMIDAS: [RegExp, string][] = [
  [/^(?:me )?desayun(?:e|amos)(?= |$)/, 'Desayuno'],
  [/^(?:me )?almor(?:ce|zamos)(?= |$)/, 'Almuerzo'],
  [/^(?:me )?cen(?:e|amos)(?= |$)/, 'Cena'],
  [/^(?:me )?meren(?:de|damos)(?= |$)/, 'Merienda'],
  [/^(?:me )?com(?:i|imos)(?: algo)?(?= (?:en|con)|$)/, 'Comida'],
];

/** Parte lo dicho en la última acción: "fui al súper y gasté |"; lo de antes sirve si no hay más. */
export function cortarAccion(antes: string): { previo: string; tras: string } | null {
  const g = [...plano(antes).matchAll(RE_ACCION)].at(-1);
  if (!g) return null;
  return { previo: antes.slice(0, g.index), tras: antes.slice(g.index + g[0].length) };
}

/** "fui al supermercado y" → "supermercado". */
export function lugarDe(previo: string): string {
  const g = [...plano(previo).matchAll(RE_IDA)].at(-1);
  return g ? previo.slice(g.index + g[0].length) : previo;
}

/** "Desayuné en la esquina" → "Desayuno en la esquina". */
export function nombrar(d: string): string {
  const p = plano(d);
  for (const [re, nombre] of COMIDAS) {
    // "Salí temprano y desayuné en la esquina": cuenta lo último.
    const i = p.lastIndexOf(' y ') + 1;
    const desde = i > 0 && re.test(p.slice(i + 2)) ? i + 2 : 0;
    const g = re.exec(p.slice(desde));
    if (g) return nombre + d.slice(desde + g[0].length);
  }
  return d;
}
