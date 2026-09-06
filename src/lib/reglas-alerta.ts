/**
 * Motor puro de las reglas de alerta (§5.13).
 *
 * `alerta_condiciones.parametros_schema` declara qué admite cada condición y
 * con qué valor por defecto. Este módulo es lo que traduce ese esquema a un
 * formulario y, sobre todo, lo que **valida la vuelta**: sin él, la pantalla de
 * reglas escribiría en `reglas_alerta.parametros` el jsonb que le llegara del
 * navegador.
 *
 * Por qué la validación vive aquí y no solo en el formulario: el contrato de
 * §4 dice *"solo claves declaradas en `parametros_schema`"*, y un formulario no
 * puede garantizar eso — la escritura pasa por PostgREST y la RLS solo mira de
 * QUIÉN es la fila, no QUÉ contiene. `fn_param_regla` es tolerante a propósito
 * (un parámetro malformado usa su respaldo en vez de tumbar la evaluación
 * nocturna), así que un valor absurdo no explota: se ignora en silencio y el
 * usuario cree haber configurado algo que no configuró. La única forma de que
 * la pantalla no mienta es rechazar el valor antes de guardarlo.
 *
 * **Esto NO es una barrera de seguridad**, y conviene decirlo aquí para que
 * nadie lo lea como tal: `reglas_alerta` es escribible por PostgREST con la
 * sesión del usuario, así que cualquiera puede saltarse este módulo y escribir
 * el jsonb que quiera en SUS PROPIAS reglas. Lo que impide tocar las de otro es
 * la RLS, no esto. Lo que esto garantiza es que la pantalla no mienta.
 *
 * Sin dependencias de React ni de Supabase: es lo que Vitest puede probar.
 */

/**
 * Los tipos que el catálogo declara hoy, más `desconocido`.
 *
 * `desconocido` no es un tipo del catálogo: es lo que sale cuando una condición
 * futura declara un parámetro que esta pantalla no sabe editar (un enum, un
 * booleano, una fecha). Existe para que ese parámetro se PRESERVE en vez de
 * desaparecer: sin él, `normalizarParametros` no lo emitiría, la escritura lo
 * borraría de la fila y `fn_param_regla` pasaría a usar su respaldo cableado
 * sin que nada avisara — un cambio de comportamiento del evaluador provocado
 * por abrir una pantalla de configuración y darle a Guardar.
 */
export type TipoParametro = "entero" | "numero" | "porcentaje" | "desconocido";

export interface EsquemaParametro {
  tipo: TipoParametro;
  /** Valor con el que se sembró la regla. Es el respaldo si el campo se vacía. */
  default: string;
  etiqueta: string;
  min?: number;
  max?: number;
}

export type EsquemaParametros = Record<string, EsquemaParametro>;

/**
 * Canales de entrega.
 *
 * `in_app` no está aquí y no es un olvido: la campana lee `alertas_generadas`
 * sin mirar el canal, así que el canal in-app está siempre encendido. Ofrecer
 * un interruptor que no apaga nada sería peor que no ofrecerlo — el usuario lo
 * apagaría, seguiría viendo los avisos y dejaría de creerse la pantalla.
 * `fn_sembrar_reglas_alerta` dice lo mismo desde el otro lado: *"la campana de
 * la app siempre existe"*.
 */
export const CANALES_EDITABLES = ["push", "correo"] as const;
export type CanalEditable = (typeof CANALES_EDITABLES)[number];

export const CANAL_SIEMPRE = "in_app";

/**
 * Los valores se guardan y se transportan como STRING, nunca como `number`.
 *
 * `saldo_bajo.monto` es dinero, y la regla dura del proyecto no admite
 * excepciones: el dinero no pasa por `number`/`float` de JS. Guardarlos todos
 * como string —y no solo el que hoy es dinero— evita tener que decidir cuál lo
 * es cada vez que el catálogo crece, que es justo la clase de decisión que
 * alguien acabará resolviendo mal.
 *
 * Del lado de SQL no cambia nada: `fn_param_regla` lee con `->>`, que devuelve
 * texto tanto si el jsonb guarda `90` como si guarda `"90"`, y valida con la
 * misma regex antes de convertir a `numeric`. La aritmética sigue ocurriendo en
 * Postgres, con el tipo exacto.
 */
export type ValoresParametros = Record<string, string>;

export type ResultadoValidacion =
  | { ok: true; valores: ValoresParametros }
  | { ok: false; error: string };

/** ¿Es un parámetro que esta pantalla sabe pintar y validar? */
export function esEditable(def: EsquemaParametro): boolean {
  return def.tipo !== "desconocido";
}

/**
 * Lo que el formulario debe mostrar: el valor guardado, o el default si la
 * regla se sembró antes de que el catálogo ganara ese parámetro.
 *
 * El valor guardado se devuelve **verbatim** cuando es un número bien formado,
 * sin pasar por `Number()`: convertir y volver a convertir es exactamente donde
 * se pierde un centavo en un umbral de dinero grande.
 */
export function valoresParaFormulario(
  esquema: EsquemaParametros,
  guardados: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const [clave, def] of Object.entries(esquema)) {
    if (!esEditable(def)) continue;
    const bruto = guardados?.[clave];
    const texto = typeof bruto === "string" ? bruto.trim() : typeof bruto === "number" ? String(bruto) : "";
    salida[clave] = esNumeroBienFormado(texto) ? texto : def.default;
  }
  return salida;
}

