// Postgres manda los numeric con su escala ("500.00") y PostgREST los entrega como números
// JSON. En JavaScript eso los volvería coma flotante. Antes de leer la respuesta, todo
// número con punto decimal o exponente pasa a texto, que es como la app maneja el dinero.
// Los enteros (días, conteos, orden) se quedan como números.

export function decimalesATexto(json: string): string {
  let salida = '';
  let i = 0;
  const n = json.length;
  while (i < n) {
    const c = json[i]!;
    if (c === '"') {
      // Copia la cadena entera, respetando los escapes.
      let j = i + 1;
      while (j < n) {
        if (json[j] === '\\') j += 2;
        else if (json[j] === '"') break;
        else j += 1;
      }
      salida += json.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '-' || (c >= '0' && c <= '9')) {
      let j = i + 1;
      while (j < n && /[0-9.eE+-]/.test(json[j]!)) j += 1;
      const token = json.slice(i, j);
      salida += /[.eE]/.test(token) ? `"${token}"` : token;
      i = j;
      continue;
    }
    salida += c;
    i += 1;
  }
  return salida;
}

/** Envuelve fetch para que las respuestas JSON de la API de datos lleguen con decimales en texto. */
export function conDecimalesEnTexto(base: typeof fetch): typeof fetch {
  return async (entrada, init) => {
    const r = await base(entrada, init);
    const url =
      typeof entrada === 'string'
        ? entrada
        : entrada instanceof URL
          ? entrada.href
          : (entrada as Request).url;
    const tipo = r.headers.get('content-type') ?? '';
    if (!/\/rest\/v1\//.test(url) || !tipo.includes('json')) return r;
    const texto = await r.text();
    return new Response(decimalesATexto(texto), {
      status: r.status,
      statusText: r.statusText,
      headers: r.headers,
    });
  };
}
