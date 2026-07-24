"use client";

import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronDown,
  FolderTree,
  Tag,
  Check,
  RefreshCw,
  Sparkles,
  Layers,
  Pencil,
  Archive,
  ArchiveRestore,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { CategoriaDB } from "@/lib/queries/categorias";
import { actualizarEtiquetaCategoria } from "@/lib/queries/etiquetas";
import { sembrarCategoriasIniciales } from "@/app/(app)/configuracion/actions";
import { NuevaCategoriaDialog } from "./nueva-categoria-dialog";
import { renombrarCategoriaAction, archivarCategoriaAction, reactivarCategoriaAction } from "./actions";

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
  const router = useRouter();
  const [etiquetasMap, setEtiquetasMap] = useState<Record<string, string>>(
    etiquetasMapInicial
  );
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [mensajeEstado, setMensajeEstado] = useState<{
    id: string;
    texto: string;
    tipo: "ok" | "error";
  } | null>(null);
  const [renombrando, setRenombrando] = useState<{ id: string; valor: string } | null>(null);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [mostrarArchivadas, setMostrarArchivadas] = useState(false);

  const [isPending, startTransition] = useTransition();

  const activas = categoriasDB.filter((c) => c.estado !== "archivado");
  const archivadas = categoriasDB.filter((c) => c.estado === "archivado");

  // Organizar jerarquía: Padres (sin categoria_padre_id) y sus Hijas (subcategorías)
  const padres = activas.filter((c) => !c.categoria_padre_id);
  const hijasPorPadre = new Map<string, CategoriaDB[]>();

  activas.forEach((c) => {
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

  async function handleGuardarRenombrar() {
    if (!renombrando) return;
    if (!renombrando.valor.trim()) {
      setRenombrando(null);
      return;
    }
    setProcesandoId(renombrando.id);
    const res = await renombrarCategoriaAction({ id: renombrando.id, nombre: renombrando.valor });
    setProcesandoId(null);
    setRenombrando(null);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    router.refresh();
  }

  async function handleArchivar(id: string, nombre: string) {
    if (!confirm(`¿Archivar "${nombre}"? Los movimientos que ya la usan siguen siendo legibles; solo deja de ofrecerse para movimientos nuevos.`)) {
      return;
    }
    setProcesandoId(id);
    const res = await archivarCategoriaAction(id);
    setProcesandoId(null);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    router.refresh();
  }

  async function handleReactivar(id: string) {
    setProcesandoId(id);
    const res = await reactivarCategoriaAction(id);
    setProcesandoId(null);
    if (!res.ok) {
      alert(res.error);
      return;
    }
    router.refresh();
  }

  function NombreEditable({ cat, tamano = "sm" }: { cat: CategoriaDB; tamano?: "sm" | "xs" }) {
    if (renombrando?.id === cat.id) {
      return (
        <div className="flex items-center gap-1">
          <input
            autoFocus
            value={renombrando.valor}
            onChange={(e) => setRenombrando({ id: cat.id, valor: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleGuardarRenombrar();
              if (e.key === "Escape") setRenombrando(null);
            }}
            className={cn(
              "rounded-md border border-primary/50 bg-card px-1.5 py-0.5 font-semibold text-foreground focus:outline-none",
              tamano === "sm" ? "text-sm" : "text-xs",
            )}
          />
          <button
            type="button"
            onClick={handleGuardarRenombrar}
            disabled={procesandoId === cat.id}
            aria-label="Guardar nombre"
            className="text-positive hover:opacity-70"
          >
            <Check className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRenombrando(null)}
            aria-label="Cancelar"
            className="text-muted-foreground hover:opacity-70"
          >
            <X className="size-3.5" />
          </button>
        </div>
      );
    }
    return (
      <span className={cn("truncate font-bold", tamano === "sm" ? "text-sm" : "text-xs font-semibold")}>
        {cat.nombre}
      </span>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/configuracion"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Volver a Configuración"
          >
            <ChevronLeft className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
              Categorías y Etiquetas
            </h1>
            <p className="text-xs text-muted-foreground">
              Parametrización dinámica por espacio
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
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
          {categoriasDB.length > 0 && <NuevaCategoriaDialog />}
        </div>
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
            Cada subcategoría o categoría principal de tu espacio puede mapearse a una etiqueta predefinida (Fijo, Semanal, Ocasional, Ocio, Movilidad). Las transacciones heredarán automáticamente esta etiqueta para análisis contable.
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
                    <div className="min-w-0">
                      <NombreEditable cat={padre} tamano="sm" />
                      <p className="text-[11px] font-medium text-muted-foreground capitalize">
                        {padre.tipo} · {padre.macro_categoria ?? "General"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Selector de etiqueta para el padre */}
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

                    <NuevaCategoriaDialog padre={{ id: padre.id, nombre: padre.nombre }} variante="icono" />

                    <button
                      type="button"
                      onClick={() => setRenombrando({ id: padre.id, valor: padre.nombre })}
                      aria-label={`Renombrar ${padre.nombre}`}
                      disabled={procesandoId === padre.id}
                      className="flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleArchivar(padre.id, padre.nombre)}
                      aria-label={`Archivar ${padre.nombre}`}
                      disabled={procesandoId === padre.id}
                      className="flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Archive className="size-3.5" />
                    </button>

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
                            <NombreEditable cat={hija} tamano="xs" />
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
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

                            <button
                              type="button"
                              onClick={() => setRenombrando({ id: hija.id, valor: hija.nombre })}
                              aria-label={`Renombrar ${hija.nombre}`}
                              disabled={procesandoId === hija.id}
                              className="flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <Pencil className="size-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleArchivar(hija.id, hija.nombre)}
                              aria-label={`Archivar ${hija.nombre}`}
                              disabled={procesandoId === hija.id}
                              className="flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Archive className="size-3" />
                            </button>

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

      {/* Archivadas -- nada se pierde en silencio, siempre reversible */}
      {archivadas.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setMostrarArchivadas((v) => !v)}
            className="flex items-center gap-1.5 px-1 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={cn("size-3.5 transition-transform", mostrarArchivadas && "rotate-180")} />
            Archivadas ({archivadas.length})
          </button>
          {mostrarArchivadas && (
            <Card className="divide-y divide-border/40 p-0">
              {archivadas.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {c.categoria_padre_id && <Layers className="size-3.5 text-muted-foreground shrink-0" />}
                    <span className="truncate text-xs font-semibold text-muted-foreground line-through">
                      {c.nombre}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReactivar(c.id)}
                    disabled={procesandoId === c.id}
                    className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold text-foreground transition-colors hover:bg-muted"
                  >
                    <ArchiveRestore className="size-3.5" />
                    Reactivar
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
