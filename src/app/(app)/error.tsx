"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App Error Boundary Captured:", error);
  }, [error]);

  return (
    <div className="flex min-h-[400px] w-full flex-col items-center justify-center rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
      <div className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive mb-3">
        <AlertTriangle className="size-6" />
      </div>
      <h2 className="text-base font-bold tracking-tight mb-1">Algo salió mal en esta vista</h2>
      <p className="text-xs text-muted-foreground max-w-sm mb-4">
        {error.message || "Se produjo un error al cargar la información requerida."}
      </p>
      <Button onClick={() => reset()} size="sm" variant="outline" className="gap-2">
        <RotateCcw className="size-3.5" />
        Reintentar
      </Button>
    </div>
  );
}
