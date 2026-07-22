import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const RUTAS_PUBLICAS = [
  "/login",
  "/registro",
  "/auth/confirm",
  "/terminos",
  "/privacidad",
  "/derechos-de-autor",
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
  } catch (err) {
    console.error("[Middleware Error]:", err);
  }

  return supabaseResponse;
}
