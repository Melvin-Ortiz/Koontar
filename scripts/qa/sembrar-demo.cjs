/**
 * Identidad de DEMOSTRACIÓN para las capturas de tienda.
 *
 * ── Por qué no vale la identidad de QA ───────────────────────────────────
 *
 * Las capturas de `public/screenshots/` se tomaron con `crear-sesion.cjs`, y se
 * nota: el dashboard saluda con **"¡Buenos días, QA!"** —el nombre sale de
 * `user_metadata.nombre`— y el espacio tiene tres movimientos de un solo mes.
 * Sirve para la tarjeta de instalación de Chrome, que enseña las imágenes
 * pequeñas; no sirve para una ficha de tienda a pantalla completa, donde se lee
 * todo.
 *
 * Lo que una ficha necesita y aquella identidad no tiene: un nombre de persona,
 * varios meses de historial —los gráficos de evolución están vacíos con uno
 * solo—, un presupuesto en marcha, metas con progreso y una tarjeta con
 * utilización sana.
 *
 * ── Persona ficticia ─────────────────────────────────────────────────────
 *
 * "Elena" no es nadie: es una persona inventada para que las pantallas tengan
 * un nombre humano en vez de un acrónimo. Las cifras son verosímiles para
 * República Dominicana y están escogidas para que los semáforos salgan en
 * verde/amarillo —una ficha de tienda no debería enseñar una situación
 * financiera en rojo— sin llegar a ser irreales.
 *
 * ── Correo y limpieza ────────────────────────────────────────────────────
 *
 * Usa el dominio `@koontar.test` como todo lo demás, así que `npm run qa:limpiar`
 * la borra. Es deliberado: las capturas son archivos PNG que acaban en el
 * repositorio, la identidad no tiene que sobrevivir a la sesión, y dejar datos
 * financieros inventados viviendo para siempre en la base de producción no le
 * hace ningún favor a nadie.
 *
 *   node scripts/qa/sembrar-demo.cjs        → imprime las credenciales en JSON
 */
require("dotenv").config({ path: ".env.local", quiet: true });
const { crearUsuarioConEspacioListo } = require("./harness.cjs");

/** Meses de historial. Con menos, los gráficos de evolución salen vacíos. */
const MESES_DE_HISTORIAL = 6;

const dosDigitos = (n) => String(n).padStart(2, "0");

/**
 * Fechas relativas a HOY, no cableadas.
 *
 * Una captura sembrada con fechas fijas envejece: dentro de un año enseñaría
 * "último movimiento: agosto de 2026" y el gráfico se quedaría plano a la
 * derecha. Todo se calcula hacia atrás desde el mes en curso.
 */
function mesesHaciaAtras(cuantos) {
  const hoy = new Date();
  const meses = [];
  for (let i = cuantos - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    meses.push({ anio: d.getFullYear(), mes: d.getMonth() + 1, esActual: i === 0 });
  }
  return meses;
}

/** Un día concreto de un mes, sin pasarse de hoy ni del último día del mes. */
function fechaDe(anio, mes, dia) {
  const ultimo = new Date(anio, mes, 0).getDate();
  const hoy = new Date();
  const d = Math.min(dia, ultimo);
  const candidata = new Date(anio, mes - 1, d);
  const usada = candidata > hoy ? hoy : candidata;
  return `${usada.getFullYear()}-${dosDigitos(usada.getMonth() + 1)}-${dosDigitos(usada.getDate())}`;
}

/**
 * El guion de un mes. Las cifras varían un poco de un mes a otro —con una
 * variación determinista, no aleatoria— porque un histórico donde todos los
 * meses gastan exactamente lo mismo se ve falso justo en el gráfico que la
 * ficha quiere enseñar.
 */
