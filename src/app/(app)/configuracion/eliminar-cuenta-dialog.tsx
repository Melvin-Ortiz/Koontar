"use client";

import { useState, useTransition } from "react";
import { Trash2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { eliminarCuentaAction } from "./actions";

/**
 * Diálogo de eliminación de cuenta en dos pasos:
 * 1. Botón inicial que abre panel de confirmación
 * 2. Usuario debe escribir "ELIMINAR" para habilitar el botón destructivo
 * Cumple con derechos ARCO (Cancelación) de la Ley 172-13 RD.
 */
export function EliminarCuentaDialog() {
  const [paso, setPaso] = useState<"idle" | "confirmar">("idle");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleEliminar = () => {
    if (texto !== "ELIMINAR") {
      setError("Debes escribir ELIMINAR exactamente para confirmar.");
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await eliminarCuentaAction();
      if (result?.error) {
        setError(result.error);
        setPaso("idle");
        setTexto("");
      }
      // Si tiene éxito, la Server Action hace redirect al login
    });
  };

  if (paso === "idle") {
    return (
      <button
        type="button"
        onClick={() => setPaso("confirmar")}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-negative/5 group"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-negative/10 text-negative">
          <Trash2 className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-negative">Eliminar mi cuenta</p>
          <p className="text-xs text-muted-foreground">
            Borra permanentemente tu cuenta y todos tus datos
          </p>
        </div>
      </button>
    );
  }

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Alerta de advertencia */}
      <div className="flex items-start gap-3 rounded-xl border border-negative/30 bg-negative/5 p-3.5">
        <AlertTriangle className="size-5 shrink-0 text-negative mt-0.5" />
        <div className="space-y-1.5">
          <p className="text-sm font-bold text-negative">Esta acción es irreversible</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Se eliminarán permanentemente <strong className="text-foreground">todos tus datos</strong>:
            movimientos, cuentas, presupuestos, metas, deudas, inversiones y tu espacio financiero.
            <br className="mt-1 block" />
            <strong className="text-foreground">No hay forma de recuperar esta información.</strong>
          </p>
          <p className="text-xs text-muted-foreground">
            Esto ejerce tu derecho de Cancelación conforme a la{" "}
            <a
              href="https://indotel.gob.do/legislacion/ley-172-13/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary/80"
            >
              Ley 172-13 (RD)
            </a>
            .
          </p>
        </div>
      </div>

      {/* Campo de confirmación */}
      <div className="space-y-2">
        <label htmlFor="confirmar-eliminar" className="text-xs font-semibold text-muted-foreground">
          Escribe <span className="font-bold text-negative tracking-wider">ELIMINAR</span> para confirmar
        </label>
        <input
          id="confirmar-eliminar"
          type="text"
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setError(""); }}
          placeholder="ELIMINAR"
          autoComplete="off"
          disabled={pending}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono tracking-widest placeholder:text-muted-foreground/50 focus:border-negative/50 focus:outline-none focus:ring-1 focus:ring-negative/30 disabled:opacity-50"
        />
        {error && (
          <p className="text-xs text-negative font-medium">{error}</p>
        )}
      </div>

      {/* Botones de acción */}
      <div className="flex gap-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => { setPaso("idle"); setTexto(""); setError(""); }}
          disabled={pending}
          className="flex-1"
        >
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleEliminar}
          disabled={texto !== "ELIMINAR" || pending}
          className="flex-1 bg-negative text-white hover:bg-negative/90 disabled:opacity-40 gap-2"
        >
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Eliminando…
            </>
          ) : (
            <>
              <Trash2 className="size-4" />
              Confirmar eliminación
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
