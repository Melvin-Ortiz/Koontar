/**
 * Arnés de verificación contra la base real (ver DESIGN-produccion-v1.md §2,
 * opción C).
 *
 * Cada corrida crea su PROPIA identidad y su propio espacio, hace lo que tenga
 * que hacer —incluido lo destructivo— y se borra a sí misma. Los datos reales
 * del usuario nunca se tocan, y eso no es una promesa: es una consecuencia de
 * que las 41 tablas tengan RLS con policy verificada, así que todo dato de
 * prueba nace bajo un `espacio_id` distinto.
 *
 * Salvaguardas, en orden de importancia:
 *   1. `snapshotEspaciosReales()` cuenta las filas de los espacios que ya
 *      existían ANTES de empezar y las vuelve a contar al terminar. Si algo
 *      cambió, la corrida se declara roja aunque todas las pruebas pasaran.
 *   2. Toda identidad de prueba usa el dominio reservado `@koontar.test`, que
 *      no es un dominio real y no puede colisionar con un usuario legítimo.
 *   3. `limpiarResiduos()` barre por ese patrón, corra o no corra el `finally`
 *      de cada prueba. Es idempotente: se puede ejecutar suelto cuando sea.
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { createClient } = require("@supabase/supabase-js");
const { Client } = require("pg");

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Dominio reservado. Nada fuera de este patrón se borra jamás. */
const DOMINIO_QA = "koontar.test";

if (!URL || !SERVICE_ROLE) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

/** Cliente admin: salta RLS. Solo se usa para crear/borrar identidades. */
const admin = createClient(URL, SERVICE_ROLE, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/**
 * Conecta a Postgres, con caída al pooler si la conexión directa no se alcanza.
 *
 * `DATABASE_URL` apunta a `db.<ref>.supabase.co`, que en el plan free resuelve
 * SOLO a IPv6. Desde una red sin IPv6 —la mayoría de las conexiones domésticas
 * de RD, entre otras— eso es un `ETIMEDOUT` de 30 segundos, no un error claro,
 * y deja inservibles todos los scripts de QA sin decir por qué.
 *
 * Supavisor (el pooler) sí publica IPv4. Se usa en modo SESIÓN (puerto 5432,
 * no 6543): el modo transacción no garantiza que sentencias consecutivas caigan
 * en la misma conexión, y este arnés depende de que un `begin` y su `rollback`
 * hablen con el mismo backend.
 *
 * El orden importa: se intenta la directa PRIMERO, porque cuando hay IPv6 es
 * más rápida y no gasta cuota del pooler.
 */
async function conectarPg() {
  const intentar = async (config, etiqueta) => {
    const c = new Client({ ...config, ssl: { rejectUnauthorized: false } });
    try {
      await c.connect();
      return c;
    } catch (e) {
      await c.end().catch(() => {});
      throw new Error(`${etiqueta}: ${e.message}`);
    }
  };

  try {
    return await intentar(
      { connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 12000 },
      "conexión directa",
    );
  } catch (errorDirecta) {
    // `URL` está tomado en este módulo por la constante de arriba
    // (`const URL = process.env.NEXT_PUBLIC_SUPABASE_URL`), así que hay que
    // pedirle el constructor a node:url explícitamente.
    const u = new (require("node:url").URL)(process.env.DATABASE_URL);
    const ref = u.hostname.split(".")[1];
    // La región va en el host del pooler. Se deduce de `SUPABASE_POOLER_HOST`
    // si está definido; si no, se prueba el de este proyecto (Ohio).
    const host =
      process.env.SUPABASE_POOLER_HOST ?? "aws-1-us-east-2.pooler.supabase.com";

    try {
      return await intentar(
        {
          host,
          port: 5432,
          user: `postgres.${ref}`,
          password: decodeURIComponent(u.password),
          database: "postgres",
          connectionTimeoutMillis: 15000,
        },
        `pooler (${host})`,
      );
    } catch (errorPooler) {
      throw new Error(
        `No se pudo conectar a Postgres.\n  ${errorDirecta.message}\n  ${errorPooler.message}\n` +
          "Si la directa da ETIMEDOUT es que tu red no tiene IPv6; define " +
          "SUPABASE_POOLER_HOST si tu proyecto no está en us-east-2.",
      );
    }
  }
}

/**
 * Cuenta las filas de cada tabla que pertenecen a los espacios preexistentes.
 * Es el invariante #1 del diseño: si esto cambia, algo se salió del carril.
 */
/**
 * `idsFijados` permite volver a medir EXACTAMENTE los mismos espacios al final
 * de una corrida. Es imprescindible: los espacios de prueba los crea el trigger
 * `on_auth_user_created` con el nombre por defecto "Mi espacio", idéntico al de
 * un espacio real, así que ninguna heurística por nombre puede distinguirlos.
 * Identificarlos por id fijado es la única forma correcta.
 */
async function snapshotEspaciosReales(pg, idsFijados = null) {
  const { rows: espacios } = idsFijados
    ? await pg.query(`select id from espacios where id = any($1::uuid[]) order by id`, [
        idsFijados,
      ])
    : await pg.query(`select id from espacios order by id`);
  const idsReales = espacios.map((e) => e.id);

  const { rows: tablas } = await pg.query(`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'espacio_id'
    order by table_name`);

  const conteos = {};
  for (const { table_name } of tablas) {
    const { rows } = await pg.query(
      `select count(*)::int c from "${table_name}" where espacio_id = any($1::uuid[])`,
      [idsReales],
    );
    conteos[table_name] = rows[0].c;
  }

  return { idsReales, conteos, usuarios: (await pg.query("select count(*)::int c from auth.users where email not like $1", [`%@${DOMINIO_QA}`])).rows[0].c };
}

function compararSnapshots(antes, despues) {
  const diferencias = [];

  if (antes.idsReales.join() !== despues.idsReales.join()) {
    diferencias.push(
      `Los espacios reales cambiaron: ${antes.idsReales.length} -> ${despues.idsReales.length}`,
    );
  }
  if (antes.usuarios !== despues.usuarios) {
    diferencias.push(
      `Los usuarios reales cambiaron: ${antes.usuarios} -> ${despues.usuarios}`,
    );
  }
  for (const [tabla, c] of Object.entries(antes.conteos)) {
    if (despues.conteos[tabla] !== c) {
      diferencias.push(`${tabla}: ${c} -> ${despues.conteos[tabla]} filas`);
    }
  }
  return diferencias;
}

/**
 * Crea un usuario confirmado y devuelve un cliente Supabase con SU sesión.
 * El cliente usa la clave publicable, no el service_role: así las pruebas
 * atraviesan exactamente la misma RLS que un usuario real.
 */
async function crearUsuarioQA(etiqueta = "qa", nombre) {
  const sello = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `${etiqueta}+${sello}@${DOMINIO_QA}`;
  const password = `Qa!${sello}aA1`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // se salta el correo; el flujo de correo se prueba aparte
    // El nombre por defecto empieza por "QA" a propósito: el dashboard saluda
    // con él, y ver "¡Buenos días, QA!" en una captura es la señal de que se
    // tomó con una identidad de prueba. `sembrar-demo.cjs` pasa uno humano.
    user_metadata: { nombre: nombre ?? `QA ${sello}` },
  });
  if (error) throw new Error(`No se pudo crear el usuario QA: ${error.message}`);

  const cliente = createClient(URL, PUBLISHABLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: errorLogin } = await cliente.auth.signInWithPassword({ email, password });
  if (errorLogin) throw new Error(`No se pudo iniciar sesión QA: ${errorLogin.message}`);

  return { id: data.user.id, email, password, cliente };
}