/**
 * La misma forma que exige `fn_param_regla` antes de convertir a `numeric`.
 *
 * Se copia a propósito en vez de usar `Number.isFinite`: si aquí se aceptara
 * algo que allí se rechaza (`1e3`, `0x10`, ` 5 `), la pantalla guardaría un
 * valor que el evaluador descartaría en silencio usando su respaldo.
 */
const FORMA_NUMERICA = /^-?[0-9]+(\.[0-9]+)?$/;

function esNumeroBienFormado(texto: string): boolean {
  return FORMA_NUMERICA.test(texto);
}

function fueraDeRango(def: EsquemaParametro, valor: number): string | null {
  if (def.min != null && valor < def.min) {
    return `«${def.etiqueta}» no puede ser menor que ${def.min}.`;
  }
  if (def.max != null && valor > def.max) {
    return `«${def.etiqueta}» no puede ser mayor que ${def.max}.`;
  }
  return null;
}

/**
 * Valida y recorta lo que llega del formulario contra el esquema del catálogo.
 *
 * Cuatro garantías, en este orden:
 *  1. **Recorte:** las claves que el esquema no declara se descartan.
 *  2. **Preservación:** las que el esquema declara pero esta pantalla no sabe
 *     editar no se emiten, para que la capa de servidor las copie tal cual de
 *     lo que ya había en la fila.
 *  3. **Respaldo:** una clave ausente toma su valor por defecto.
 *  4. **Rechazo:** un valor mal formado, con decimales donde el esquema pide
 *     `entero`, o fuera de `min`/`max`, devuelve error nombrando la etiqueta
 *     que el usuario ve en pantalla.
 *
 * Un campo **vacío es un error**, no un respaldo silencioso. Antes volvía al
 * default, y eso convertía "borro el umbral" en "lo pongo en 50" sin decirlo:
 * el usuario creía haber quitado el aviso y en realidad lo había bajado. Peor,
 * un `<input type="number">` entrega `""` para cualquier texto ilegible, así
 * que teclear `abc` acababa también en el default con un "Guardado" en verde.
 */
export function normalizarParametros(
  esquema: EsquemaParametros,
  entrada: Record<string, unknown>,
): ResultadoValidacion {
  const valores: ValoresParametros = {};

  for (const [clave, def] of Object.entries(esquema)) {
    if (!esEditable(def)) continue;

    const bruto = entrada[clave];

    // Ausente ≠ vacío. Ausente es "el formulario no conocía este parámetro"
    // (la regla se sembró antes de que el catálogo lo tuviera); vacío es "el
    // usuario lo borró", y eso hay que decírselo.
    if (bruto === undefined || bruto === null) {
      valores[clave] = def.default;
      continue;
    }

    const texto = typeof bruto === "number" ? String(bruto) : String(bruto).trim();

    if (texto === "") {
      return { ok: false, error: `«${def.etiqueta}» no puede quedar vacío.` };
    }

    if (!esNumeroBienFormado(texto)) {
      return { ok: false, error: `«${def.etiqueta}» debe ser un número.` };
    }

    const numero = Number(texto);

    if (def.tipo === "entero" && !Number.isInteger(numero)) {
      return { ok: false, error: `«${def.etiqueta}» debe ser un número entero.` };
    }

    const problema = fueraDeRango(def, numero);
    if (problema) return { ok: false, error: problema };

    // Se guarda el texto, no el número: es el único que sobrevive exacto.
    valores[clave] = texto;
  }

  return { ok: true, valores };
}

/**
 * Recorta los canales a los que el despachador sabe atender.
 *
 * `in_app` se reañade siempre: es la única entrega garantizada, y una regla sin
 * ningún canal generaría avisos que no llegan a ninguna parte.
 */
export function normalizarCanales(entrada: readonly string[] | null | undefined): string[] {
  const pedidos = new Set(entrada ?? []);
  const salida: string[] = [CANAL_SIEMPRE];
  for (const canal of CANALES_EDITABLES) {
    if (pedidos.has(canal)) salida.push(canal);
  }
  return salida;
}

/** Lee el esquema tal como PostgREST devuelve el jsonb, sin confiar en su forma. */
export function leerEsquema(bruto: unknown): EsquemaParametros {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return {};

  const salida: EsquemaParametros = {};
  for (const [clave, valor] of Object.entries(bruto as Record<string, unknown>)) {
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) continue;
    const def = valor as Record<string, unknown>;

    const textoDefault =
      typeof def.default === "number" ? String(def.default) : String(def.default ?? "").trim();

    // Un tipo que no reconocemos, o un default que no es un número, hacen el
    // parámetro NO editable. Antes esto se saldaba con `default: 0`, que es la
    // peor de las salidas: el formulario pintaba un cero que nadie escribió y
    // guardarlo pisaba el valor real.
    const tipoDeclarado = def.tipo;
    const conocido =
      tipoDeclarado === "entero" || tipoDeclarado === "porcentaje" || tipoDeclarado === "numero";
    const editable = conocido && esNumeroBienFormado(textoDefault);

    salida[clave] = {
      tipo: editable ? (tipoDeclarado as TipoParametro) : "desconocido",
      default: editable ? textoDefault : "",
      etiqueta: typeof def.etiqueta === "string" ? def.etiqueta : clave,
      min: Number.isFinite(Number(def.min)) && def.min != null ? Number(def.min) : undefined,
      max: Number.isFinite(Number(def.max)) && def.max != null ? Number(def.max) : undefined,
    };
  }
  return salida;
}
