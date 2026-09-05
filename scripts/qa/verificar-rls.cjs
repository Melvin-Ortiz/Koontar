/**
 * La frontera entre espacios, comprobada contra la base REAL.
 *
 * ── Por qué existe ───────────────────────────────────────────────────────
 *
 * Una revisión de seguridad de la fase del 5 sep encontró tres funciones
 * `SECURITY DEFINER` que recibían un `espacio_id` por parámetro y no
 * comprobaban nada: `fn_sembrar_reglas_alerta`, `fn_sembrar_kakeibo` y
 * `fn_parametro_booleano`. Las tres se habían escrito con `definer` para poder
 * escribir, no porque se hubiera pensado quién puede llamarlas. Y en Postgres
 * `create function` concede `execute` a `PUBLIC` por defecto, así que quedaron
 * publicadas como RPC de PostgREST para `anon` y `authenticated`.
 *
 * Ninguna prueba las habría detectado, porque todas las pruebas existentes
 * llamaban a las funciones con el espacio PROPIO. El caso que falta siempre es
 * el mismo: llamarlas con el espacio de OTRO.
 *
 * ── Lo que comprueba ─────────────────────────────────────────────────────
 *
 * 1. Un inventario automático: TODA función `SECURITY DEFINER` de `public` que
 *    acepte un `uuid` tiene que estar revocada para `authenticated`, o llevar
 *    una comprobación de membresía en su cuerpo. Esta parte no tiene lista de
 *    nombres a propósito — una función nueva con el mismo defecto sale sola.
 * 2. Los casos concretos, ejercitados de verdad con dos usuarios distintos.
 *
 *   node scripts/qa/verificar-rls.cjs
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo, limpiarResiduos, conectarPg } = require("./harness.cjs");
const { createClient } = require("@supabase/supabase-js");

let fallos = 0;
const comprobar = (ok, etiqueta, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "ok   " : "FALLA"}  ${etiqueta}${detalle ? "  -> " + detalle : ""}`);
};

/**
 * Funciones que reciben un uuid, son SECURITY DEFINER, siguen ejecutables por
 * `authenticated` y NO comprueban membresía en su cuerpo.
 *
 * "Comprueba membresía" se detecta buscando `espacio_miembros` en el fuente de
 * la función. Es un heurístico, y por eso el inventario acompaña a las pruebas
 * concretas de abajo en vez de sustituirlas: puede dar un falso negativo si
 * alguien valida de otra forma, pero no da falsos positivos silenciosos.
 */
const SQL_INVENTARIO = `
  select p.proname,
         pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and pg_get_function_identity_arguments(p.oid) like '%uuid%'
     and has_function_privilege('authenticated', p.oid, 'execute')
     and pg_get_functiondef(p.oid) not like '%espacio_miembros%'
   order by 1
`;

/**
 * Defectos de esta misma clase que existen, están confirmados, y NO se
 * arreglan aquí — con el motivo escrito y a quién le toca.
 *
 * Es una lista de deuda, no una lista de excusas: cada corrida los imprime en
 * voz alta. Una función NUEVA con el mismo defecto no está aquí, así que pone
 * la comprobación en rojo, que es el punto entero del inventario.
 *
 * Las dos son `SECURITY DEFINER`, reciben `p_espacio_id` por parámetro, no
 * comprueban membresía y SÍ las llama el cliente (`src/lib/queries/onboarding.ts`),
 * así que no se pueden revocar: necesitan una guarda de membresía en el cuerpo.
 * El impacto es escritura cross-tenant real, no solo lectura.
 */
const DEUDA_CONOCIDA = {};