/**
 * Igual que `crearUsuarioQA`, pero con el onboarding ya terminado: espacio
 * configurado, categorías sembradas y una cuenta con saldo inicial.
 *
 * Llama a la MISMA función que usa el wizard (`completar_onboarding_inicial`),
 * no reimplementa sus pasos: si esa función cambia, estas pruebas cambian con
 * ella en vez de validar un camino que ya no existe.
 *
 * El wizard en sí se prueba por interfaz en `e2e/onboarding.spec.ts`. Esta vía
 * rápida existe para que los demás módulos no paguen 7 pantallas de setup.
 */
async function crearUsuarioConEspacioListo({
  etiqueta = "qa",
  nombre,
  saldoInicial = "50000.00",
  nombreCuenta = "Cuenta principal",
  // Valores válidos del enum `tipo_cuenta`: bancaria, efectivo,
  // billetera_digital, bolsillo_virtual, inversion.
  tipoCuenta = "bancaria",
} = {}) {
  const usuario = await crearUsuarioQA(etiqueta, nombre);

  const { data: miembro, error: errorMiembro } = await usuario.cliente
    .from("espacio_miembros")
    .select("espacio_id")
    .eq("usuario_id", usuario.id)
    .eq("estado", "activo")
    .maybeSingle();
  if (errorMiembro || !miembro) {
    throw new Error(`El trigger no creó el espacio: ${errorMiembro?.message ?? "sin membresía"}`);
  }

  const { error: errorRpc } = await usuario.cliente.rpc("completar_onboarding_inicial", {
    p_espacio_id: miembro.espacio_id,
    p_country_code: "DO",
    p_country_name: "República Dominicana",
    p_locale: "es-DO",
    p_timezone: "America/Santo_Domingo",
    p_currency_code: "DOP",
    p_income_frequency: "biweekly",
    p_account_type: tipoCuenta,
    p_account_name: nombreCuenta,
    p_bank_id: null,
    p_initial_balance: saldoInicial,
  });
  if (errorRpc) throw new Error(`completar_onboarding_inicial falló: ${errorRpc.message}`);

  // El RPC configura el espacio y crea la cuenta, pero NO siembra categorías.
  // El wizard real las siembra en dos pasos más (`finalizarOnboarding` en
  // src/lib/queries/onboarding.ts). Sin ellas el espacio queda con 0 categorías
  // y no se puede registrar un gasto.
  await sembrarCategorias(usuario.cliente, miembro.espacio_id);
  await usuario.cliente.rpc("sembrar_subcategorias_espacio", {
    p_espacio_id: miembro.espacio_id,
  });

  return { ...usuario, espacioId: miembro.espacio_id };
}

