"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Registrar error para monitoreo en producción (Sentry / Log rocket)
    console.error("Global Error Captured:", error);
  }, [error]);

  return (
    <html lang="es">
      <body className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <div className="mx-auto max-w-md text-center space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-7" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Ocurrió un error inesperado</h1>
          <p className="text-sm text-muted-foreground">
            Disculpa los inconvenientes. Hemos registrado el incidente para solucionarlo a la brevedad.
          </p>
          <div className="pt-2">
            <Button onClick={() => reset()} variant="default" className="gap-2">
              <RefreshCw className="size-4" />
              Reintentar cargar página
            </Button>
          </div>
        </div>
      </body>
    </html>
  );
}
