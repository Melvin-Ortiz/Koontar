"use client";

import { useState, useRef, useCallback } from "react";
import { X, Upload, Check, Image as ImageIcon } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DynamicIcon } from "@/components/ui/icon";
import { galeriaImagenesBase } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

const FORMATOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

/**
 * Galería de imágenes para metas. Se abre como Sheet y permite:
 * - Seleccionar una imagen de la galería base (gradientes con ícono)
 * - Subir una imagen propia (jpg/png/webp, máx 2MB)
 * Devuelve el ID de la galería o el data URL de la imagen subida.
 */
export function GaleriaImagenes({
  open,
  onOpenChange,
  valorActual,
  onSeleccionar,
  imagenesUsuario,
  onAgregarImagenUsuario,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  valorActual?: string;
  onSeleccionar: (imagenId: string) => void;
  imagenesUsuario: string[];
  onAgregarImagenUsuario: (dataUrl: string) => void;
}) {
  const [tab, setTab] = useState<"galeria" | "mis">("galeria");
  const [seleccion, setSeleccion] = useState(valorActual || "");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setError("");
      const file = e.target.files?.[0];
      if (!file) return;

      if (!FORMATOS_PERMITIDOS.includes(file.type)) {
        setError("Formato no permitido. Usa JPG, PNG o WEBP.");
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setError("La imagen es muy grande. Máximo 2MB.");
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        onAgregarImagenUsuario(dataUrl);
        setSeleccion(dataUrl);
        setTab("mis");
      };
      reader.readAsDataURL(file);
      // Reset input para permitir seleccionar el mismo archivo
      e.target.value = "";
    },
    [onAgregarImagenUsuario],
  );

  const confirmar = () => {
    if (seleccion) onSeleccionar(seleccion);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="Elegir imagen" size="lg">
        <div className="space-y-4 pb-2">
          {/* Tabs */}
          <div className="flex rounded-full bg-muted p-1">
            {(["galeria", "mis"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn(
                  "flex-1 rounded-full px-3 py-2 text-sm font-semibold transition-all duration-200",
                  tab === t
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "galeria" ? "Galería" : "Mis imágenes"}
              </button>
            ))}
          </div>

          {/* Galería base */}
          {tab === "galeria" && (
            <div className="grid grid-cols-4 gap-3">
              {galeriaImagenesBase.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSeleccion(img.id)}
                  className={cn(
                    "group relative aspect-square overflow-hidden rounded-2xl bg-cover bg-center shadow-sm transition-all duration-200",
                    seleccion === img.id
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-[1.02]"
                      : "hover:scale-[1.03] hover:shadow-md",
                  )}
                  style={{
                    backgroundImage: `url(${img.url})`,
                  }}
                >
                  <div className="absolute inset-x-0 bottom-0 flex h-1/2 items-end justify-center bg-gradient-to-t from-black/60 to-transparent pb-1">
                    <span className="text-[10px] font-semibold text-white opacity-90">
                      {img.etiqueta}
                    </span>
                  </div>
                  {seleccion === img.id && (
                    <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Mis imágenes */}
          {tab === "mis" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-muted/50 px-4 py-6 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary hover:bg-primary-subtle hover:text-primary"
              >
                <Upload className="size-5" />
                Subir imagen
                <span className="text-xs font-medium opacity-70">
                  (JPG, PNG, WEBP · máx 2MB)
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {error && (
                <p className="text-sm font-semibold text-negative">{error}</p>
              )}

              {imagenesUsuario.length > 0 ? (
                <div className="grid grid-cols-3 gap-3">
                  {imagenesUsuario.map((dataUrl, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSeleccion(dataUrl)}
                      className={cn(
                        "relative aspect-square overflow-hidden rounded-2xl bg-cover bg-center shadow-sm transition-all duration-200",
                        seleccion === dataUrl
                          ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-[1.02]"
                          : "hover:scale-[1.03] hover:shadow-md",
                      )}
                      style={{ backgroundImage: `url(${dataUrl})` }}
                    >
                      {seleccion === dataUrl && (
                        <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                  <ImageIcon className="size-10 opacity-40" />
                  <p className="text-sm font-medium">
                    Aún no has subido imágenes
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Preview y confirmar */}
          <div className="flex items-center gap-3 border-t border-border pt-4">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              className="flex-1"
              onClick={confirmar}
              disabled={!seleccion}
            >
              <Check className="size-4" />
              Seleccionar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
