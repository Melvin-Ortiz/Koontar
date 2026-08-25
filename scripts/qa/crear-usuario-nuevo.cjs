/**
 * Crea una identidad desechable SIN onboarding: espacio recién nacido, sin
 * categorías, sin cuentas, sin nada.
 *
 * Es lo contrario de `crear-sesion.cjs`, que salta el wizard llamando al RPC.
 * Este existe para que `e2e/onboarding.spec.ts` pueda recorrer las 7 pantallas
 * de verdad — el único flujo crítico que no tenía prueba de interfaz.
 *
 *   node scripts/qa/crear-usuario-nuevo.cjs [etiqueta]
 */
const { crearUsuarioQA } = require("./harness.cjs");

const etiquetaCruda = process.argv[2] || "onboarding";
const etiqueta = `e2e-${etiquetaCruda}`.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 40);

(async () => {
  try {
    const u = await crearUsuarioQA(etiqueta);

    // El trigger `on_auth_user_created` ya creó el espacio y la membresía. Se
    // comprueba aquí para que, si ese trigger se rompe, el fallo se vea en el
    // arnés y no como un timeout incomprensible dentro del navegador.
    const { data: miembro, error } = await u.cliente
      .from("espacio_miembros")
      .select("espacio_id")
      .eq("usuario_id", u.id)
      .eq("estado", "activo")
      .maybeSingle();

    if (error || !miembro) {
      throw new Error(`El trigger no creó el espacio: ${error?.message ?? "sin membresía"}`);
    }

    process.stdout.write(
      JSON.stringify({ email: u.email, password: u.password, espacioId: miembro.espacio_id }),
    );
  } catch (e) {
    process.stderr.write(String(e.message));
    process.exit(1);
  }
})();
