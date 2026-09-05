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
     * `.well-known` va exento por la MISMA razón y se perdió durante dos
     * fases. `/.well-known/assetlinks.json` respondía 307 a /login en
     * producción: termina en `.json`, que no está en la lista de extensiones
     * de abajo, así que el middleware lo interceptaba y lo mandaba a iniciar
     * sesión. Android lo pide SIN sesión al instalar una TWA; con un redirect
     * en vez del JSON, la verificación de Digital Asset Links falla y la app
     * descargada de Play Store abre con la barra de Chrome encima. Es el
     * fallo que `TIENDAS.md` describe como "se pierde una tarde
     * persiguiéndolo", por una causa distinta de la que allí se anticipaba.
     *
     * Se exime el PREFIJO, no el archivo: `apple-app-site-association`, que
     * iOS pedirá para los universal links, no tiene extensión y la regla de
     * abajo tampoco lo dejaría pasar.
     *
     * Los tres son públicos por naturaleza: los lee una máquina que nunca
     * tendrá sesión. El manifest solo describe nombre e iconos, el SW no
     * contiene datos de usuario (ver `src/app/sw.ts`), y `assetlinks.json`
     * declara una huella de certificado que ya es pública por definición.
     *
     * Fijado por `e2e/pwa.spec.ts`, que pide la ruta con un contexto SIN
     * sesión: era la prueba que faltaba, y por eso el fallo vivió desde que se
     * escribió la ruta.
     */
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|\\.well-known|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|woff2?|txt|xml)$).*)",
  ],
};
