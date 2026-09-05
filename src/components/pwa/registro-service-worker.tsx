"use client";

import { usePathname } from "next/navigation";

import { useEffect, useRef, useState } from "react";
import { ArrowUpCircle, X } from "lucide-react";

/**
 * Registra el service worker y avisa cuando hay una versión nueva esperando.
 *
 * El registro es manual (`register: false` en `next.config.ts`) porque el
 * registro automático de Serwist no deja enganchar el ciclo de actualización, y
 * sin ese enganche el usuario se queda con la versión vieja hasta que cierre
 * todas las pestañas — que en un móvil puede ser nunca.
 */
/**
 * Mismas rutas que en `prompt-instalacion.tsx`, y por el mismo motivo: durante
 * el onboarding, el login y el registro no puede flotar nada encima del botón
 * principal. El service worker SÍ se registra en esas rutas — lo que se calla
 * es el AVISO de que hay versión nueva, que puede esperar a que el usuario
 * termine de crear su cuenta.
 */
const RUTAS_SIN_FLOTANTES = ["/onboarding", "/login", "/registro"];

export function RegistroServiceWorker() {
  const pathname = usePathname();

  const [hayActualizacion, setHayActualizacion] = useState(false);
  const [descartado, setDescartado] = useState(false);
  const [esperando, setEsperando] = useState<ServiceWorker | null>(null);

  // Solo se recarga si el usuario pulsó "Actualizar". Sin este cerrojo, el
  // `clientsClaim` del SW dispara `controllerchange` ya en la PRIMERA visita
  // (cuando el SW recién instalado toma el control de la pestaña abierta) y la
  // página se recargaría sola delante de cada usuario nuevo.
  const actualizacionSolicitada = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // En desarrollo no existe /sw.js (Serwist está desactivado).
    if (process.env.NODE_ENV === "development") return;

    let registro: ServiceWorkerRegistration | undefined;

    const registrar = async () => {
      try {
        registro = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

        // Ya había una versión nueva instalada de una visita anterior.
        if (registro.waiting) {
          setEsperando(registro.waiting);
          setHayActualizacion(true);
        }

        registro.addEventListener("updatefound", () => {
          const nuevo = registro?.installing;
          if (!nuevo) return;
          nuevo.addEventListener("statechange", () => {
            // `controller` existente ⇒ es una actualización, no la primera
            // instalación. En la primera no hay nada que avisar.
            if (nuevo.state === "installed" && navigator.serviceWorker.controller) {
              setEsperando(nuevo);
              setHayActualizacion(true);
            }
          });
        });
      } catch {
        // Un SW que no registra degrada la app a web normal, que funciona.
        // No vale la pena molestar al usuario con esto.
      }
    };

    registrar();

    // El SW nuevo ya tomó el control: recargar para que la pestaña use su
    // versión. Solo aplica a una actualización que el usuario pidió.
    let recargando = false;
    const alCambiarControl = () => {
      if (!actualizacionSolicitada.current || recargando) return;
      recargando = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", alCambiarControl);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", alCambiarControl);
    };
  }, []);

  if (RUTAS_SIN_FLOTANTES.some((r) => pathname.startsWith(r))) return null;
  if (!hayActualizacion || descartado) return null;

  return (
    <div
      role="status"
      className="flotante-pwa fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+8.5rem)] z-40 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-lg md:bottom-4 md:left-auto md:right-4 md:mx-0"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <ArrowUpCircle className="size-5" />
      </div>
      <p className="min-w-0 flex-1 text-xs leading-snug text-foreground">
        Hay una versión nueva de Koontar lista.
      </p>
      <button
        onClick={() => {
          actualizacionSolicitada.current = true;
          esperando?.postMessage({ type: "SKIP_WAITING" });
        }}
        className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        Actualizar
      </button>
      {/*
        Poder cerrarlo no es un detalle: sin esta salida el aviso se quedaba en
        pantalla hasta que el usuario aceptara actualizar, y como flota sobre la
        barra inferior tapaba el botón de registrar un movimiento. Quien no
        quisiera actualizar en ese momento —a mitad de anotar un gasto, por
        ejemplo— se quedaba sin poder usar la acción principal de la app.

        Se cierra solo para esta carga: al recargar, si el service worker nuevo
        sigue esperando, el aviso vuelve. Es lo correcto, porque la
        actualización sigue pendiente.
      */}
      <button
        onClick={() => setDescartado(true)}
        aria-label="Descartar el aviso de actualización"
        className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