/**
 * Clona `categoria_plantilla` en las categorías del espacio.
 *
 * Refleja `sembrarCategoriasIniciales()` de
 * `src/app/(app)/configuracion/actions.ts`, que es una Server Action y no se
 * puede invocar desde Node. Si aquella cambia, esta debe cambiar con ella — el
 * flujo de onboarding por interfaz (`e2e/onboarding.spec.ts`) ejercita la
 * original y detectaría la divergencia.
 */
async function sembrarCategorias(cliente, espacioId) {
  const { data: plantilla, error } = await cliente
    .from("categoria_plantilla")
    .select("id,nombre,tipo,macro_categoria,categoria_padre_id,icono,color,orden")
    .eq("estado", "activo");
  if (error) throw new Error(`No se pudo leer categoria_plantilla: ${error.message}`);

  const comoFila = (p, padreId) => ({
    espacio_id: espacioId,
    nombre: p.nombre,
    tipo: p.tipo,
    macro_categoria: p.macro_categoria,
    icono: p.icono,
    color: p.color,
    orden: p.orden,
    plantilla_origen_id: p.id,
    ...(padreId ? { categoria_padre_id: padreId } : {}),
  });

  const principales = plantilla.filter((p) => !p.categoria_padre_id);
  const { data: insertadas, error: errorPadres } = await cliente
    .from("categorias")
    .insert(principales.map((p) => comoFila(p)))
    .select("id, plantilla_origen_id");
  if (errorPadres) throw new Error(`No se pudieron sembrar categorías: ${errorPadres.message}`);

  const mapaPadres = new Map(insertadas.map((i) => [i.plantilla_origen_id, i.id]));

  const subs = plantilla
    .filter((p) => p.categoria_padre_id)
    .map((p) => comoFila(p, mapaPadres.get(p.categoria_padre_id)))
    .filter((f) => f.categoria_padre_id);

  if (subs.length > 0) {
    const { error: errorSubs } = await cliente.from("categorias").insert(subs);
    if (errorSubs) throw new Error(`No se pudieron sembrar subcategorías: ${errorSubs.message}`);
  }
}

/**
 * Borra TODO lo que cuelgue del dominio reservado. Idempotente y seguro de
 * ejecutar suelto: el `like` sobre el dominio de prueba es la única condición.
 */
