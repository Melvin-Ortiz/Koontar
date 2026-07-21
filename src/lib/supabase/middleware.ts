import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const RUTAS_PUBLICAS = ["/login", "/registro", "/auth/confirm"];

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

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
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
    },
  );

  // No usar getSession() aquí: no revalida contra el servidor de Auth, solo
  // lee la cookie. getUser() sí revalida -- es la única forma confiable de
  // proteger rutas server-side (aviso oficial de @supabase/ssr).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const esRutaPublica = RUTAS_PUBLICAS.some((r) => pathname.startsWith(r));

  if (!user && !esRutaPublica && pathname !== "/onboarding") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/registro")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
