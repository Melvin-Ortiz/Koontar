import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Rutas alcanzables sin sesión. La comparación es por prefijo, así que `/auth`
 * cubre todo el subárbol de autenticación.
 *
 * Antes la lista decía `/auth/confirm`, que por prefijo NO cubre
 * `/auth/recuperar-password`: quien olvidaba su contraseña era redirigido a
 * /login, es decir, exactamente a la pantalla que no podía pasar. El flujo de
 * recuperación era inalcanzable en producción. Se amplía a `/auth` para que
 * añadir una pantalla nueva bajo ese prefijo no vuelva a romperlo en silencio.
 */
const RUTAS_PUBLICAS = [
  "/login",
  "/registro",
  "/auth",
  "/terminos",
  "/privacidad",
  "/derechos-de-autor",
  // La sirve el service worker cuando no hay red. Detrás del guard de sesión no
  // podría mostrarse nunca: sin conexión tampoco hay forma de validar la sesión.
  "/sin-conexion",
];

/**
 * Refresca la sesión en cada request (patrón oficial de @supabase/ssr para
 * middleware) y protege el grupo (app): sin sesión, redirige a /login; con
 * sesión, saca a quien intente entrar a /login o /registro.
 *
 * Por qué el cliente se crea aquí y no se reusa: getAll/setAll deben operar
 * sobre ESTE request/response, no sobre las cookies de otra request -- un
 * cliente compartido entre requests filtraría sesión entre usuarios.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const { pathname } = request.nextUrl;
  const esRutaPublica = RUTAS_PUBLICAS.some((r) => pathname.startsWith(r));

  if (!url || !key) {
    // Si las variables de entorno de Supabase no están en Vercel, redirigir a login si es necesario o continuar
    if (!esRutaPublica && pathname !== "/onboarding") {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && !esRutaPublica && pathname !== "/onboarding") {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      return NextResponse.redirect(redirectUrl);
    }

    if (user && (pathname === "/login" || pathname === "/registro")) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/dashboard";
      return NextResponse.redirect(redirectUrl);
    }

    // Red de seguridad: un usuario autenticado con onboarding sin terminar
    // no debe poder entrar a ninguna ruta protegida (dashboard, transacciones,
    // etc.) por ningún camino -- antes solo /onboarding/page.tsx revisaba
    // onboarding_completed, así que entrar por cualquier otra URL (bookmark,
    // login tras cerrar sesión a medio configurar) dejaba a un espacio vacío
    // sin cuentas ni categorías propias mostrado como si fuera un dashboard
    // normal, sin ruta de regreso al wizard.
    if (user && !esRutaPublica && pathname !== "/onboarding") {
      const { data: miembro } = await supabase
        .from("espacio_miembros")
        .select("espacio_id")
        .eq("usuario_id", user.id)
        .eq("estado", "activo")
        .maybeSingle();

      if (miembro?.espacio_id) {
        const { data: espacio } = await supabase
          .from("espacios")
          .select("onboarding_completed")
          .eq("id", miembro.espacio_id)
          .maybeSingle();

        if (espacio?.onboarding_completed === false) {
          const redirectUrl = request.nextUrl.clone();
          redirectUrl.pathname = "/onboarding";
          return NextResponse.redirect(redirectUrl);
        }
      }
    }
  } catch (err) {
    console.error("[Middleware Error]:", err);
  }

  return supabaseResponse;
}