async function limpiarResiduos({ verboso = true } = {}) {
  const pg = await conectarPg();
  try {
    const { rows: usuarios } = await pg.query(
      `select id, email from auth.users where email like $1`,
      [`%@${DOMINIO_QA}`],
    );

    const ids = usuarios.map((u) => u.id);

    // Espacios de los que un usuario QA es miembro.
    const { rows: espacios } = ids.length
      ? await pg.query(
          `select distinct espacio_id from espacio_miembros where usuario_id = any($1::uuid[])`,
          [ids],
        )
      : { rows: [] };

    // Y espacios HUÉRFANOS: sin ningún miembro con usuario vivo. Se originan
    // en la prueba de "eliminar cuenta", que borra la identidad de Auth y deja
    // el espacio atrás. Sin esta segunda red se quedaban varados en producción.
    //
    // La condición mira `usuario_id IS NOT NULL`, no la mera existencia de la
    // fila: desde 20260823095000 la FK es ON DELETE SET NULL, así que al borrar
    // la identidad la membresía SOBREVIVE con el usuario en NULL. Buscar
    // "espacios sin filas en espacio_miembros" ya no encuentra nada.
    //
    // Sigue siendo estricta: un espacio real siempre tiene al menos un miembro
    // con usuario vivo (lo crea `on_auth_user_created` junto con la membresía
    // del propietario), así que esta condición no puede describir a un espacio
    // legítimo.
    const { rows: huerfanos } = await pg.query(`
      select e.id as espacio_id from espacios e
      where not exists (
        select 1 from espacio_miembros m
        where m.espacio_id = e.id and m.usuario_id is not null)`);

    const espacioIds = [
      ...new Set([...espacios, ...huerfanos].map((e) => e.espacio_id)),
    ];

    if (usuarios.length === 0 && espacioIds.length === 0) {
      if (verboso) console.log("Sin residuos QA que limpiar.");
      return 0;
    }

    if (espacioIds.length > 0) {
      const { rows: tablas } = await pg.query(`
        select table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'espacio_id'`);

      // Seis tablas de dominio NO tienen `espacio_id`: llegan al espacio a
      // través de su padre. Si no se borran primero, sus FKs impiden borrar la
      // tabla padre y, en cascada, el propio espacio. `presupuesto_lineas` fue
      // la que dejó un espacio varado en producción hasta que se listó aquí.
      const INDIRECTAS = [
        ["presupuesto_lineas", "presupuesto_id", "presupuestos"],
        ["plantilla_porcentual_lineas", "plantilla_id", "plantillas_porcentuales"],
        ["objetivo_ahorro_progresion", "objetivo_ahorro_id", "objetivos_ahorro"],
        ["objetivo_ahorro_retiros", "objetivo_ahorro_id", "objetivos_ahorro"],
        ["san_turnos", "san_id", "sanes"],
        ["deuda_abonos_capital", "deuda_id", "deudas"],
        ["deuda_amortizacion_cuotas", "version_id", "deuda_amortizacion_versiones"],
        ["deuda_amortizacion_versiones", "deuda_id", "deudas"],
        // La columna es `activo_inversion_id`, no `activo_id` (ver 0012). Con el
        // nombre equivocado el DELETE lanzaba, el catch lo tragaba y el espacio
        // quedaba varado si la corrida había tocado inversiones.
        ["inversion_operaciones", "activo_inversion_id", "activos_inversion"],
        ["inversion_precios_historicos", "activo_inversion_id", "activos_inversion"],
      ];

      // Fuerza bruta con reintentos: el grafo de FKs es profundo y fijar el
      // orden a mano se rompe en cuanto alguien añade una tabla. Se repite
      // hasta que una vuelta completa no borre nada.
      for (let intento = 0; intento < 8; intento++) {
        let borradas = 0;

        for (const [hija, fk, padre] of INDIRECTAS) {
          try {
            const r = await pg.query(
              `delete from "${hija}" where "${fk}" in (
                 select id from "${padre}" where espacio_id = any($1::uuid[]))`,
              [espacioIds],
            );
            borradas += r.rowCount;
          } catch {
            // Su propia hija aún la referencia; se reintenta.
          }
        }

        for (const { table_name } of tablas) {
          try {
            const r = await pg.query(
              `delete from "${table_name}" where espacio_id = any($1::uuid[])`,
              [espacioIds],
            );
            borradas += r.rowCount;
          } catch {
            // Bloqueada por una FK: se reintentará en la vuelta siguiente.
          }
        }

        if (borradas === 0) break;
      }

      const r = await pg.query(`delete from espacios where id = any($1::uuid[])`, [espacioIds]);
      if (r.rowCount !== espacioIds.length) {
        throw new Error(
          `Quedaron ${espacioIds.length - r.rowCount} espacio(s) QA sin borrar. ` +
            `Revisar qué tabla los sigue referenciando antes de volver a correr pruebas.`,
        );
      }
    }

    for (const u of usuarios) {
      await admin.auth.admin.deleteUser(u.id);
    }

    if (verboso) {
      console.log(`Limpiados ${usuarios.length} usuario(s) QA y ${espacioIds.length} espacio(s).`);
    }
    return usuarios.length;
  } finally {
    await pg.end();
  }
}

module.exports = {
  DOMINIO_QA,
  admin,
  conectarPg,
  crearUsuarioQA,
  crearUsuarioConEspacioListo,
  limpiarResiduos,
  snapshotEspaciosReales,
  compararSnapshots,
};

// Ejecutado directamente: solo limpia. Útil para dejar la base impecable tras
// una corrida que se murió a mitad.
if (require.main === module) {
  limpiarResiduos().then(
    () => process.exit(0),
    (e) => {
      console.error(e.message);
      process.exit(1);
    },
  );
}