(async () => {
  const pg = await conectarPg();
  const a = await crearUsuarioConEspacioListo({ etiqueta: "rls-a" });
  const b = await crearUsuarioConEspacioListo({ etiqueta: "rls-b" });

  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  try {
    // ── Inventario automático ──
    const { rows: sospechosas } = await pg.query(SQL_INVENTARIO);
    const nuevas = sospechosas.filter((f) => !(f.proname in DEUDA_CONOCIDA));
    const conocidas = sospechosas.filter((f) => f.proname in DEUDA_CONOCIDA);

    comprobar(
      nuevas.length === 0,
      "ninguna funcion SECURITY DEFINER con uuid queda expuesta sin comprobar membresia",
      nuevas.length ? nuevas.map((f) => f.proname).join(", ") : "",
    );

    if (conocidas.length > 0) {
      console.log("");
      for (const f of conocidas) {
        console.log(`  DEUDA  ${f.proname} — ${DEUDA_CONOCIDA[f.proname]}`);
      }
      console.log("");
    }

    // ── Casos de onboarding: completar_onboarding_inicial y sembrar_subcategorias_espacio ──
    const onboardingAjeno = await a.cliente.rpc("completar_onboarding_inicial", {
      p_espacio_id: b.espacioId,
      p_country_code: "DO",
      p_country_name: "República Dominicana",
      p_locale: "es-DO",
      p_timezone: "America/Santo_Domingo",
      p_currency_code: "DOP",
      p_income_frequency: "biweekly",
      p_account_type: "bancaria",
      p_account_name: "Cuenta Atacante",
      p_initial_balance: 1000,
    });
    comprobar(
      !!onboardingAjeno.error,
      "A no puede completar onboarding en el espacio de B",
      onboardingAjeno.error?.message?.slice(0, 50) ?? `devolvio ${JSON.stringify(onboardingAjeno.data)}`,
    );

    const subcatsAjeno = await a.cliente.rpc("sembrar_subcategorias_espacio", {
      p_espacio_id: b.espacioId,
    });
    comprobar(
      !!subcatsAjeno.error,
      "A no puede sembrar subcategorias en el espacio de B",
      subcatsAjeno.error?.message?.slice(0, 50) ?? `devolvio ${subcatsAjeno.data}`,
    );

    // La contraprueba, y no es de adorno.
    //
    // Las dos aserciones de arriba también pasarían si alguien REVOCARA estas
    // funciones en vez de ponerles una guarda de membresía — y eso rompería el
    // registro de todos los usuarios nuevos, porque el wizard las llama con la
    // sesión del propio usuario. Una prueba de seguridad que solo comprueba
    // que algo está prohibido no distingue "bien cerrado" de "cerrado a todos".
    //
    // El camino legítimo se ejercita además en cada script del arnés (que llama
    // a `completar_onboarding_inicial` para su propio espacio), pero conviene
    // que esté aquí, al lado de la aserción que podría enmascararlo.
    const subcatsPropias = await a.cliente.rpc("sembrar_subcategorias_espacio", {
      p_espacio_id: a.espacioId,
    });
    comprobar(
      !subcatsPropias.error,
      "pero SI en el suyo (el onboarding de un usuario nuevo sigue funcionando)",
      subcatsPropias.error?.message?.slice(0, 60) ?? `devolvio ${subcatsPropias.data}`,
    );

    // ── Los tres casos que la revision encontro ──
    const sembrarAjeno = await a.cliente.rpc("fn_sembrar_reglas_alerta", {
      p_espacio_id: b.espacioId,
    });
    comprobar(
      !!sembrarAjeno.error,
      "A no puede sembrar reglas de alerta en el espacio de B",
      sembrarAjeno.error?.message?.slice(0, 50) ?? `devolvio ${sembrarAjeno.data}`,
    );

    const antes = await pg.query(
      "select count(*) c from kakeibo_grupo_por_categoria where espacio_id = $1",
      [b.espacioId],
    );
    await a.cliente.rpc("fn_sembrar_kakeibo", { p_espacio_id: b.espacioId });
    const despues = await pg.query(
      "select count(*) c from kakeibo_grupo_por_categoria where espacio_id = $1",
      [b.espacioId],
    );
    comprobar(
      antes.rows[0].c === despues.rows[0].c,
      "A no puede sembrar el mapeo Kakeibo en el espacio de B",
      `filas de B: ${antes.rows[0].c} -> ${despues.rows[0].c}`,
    );

    // El contraejemplo: en el suyo SI. Sin esto, revocarlo todo tambien pasaria.
    const propio = await a.cliente.rpc("fn_sembrar_kakeibo", { p_espacio_id: a.espacioId });
    const propias = await pg.query(
      "select count(*) c from kakeibo_grupo_por_categoria where espacio_id = $1",
      [a.espacioId],
    );
    comprobar(
      !propio.error && Number(propias.rows[0].c) > 0,
      "pero si en el suyo (la vista Kakeibo sigue funcionando)",
      `${propias.rows[0].c} categorias mapeadas`,
    );

    const paramAnon = await anon.rpc("fn_parametro_booleano", {
      p_espacio_id: b.espacioId,
      p_clave: "alertas.canal.push",
      p_fallback: false,
    });
    comprobar(
      !!paramAnon.error,
      "anon no puede leer un parametro booleano de ningun espacio",
      paramAnon.error?.message?.slice(0, 50) ?? `devolvio ${paramAnon.data}`,
    );

    const paramNum = await a.cliente.rpc("fn_parametro_numero", {
      p_espacio_id: b.espacioId,
      p_clave: "papelera.dias_retencion",
      p_fallback: 0,
    });
    comprobar(
      !!paramNum.error,
      "un usuario no puede leer un parametro numerico ajeno",
      paramNum.error?.message?.slice(0, 50) ?? `devolvio ${paramNum.data}`,
    );

    // ── Y nada de esto rompio lo que si debe funcionar ──
    const evaluar = await a.cliente.rpc("fn_evaluar_alertas", { p_espacio_id: a.espacioId });
    comprobar(
      !evaluar.error,
      "fn_evaluar_alertas sigue funcionando (usa las revocadas por dentro)",
      evaluar.error?.message ?? `${evaluar.data} alerta(s)`,
    );

    const proyeccion = await a.cliente.rpc("fn_proyeccion_recurrentes", {
      p_espacio_id: a.espacioId,
      p_meses: 6,
    });
    comprobar(!proyeccion.error, "fn_proyeccion_recurrentes sigue funcionando", proyeccion.error?.message);

    // Y con un espacio ajeno no devuelve datos: es `security invoker`, la RLS
    // filtra las plantillas del otro.
    const proyeccionAjena = await a.cliente.rpc("fn_proyeccion_recurrentes", {
      p_espacio_id: b.espacioId,
      p_meses: 6,
    });
    comprobar(
      !proyeccionAjena.error && (proyeccionAjena.data ?? []).length === 0,
      "la proyeccion de un espacio ajeno vuelve vacia",
      `${(proyeccionAjena.data ?? []).length} fila(s)`,
    );
  } finally {
    await pg.end();
    await limpiarResiduos({ verboso: false });
  }

  console.log(fallos ? `\n${fallos} FALLO(S)` : "\nFrontera entre espacios: todo correcto.");
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
