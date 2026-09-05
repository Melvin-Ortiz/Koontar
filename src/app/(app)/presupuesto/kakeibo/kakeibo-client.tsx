"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { reclasificarCategoriaKakeibo, type CategoriaKakeibo } from "@/lib/queries/kakeibo";
import { ETIQUETAS_GRUPO, GRUPOS_KAKEIBO, type GrupoKakeibo } from "@/lib/kakeibo";

/**
 * Reclasificar categorías entre los cuatro grupos.
 *
 * Es la única acción de la vista, y es la que hace el método: el reparto
 * automático desde `macro_categoria` sirve para que la pantalla no nazca vacía,
 * pero Kakeibo funciona porque alguien se para a decidir si un curso es cultura
 * o un capricho. Si el sistema lo decidiera todo, la vista sería un gráfico más.
 */
export function KakeiboClient({ categorias }: { categorias: CategoriaKakeibo[] }) {
  const [pendiente, iniciar] = useTransition();
  const [estado, setEstado] = useState<Record<string, GrupoKakeibo>>(
    Object.fromEntries(categorias.map((c) => [c.id, c.grupo])),
  );
  const [error, setError] = useState<string | null>(null);

  if (categorias.length === 0) return null;

  function cambiar(categoriaId: string, grupo: GrupoKakeibo) {
    // Optimista: el usuario va a reclasificar varias seguidas y esperar al
    // servidor en cada una convierte una revisión de dos minutos en un
    // ejercicio de paciencia.
    const anterior = estado[categoriaId];
    setEstado((prev) => ({ ...prev, [categoriaId]: grupo }));
    setError(null);

    iniciar(async () => {
      const res = await reclasificarCategoriaKakeibo(categoriaId, grupo);
      if (!res.ok) {
        // Se revierte a lo que había: dejar la pantalla mostrando un cambio que
        // no se guardó es peor que no haberlo mostrado.
        setEstado((prev) => ({ ...prev, [categoriaId]: anterior }));
        setError(res.error);
      }
    });
  }

  return (
    <section className="space-y-2.5">
      <div>
        <h2 className="text-[15px] font-bold">Clasificar tus categorías</h2>
        <p className="text-xs text-muted-foreground">
          El reparto inicial es una propuesta. Decidir en qué grupo cae cada gasto es el método.
        </p>
      </div>

      {error && (
        <p className="rounded-lg border border-negative/30 bg-negative-subtle px-3 py-2 text-xs text-negative">
          {error}
        </p>
      )}

      <Card className="divide-y divide-border p-0">
        {categorias.map((c) => (
          <div key={c.id} className="px-4 py-3">
            <p className="mb-2 truncate text-sm font-semibold">{c.nombre}</p>
            <div
              role="group"
              aria-label={`Grupo Kakeibo de ${c.nombre}`}
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
            >
              {GRUPOS_KAKEIBO.map((g) => (
                <button
                  key={g}
                  onClick={() => cambiar(c.id, g)}
                  disabled={pendiente}
                  aria-pressed={estado[c.id] === g}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60",
                    estado[c.id] === g
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted",
                  )}
                >
                  {ETIQUETAS_GRUPO[g].nombre}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Card>
    </section>
  );
}
