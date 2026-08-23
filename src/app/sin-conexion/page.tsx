"use client";

import { useEffect, useState } from "react";
import { CloudOff, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Pantalla que el service worker sirve cuando una navegación falla por falta de
 * red (ver `fallbacks` en `src/app/sw.ts`).
 *
 * No intenta mostrar datos cacheados: Koontar no cachea nada autenticado a
 * propósito, así que la respuesta honesta es "no hay conexión", no un saldo
 * viejo que el usuario podría creer vigente. Un dato financiero desactualizado
 * presentado como actual es peor que ningún dato.
 */
export default function SinConexion() {
  const [reintentando, setReintentando] = useState(false);

  // Si la conexión vuelve sola, no obligamos al usuario a tocar nada.
  useEffect(() => {
    const alVolver = () => window.location.reload();
    window.addEventListener("online", alVolver);
    return () => window.removeEventListener("online", alVolver);
  }, []);

  const reintentar = () => {
    setReintentando(true);
    window.location.reload();
  };

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <CloudOff className="size-7" />
      </div>

      <div className="space-y-1.5">
        <h1 className="text-lg font-bold tracking-tight text-foreground">
          Sin conexión
        </h1>
        <p className="mx-auto max-w-xs text-sm text-muted-foreground">
          Koontar necesita internet para mostrarte cifras actualizadas. No te
          enseñamos saldos guardados para que nunca tomes una decisión con un
          número viejo.
        </p>
      </div>

      <Button
        onClick={reintentar}
        disabled={reintentando}
        size="sm"
        variant="outline"
        className="gap-2"
      >
        <RotateCcw className={`size-3.5 ${reintentando ? "animate-spin" : ""}`} />
        {reintentando ? "Reintentando…" : "Reintentar"}
      </Button>

      <p className="text-xs text-muted-foreground/70">
        Se recarga sola en cuanto vuelva la señal.
      </p>
    </main>
  );
}
