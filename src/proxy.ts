import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Corre en todo excepto assets estáticos y archivos con extensión --
     * calcarlo mal aquí rompe la carga de assets, no solo el auth.
     *
     * `sw.js` y `manifest.webmanifest` van exentos EXPLÍCITAMENTE. Sin eso, el
     * middleware de sesión los intercepta y responde el HTML de /login: el
     * navegador recibe `<!DOCTYPE html>` donde esperaba JSON o JavaScript, el
     * registro del service worker falla y Chrome nunca ofrece "Instalar". La
     * app sigue funcionando como web normal, así que el fallo es invisible
     * salvo que se pruebe la instalación — verificado con `e2e/pwa.spec.ts`.
     *
     * Ambos son públicos por naturaleza: el manifest solo describe nombre e
     * iconos, y el SW no contiene datos de usuario (ver `src/app/sw.ts`).
     */
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|woff2?|txt|xml)$).*)",
  ],
};