function movimientosDelMes(indice, { anio, mes }, ctx) {
  const vaiven = [0, 1, -1, 2, -2, 1][indice % 6];
  const gasto = (dia, descripcion, monto, categoriaId, hormiga = false) => ({
    espacio_id: ctx.espacioId,
    tipo: "gasto",
    fecha: fechaDe(anio, mes, dia),
    descripcion,
    monto,
    cuenta_origen_id: ctx.cuentaId,
    cuenta_destino_id: null,
    categoria_id: categoriaId,
    es_hormiga: hormiga,
  });

  return [
    {
      espacio_id: ctx.espacioId,
      tipo: "ingreso",
      fecha: fechaDe(anio, mes, 1),
      descripcion: "Salario quincena 1",
      monto: "34500.00",
      cuenta_destino_id: ctx.cuentaId,
      categoria_id: ctx.catIngreso,
      // Todas las filas del lote llevan las MISMAS claves a propósito.
      // PostgREST construye un solo INSERT con la unión de las columnas de
      // todos los objetos y rellena las que faltan con NULL —no con el DEFAULT
      // de la columna—, así que omitir `es_hormiga` aquí revienta contra su
      // `not null`. El mensaje no dice qué fila fue.
      es_hormiga: false,
    },
    {
      espacio_id: ctx.espacioId,
      tipo: "ingreso",
      fecha: fechaDe(anio, mes, 15),
      descripcion: "Salario quincena 2",
      monto: "34500.00",
      cuenta_destino_id: ctx.cuentaId,
      categoria_id: ctx.catIngreso,
      es_hormiga: false,
    },
    gasto(3, "Alquiler", "18000.00", ctx.catVivienda ?? ctx.catGasto),
    gasto(4, "Supermercado", `${7200 + vaiven * 350}.00`, ctx.catSupermercado ?? ctx.catGasto),
    gasto(11, "Supermercado", `${6100 + vaiven * 280}.00`, ctx.catSupermercado ?? ctx.catGasto),
    gasto(18, "Supermercado", `${5900 + vaiven * 300}.00`, ctx.catSupermercado ?? ctx.catGasto),
    gasto(6, "Combustible", `${3400 + vaiven * 200}.00`, ctx.catTransporte ?? ctx.catGasto),
    gasto(20, "Combustible", `${3100 + vaiven * 180}.00`, ctx.catTransporte ?? ctx.catGasto),
    gasto(8, "Energía eléctrica", `${2900 + vaiven * 400}.00`, ctx.catServicios ?? ctx.catGasto),
    gasto(9, "Internet y teléfono", "2650.00", ctx.catServicios ?? ctx.catGasto),
    // Hormiga: los gastos pequeños y repetidos son la mitad del argumento del
    // producto, así que la ficha tiene que poder enseñarlos.
    gasto(7, "Café de la mañana", "260.00", ctx.catOcio ?? ctx.catGasto, true),
    gasto(14, "Café de la mañana", "260.00", ctx.catOcio ?? ctx.catGasto, true),
    gasto(21, "Café de la mañana", "260.00", ctx.catOcio ?? ctx.catGasto, true),
    gasto(12, "Suscripción de streaming", "590.00", ctx.catOcio ?? ctx.catGasto, true),
    gasto(16, "Cena fuera", `${1900 + vaiven * 500}.00`, ctx.catOcio ?? ctx.catGasto),
    {
      espacio_id: ctx.espacioId,
      tipo: "transferencia_interna",
      fecha: fechaDe(anio, mes, 16),
      descripcion: "Apartado del mes al ahorro",
      monto: "8000.00",
      cuenta_origen_id: ctx.cuentaId,
      cuenta_destino_id: ctx.cuentaAhorroId,
      categoria_id: null,
      es_hormiga: false,
    },
  ];
}

