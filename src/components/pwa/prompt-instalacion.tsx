"use client";

import { usePathname } from "next/navigation";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

/**
 * Invitación a instalar Koontar en la pantalla de inicio.
 *
 * Hay que resolver dos mundos incompatibles:
 *   · Android/Chrome dispara `beforeinstallprompt` y permite abrir el diálogo
 *     nativo. Se intercepta el evento para elegir NOSOTROS el momento, en vez
 *     de dejar que el navegador lo entierre en un menú.
 *   · iOS/Safari no implementa `beforeinstallprompt` y nunca lo hará. La única
 *     vía es que el usuario use Compartir → "Añadir a inicio", así que ahí lo
 *     que se muestra son instrucciones, no un botón.
 *
 * Nunca aparece si la app ya está instalada, y un descarte se respeta 30 días:
 * insistir en cada visita es la forma más rápida de que el usuario aprenda a
 * ignorar todo lo que salga de la parte inferior de la pantalla.
 */

interface EventoInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const CLAVE_DESCARTE = "koontar:instalacion-descartada";
const DIAS_DE_SILENCIO = 30;

function fueDescartadoHacePoco() {
  try {
    const guardado = localStorage.getItem(CLAVE_DESCARTE);
    if (!guardado) return false;
    const transcurrido = Date.now() - Number(guardado);
    return transcurrido < DIAS_DE_SILENCIO * 24 * 60 * 60 * 1000;
  } catch {
    // Safari en modo privado lanza al tocar localStorage.
    return false;
  }
}

function yaEstaInstalada() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS marca las apps instaladas con esta propiedad no estándar.
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

function esIOS() {
  if (typeof navigator === "undefined") return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // iPadOS 13+ se identifica como Mac; se distingue por el táctil.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * Rutas donde los flotantes de PWA NO deben aparecer.
 *
 * El onboarding es un flujo de sesenta segundos que el usuario está
 * atravesando por primera vez. Interrumpirlo con "instala la app" es pedirle
 * que se comprometa con algo que todavía no ha visto — y en una pantalla de
 * 375 px el aviso flota justo encima del botón principal y lo tapa.
 *
 * Lo destapó Playwright: cuatro pruebas del wizard morían a los 180 s con el
 * aviso interceptando el clic de "Comenzar". La prueba tenía razón: si un
 * robot no puede pulsar ese botón, un pulgar tampoco.
 *
 * `/login` y `/registro` van por lo mismo: nadie instala una app en la que
 * aún no ha entrado.
 */
const RUTAS_SIN_FLOTANTES = ["/onboarding", "/login", "/registro"];

function enRutaSinFlotantes(pathname: string): boolean {
  return RUTAS_SIN_FLOTANTES.some((r) => pathname.startsWith(r));
}

export function PromptInstalacion() {
  const pathname = usePathname();

  const [evento, setEvento] = useState<EventoInstalacion | null>(null);
  const [mostrarIOS, setMostrarIOS] = useState(false);

  useEffect(() => {
    if (yaEstaInstalada() || fueDescartadoHacePoco()) return;

    if (esIOS()) {
      // Sin evento que esperar: se muestra tras un respiro para no chocar con
      // el primer render.
      const t = setTimeout(() => setMostrarIOS(true), 3000);
      return () => clearTimeout(t);
    }

    const alPoderInstalar = (e: Event) => {
      e.preventDefault(); // impide el mini-infobar de Chrome
      setEvento(e as EventoInstalacion);
    };
    window.addEventListener("beforeinstallprompt", alPoderInstalar);

    const alInstalar = () => {
      setEvento(null);
      setMostrarIOS(false);
    };
    window.addEventListener("appinstalled", alInstalar);

    return () => {
      window.removeEventListener("beforeinstallprompt", alPoderInstalar);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  const descartar = () => {
    try {
      localStorage.setItem(CLAVE_DESCARTE, String(Date.now()));
    } catch {
      /* modo privado: se aceptará volver a preguntar */
    }
    setEvento(null);
    setMostrarIOS(false);
  };

  const instalar = async () => {
    if (!evento) return;
    await evento.prompt();
    await evento.userChoice;
    // El evento solo se puede usar una vez, se acepte o no.
    setEvento(null);
  };

  if (enRutaSinFlotantes(pathname)) return null;
  if (!evento && !mostrarIOS) return null;

  return (
    <div
      role="dialog"
      aria-label="Instalar Koontar"
      className="flotante-pwa fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+8.5rem)] z-40 mx-auto max-w-sm rounded-2xl border border-border bg-card p-3 shadow-lg md:bottom-4 md:left-auto md:right-4 md:mx-0"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Download className="size-5" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-foreground">
            Instala Koontar en tu teléfono
          </p>

          {mostrarIOS ? (
            // Todo el texto es inline y puede partirse en cualquier punto. Un
            // `inline-flex` alrededor de "Añadir a inicio" lo volvía
            // indivisible y le fijaba un ancho mínimo mayor que la tarjeta,
            // desbordándola 4px.
            <p className="mt-1 text-xs leading-snug text-muted-foreground">
              Toca <Share className="inline size-3.5 align-text-bottom" aria-label="Compartir" /> y
              luego{" "}
              <SquarePlus className="inline size-3.5 align-text-bottom" aria-hidden />{" "}
              <span className="font-medium text-foreground">Añadir a inicio</span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              Ábrela como una app, sin barra de navegador.
            </p>
          )}

          {!mostrarIOS && (
            <button
              onClick={instalar}
              className="mt-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Instalar
            </button>
          )}
        </div>

        <button
          onClick={descartar}
          aria-label="Ahora no"
          // Sin margen negativo: `-m-1` sacaba el botón 4px del contenedor
          // interno y la auditoría de modales lo contaba como desbordamiento.
          // Los 4px de alineación no valen un falso positivo permanente.
          className="shrink-0 rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
