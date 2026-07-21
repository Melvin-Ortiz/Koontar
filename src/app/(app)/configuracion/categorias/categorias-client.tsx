"use client";

import { useTransition, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  FolderTree,
  Tag,
  Check,
  RefreshCw,
  Sparkles,
  Layers,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { CategoriaDB } from "@/lib/queries/categorias";
import { actualizarEtiquetaCategoria } from "@/lib/queries/etiquetas";
import { sembrarCategoriasIniciales } from "@/app/(app)/configuracion/actions";

const ETIQUETAS_ESTANDAR = [
  "Fijo",
  "Semanal",
  "Ocasional",
  "Ocio",
  "Movilidad",
  "Sin etiqueta",
];

interface CategoriasClientProps {
  categoriasDB: CategoriaDB[];
  etiquetasMapInicial: Record<string, string>;
}

export function CategoriasClient({
  categoriasDB,
  etiquetasMapInicial,
}: CategoriasClientProps) {
  const [etiquetasMap, setEtiquetasMap] = useState<Record<string, string>>(
    etiquetasMapInicial
  );
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [mensajeEstado, setMensajeEstado] = useState<{
    id: string;
    texto: string;
    tipo: "ok" | "error";
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  // Organizar jerarquía: Padres (sin categoria_padre_id) y sus Hijas (subcategorías)
  const padres = categoriasDB.filter((c) => !c.categoria_padre_id);
  const hijasPorPadre = new Map<string, CategoriaDB[]>();

  categoriasDB.forEach((c) => {
    if (c.categoria_padre_id) {
      if (!hijasPorPadre.has(c.categoria_padre_id)) {
        hijasPorPadre.set(c.categoria_padre_id, []);
      }
      hijasPorPadre.get(c.categoria_padre_id)!.push(c);
    }
  });

  const handleCambiarEtiqueta = async (
    categoriaId: string,
    nuevaEtiqueta: string
  ) => {
    setGuardandoId(categoriaId);
    setMensajeEstado(null);

    const val = nuevaEtiqueta === "Sin etiqueta" ? "" : nuevaEtiqueta;

    const res = await actualizarEtiquetaCategoria(categoriaId, val);
    setGuardandoId(null);

    if (res.ok) {
      setEtiquetasMap((prev) => ({
        ...prev,
        [categoriaId]: val,
      }));
      setMensajeEstado({
        id: categoriaId,
        texto: "Etiqueta actualizada",
        tipo: "ok",
      });
      setTimeout(() => setMensajeEstado(null), 2500);
    } else {
      setMensajeEstado({
        id: categoriaId,
        texto: res.error ?? "Error al guardar",
        tipo: "error",
      });
    }
  };

  const handleSembrar = () => {
    startTransition(async () => {
      const res = await sembrarCategoriasIniciales();
      if (res.ok) {
        window.location.reload();
      } else {
        alert(res.error);
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/configuracion"
            className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Volver a Configuración"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div>
            <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
              Categorías y Etiquetas
            </h1>
            <p className="text-xs text-muted-foreground">
              Parametrización dinámica por espacio
            </p>
          </div>
        </div>

        {categoriasDB.length === 0 && (
          <Button
            size="sm"
            onClick={handleSembrar}
            disabled={isPending}
            className="gap-1.5 text-xs shadow-sm"
          >
            <Sparkles className="size-3.5" />
            {isPending ? "Sembrando..." : "Sembrar catálogo inicial"}
          </Button>
        )}
      </div>

      {/* Banner explicativo */}
      <Card className="flex items-start gap-3.5 border-primary/20 bg-primary-subtle/50 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Tag className="size-5" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-bold text-foreground">
            Asignación de Etiquetas por Categoría
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Cada subcategoría o categoría principal de tu espacio puede mapearse a una etiqueta predefinida (Fijo, Semanal, Ocasional, Ocio, Movilidad) o personalizada. Las transacciones heredarán automáticamente esta etiqueta para análisis contable.
          </p>
        </div>
      </Card>

      {/* Lista de categorías jerárquica */}
      {categoriasDB.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-12 text-center p-6 text-muted-foreground space-y-3">
          <FolderTree className="size-12 opacity-30" />
          <div>
            <p className="text-sm font-bold text-foreground">
              Tu catálogo de categorías está vacío
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Siembra las 19 categorías predeterminadas con sus subcategorías para comenzar.
            </p>
          </div>
          <Button onClick={handleSembrar} disabled={isPending} className="gap-2">
            <Sparkles className="size-4" />
            {isPending ? "Sembrando..." : "Cargar categorías iniciales"}
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {padres.map((padre) => {
            const hijas = hijasPorPadre.get(padre.id) ?? [];
            const etiquetaPadre = etiquetasMap[padre.id] ?? "";

            return (
              <Card key={padre.id} className="overflow-hidden p-0">
                {/* Cabecera de Categoría Padre */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 px-4 py-3 border-b border-border/60">
                  <div className="flex items-center gap-3 min-w-0">
                    <IconTile name={padre.icono ?? undefined} color={padre.color ?? undefined} />
                    <div>
                      <p className="text-sm font-bold truncate">{padre.nombre}</p>
                      <p className="text-[11px] font-medium text-muted-foreground capitalize">
                        {padre.tipo} · {padre.macro_categoria ?? "General"}
                      </p>
                    </div>
                  </div>

                  {/* Selector de etiqueta para el padre */}
                  <div className="flex items-center gap-2">
                    <select
                      value={etiquetaPadre || "Sin etiqueta"}
                      onChange={(e) =>
                        handleCambiarEtiqueta(padre.id, e.target.value)
                      }
                      disabled={guardandoId === padre.id}
                      className={cn(
                        "rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary",
                        etiquetaPadre && "border-primary/50 text-primary bg-primary-subtle/30"
                      )}
                    >
                      {ETIQUETAS_ESTANDAR.map((etq) => (
                        <option key={etq} value={etq}>
                          {etq}
                        </option>
                      ))}
                    </select>

                    {guardandoId === padre.id && (
                      <RefreshCw className="size-3.5 animate-spin text-muted-foreground" />
                    )}
                    {mensajeEstado?.id === padre.id && (
                      <span
                        className={cn(
                          "text-[11px] font-bold",
                          mensajeEstado.tipo === "ok" ? "text-positive" : "text-negative"
                        )}
                      >
                        {mensajeEstado.texto}
                      </span>
                    )}
                  </div>
                </div>

                {/* Subcategorías Hija */}
                {hijas.length > 0 && (
                  <div className="divide-y divide-border/40 pl-4 sm:pl-6">
                    {hijas.map((hija) => {
                      const etiquetaHija = etiquetasMap[hija.id] ?? "";

                      return (
                        <div
                          key={hija.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/20 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Layers className="size-3.5 text-muted-foreground shrink-0" />
                            <span className="text-xs font-semibold text-foreground truncate">
                              {hija.nombre}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={etiquetaHija || "Sin etiqueta"}
                              onChange={(e) =>
                                handleCambiarEtiqueta(hija.id, e.target.value)
                              }
                              disabled={guardandoId === hija.id}
                              className={cn(
                                "rounded-md border border-border/80 bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary",
                                etiquetaHija && "border-primary/50 text-primary bg-primary-subtle/30"
                              )}
                            >
                              {ETIQUETAS_ESTANDAR.map((etq) => (
                                <option key={etq} value={etq}>
                                  {etq}
                                </option>
                              ))}
                            </select>

                            {guardandoId === hija.id && (
                              <RefreshCw className="size-3 animate-spin text-muted-foreground" />
                            )}
                            {mensajeEstado?.id === hija.id && (
                              <span
                                className={cn(
                                  "text-[10px] font-bold",
                                  mensajeEstado.tipo === "ok" ? "text-positive" : "text-negative"
                                )}
                              >
                                {mensajeEstado.texto}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