(async () => {
  const u = await crearUsuarioConEspacioListo({
    // La etiqueta acaba siendo la parte local del correo, y el correo SE VE:
    // la barra lateral de escritorio lo enseña bajo el nombre. Con "demo" salía
    // `demo+1788676818857445@…` truncado a "demo+178867…", que en una ficha de
    // tienda grita "esto es una cuenta de prueba". El dominio sigue siendo
    // `@koontar.test` para que `qa:limpiar` se la lleve.
    etiqueta: "elena.fernandez",
    nombre: "Elena Fernández",
    saldoInicial: "68400.00",
    nombreCuenta: "Cuenta de nómina",
  });

  const { data: cuenta } = await u.cliente
    .from("cuentas")
    .select("id,moneda_id")
    .eq("espacio_id", u.espacioId)
    .limit(1)
    .single();

  const { data: cuentaAhorro, error: eAhorro } = await u.cliente
    .from("cuentas")
    .insert({
      espacio_id: u.espacioId,
      tipo: "bancaria",
      nombre: "Ahorro programado",
      moneda_id: cuenta.moneda_id,
      saldo_actual: "58000.00",
    })
    .select("id")
    .single();
  if (eAhorro) throw new Error(`cuenta de ahorro: ${eAhorro.message}`);

  // ── Categorías reales del espacio ──
  //
  // Se buscan por nombre entre las sembradas por el onboarding en vez de
  // crearse: una ficha de tienda tiene que enseñar las categorías que un
  // usuario nuevo se va a encontrar, no unas inventadas para la foto.
  const { data: cats } = await u.cliente
    .from("categorias")
    .select("id,nombre,tipo")
    .eq("espacio_id", u.espacioId)
    .not("categoria_padre_id", "is", null);

  const buscar = (re, tipo = "gasto") =>
    cats.find((c) => c.tipo === tipo && re.test(c.nombre))?.id ?? null;

  const ctx = {
    espacioId: u.espacioId,
    cuentaId: cuenta.id,
    cuentaAhorroId: cuentaAhorro.id,
    catIngreso: cats.find((c) => c.tipo === "ingreso")?.id ?? null,
    catGasto: cats.find((c) => c.tipo === "gasto")?.id ?? null,
    catVivienda: buscar(/alquiler|vivienda|renta|hogar/i),
    catSupermercado: buscar(/supermercado|comida|aliment/i),
    catTransporte: buscar(/transporte|combustible|gasolina/i),
    catServicios: buscar(/servicio|luz|energ|agua|internet/i),
    catOcio: buscar(/ocio|entreten|restaurant|salidas/i),
  };

  const meses = mesesHaciaAtras(MESES_DE_HISTORIAL);
  for (const [i, m] of meses.entries()) {
    const filas = movimientosDelMes(i, m, ctx);
    const { error } = await u.cliente.from("movimientos").insert(filas);
    if (error) throw new Error(`movimientos ${m.anio}-${m.mes}: ${error.message}`);
  }

  // ── Deuda y tarjeta ──
  //
  // La tarjeta lleva un saldo del 26% de su límite: verde según §5.11 y creíble.
  // Una ficha de tienda no debería enseñar una situación en rojo, y una al 0%
  // tampoco — nadie se cree que el usuario de una app de finanzas no deba nada.
  const { data: deuda, error: eDeuda } = await u.cliente
    .from("deudas")
    .insert({
      espacio_id: u.espacioId,
      tipo: "prestamo_personal",
      nombre: "Préstamo del vehículo",
      entidad_acreedora: "Banco Popular",
      monto_principal_original: "480000.00",
      saldo_actual: "268400.00",
      moneda_id: cuenta.moneda_id,
      tasa_valor: "0.165000",
      tasa_tipo: "nominal",
      sistema_amortizacion: "frances",
      plazo_meses: 60,
      cuota_fija: "11800.00",
      dia_pago: 5,
    })
    .select("id")
    .single();
  if (eDeuda) throw new Error(`deuda: ${eDeuda.message}`);

  const { data: deudaTarjeta, error: eTarjetaDeuda } = await u.cliente
    .from("deudas")
    .insert({
      espacio_id: u.espacioId,
      tipo: "tarjeta_credito",
      nombre: "Visa Clásica",
      entidad_acreedora: "Banco BHD",
      monto_principal_original: "150000.00",
      saldo_actual: "39000.00",
      moneda_id: cuenta.moneda_id,
    })
    .select("id")
    .single();
  if (eTarjetaDeuda) throw new Error(`deuda de tarjeta: ${eTarjetaDeuda.message}`);

  const { error: eTarjeta } = await u.cliente.from("tarjetas_credito").insert({
    espacio_id: u.espacioId,
    deuda_id: deudaTarjeta.id,
    emisor: "Banco BHD",
    alias: "Visa Clásica",
    limite_credito: "150000.00",
    dia_corte: 20,
    dia_pago: 10,
  });
  if (eTarjeta) throw new Error(`tarjeta: ${eTarjeta.message}`);

  // ── Metas con progreso ──
  //
  // El progreso de una meta NO es una columna: sale del saldo de su "bolsillo",
  // una cuenta de tipo `bolsillo_virtual` enlazada por `bolsillo_cuenta_id`
  // (ver `SELECT_META` en `queries/metas.ts`). Sembrar `monto_acumulado` —que
  // no existe— dejaba las tres metas sin crear y el dashboard enseñando el
  // banner "¿Tienes algún objetivo financiero?" encima de las capturas.
  //
  // Tres metas en tres estados distintos: una casi cumplida, una a medias y una
  // recién empezada. Una sola al 40% no enseña que el módulo entiende de
  // progreso; tres sí.
  const anioProx = new Date().getFullYear() + 1;
  const METAS = [
    {
      tipo: "fondo_emergencia",
      nombre: "Fondo de emergencia",
      // El fondo cubre ~6 meses del gasto base, que es el umbral verde de
      // §5.11. Una ficha de tienda no debería enseñar el producto con los
      // semáforos en rojo: no es representativo de para qué sirve.
      objetivo: "340000.00",
      acumulado: "320000.00",
      // `chk_objetivos_ahorro_fecha` exige que el fondo de emergencia NO tenga
      // fecha objetivo: no es una meta con plazo, es un colchón permanente.
      fecha: null,
      // Token del sistema de diseño, NO un hex: la barra de progreso pinta
      // `var(--${meta.color})`, así que un "#12a150" produce `var(--#12a150)`
      // —nombre inválido— y la barra sale vacía con el porcentaje al lado. Lo
      // mismo con el icono: el catálogo usa nombres capitalizados.
      icono: "Shield",
      color: "chart-5",
    },
    {
      // `meta_viaje` no existe: el enum `tipo_objetivo_ahorro` solo admite
      // meta_compra, sinking_fund, fondo_emergencia y reto_ahorro.
      tipo: "sinking_fund",
      nombre: "Viaje a Japón",
      objetivo: "320000.00",
      acumulado: "142000.00",
      fecha: `${anioProx + 1}-04-15`,
      icono: "Plane",
      color: "chart-6",
    },
    {
      tipo: "meta_compra",
      nombre: "Inicial del apartamento",
      objetivo: "1800000.00",
      acumulado: "215000.00",
      fecha: `${anioProx + 3}-12-31`,
      icono: "Home",
      color: "chart-1",
    },
  ];

  for (const [i, meta] of METAS.entries()) {
    const { data: bolsillo, error: eBolsillo } = await u.cliente
      .from("cuentas")
      .insert({
        espacio_id: u.espacioId,
        tipo: "bolsillo_virtual",
        nombre: meta.nombre,
        moneda_id: cuenta.moneda_id,
        saldo_actual: meta.acumulado,
        cuenta_padre_id: cuentaAhorro.id,
      })
      .select("id")
      .single();
    if (eBolsillo) throw new Error(`bolsillo "${meta.nombre}": ${eBolsillo.message}`);

    const { error: eMeta } = await u.cliente.from("objetivos_ahorro").insert({
      espacio_id: u.espacioId,
      tipo: meta.tipo,
      nombre: meta.nombre,
      monto_objetivo: meta.objetivo,
      fecha_objetivo: meta.fecha,
      prioridad: i + 1,
      icono: meta.icono,
      color: meta.color,
      bolsillo_cuenta_id: bolsillo.id,
    });
    if (eMeta) throw new Error(`meta "${meta.nombre}": ${eMeta.message}`);
  }

  // ── El espacio ya no es nuevo ──
  //
  // Sin esto, el dashboard corona las capturas con la tarjeta "PRIMERA MISIÓN —
  // Registra tu primer gasto" sobre un espacio con seis meses de movimientos.
  // Es la contradicción más visible de las capturas anteriores.
  const { error: eEspacio } = await u.cliente
    .from("espacios")
    .update({ first_action_completed: true })
    .eq("id", u.espacioId);
  if (eEspacio) throw new Error(`first_action_completed: ${eEspacio.message}`);

  // ── Presupuesto del mes en curso ──
  //
  // Sin él, /presupuesto sale en estado vacío, que es una de las seis pantallas
  // que la ficha enseña.
  const hoy = new Date();
  const primero = `${hoy.getFullYear()}-${dosDigitos(hoy.getMonth() + 1)}-01`;
  const ultimo = `${hoy.getFullYear()}-${dosDigitos(hoy.getMonth() + 1)}-${dosDigitos(
    new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate(),
  )}`;

  const { data: presupuesto } = await u.cliente
    .from("presupuestos")
    .insert({
      espacio_id: u.espacioId,
      periodo: "mensual",
      fecha_inicio: primero,
      fecha_fin: ultimo,
    })
    .select("id")
    .single();

  const lineas = [
    [ctx.catVivienda, "18000.00"],
    [ctx.catSupermercado, "21000.00"],
    [ctx.catTransporte, "7500.00"],
    [ctx.catServicios, "6200.00"],
    [ctx.catOcio, "4500.00"],
  ].filter(([categoriaId]) => !!categoriaId);

  if (presupuesto && lineas.length > 0) {
    const { error: eLineas } = await u.cliente.from("presupuesto_lineas").insert(
      lineas.map(([categoriaId, monto]) => ({
        presupuesto_id: presupuesto.id,
        categoria_id: categoriaId,
        modo_asignacion: "monto_fijo",
        monto_fijo: monto,
      })),
    );
    if (eLineas) throw new Error(`lineas de presupuesto: ${eLineas.message}`);
  }

  process.stdout.write(
    JSON.stringify({
      email: u.email,
      password: u.password,
      espacioId: u.espacioId,
      cuentaId: cuenta.id,
      deudaId: deuda.id,
      meses: MESES_DE_HISTORIAL,
    }),
  );
})().catch((e) => {
  process.stderr.write(String(e.message));
  process.exit(1);
});
