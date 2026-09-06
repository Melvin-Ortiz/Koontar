"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Loader2, AlertTriangle, Lock } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Textarea } from "@/components/ui/select";
import { reflexionParaFormulario, MAX_CARACTERES_RESPUESTA } from "@/lib/kakeibo-reflexion";
import { previsualizarCierreAction, ejecutarCierreAction, type DatosCierre } from "@/lib/queries/cierre";

const NOMBRE_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** Últimos 12 meses ya completados (excluye el mes en curso), más reciente primero. */
function mesesCerrables(): { anio: number; mes: number; etiqueta: string }[] {
  const hoy = new Date();
  const opciones: { anio: number; mes: number; etiqueta: string }[] = [];
  for (let i = 1; i <= 12; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    opciones.push({ anio: d.getFullYear(), mes: d.getMonth() + 1, etiqueta: `${NOMBRE_MES[d.getMonth()]} ${d.getFullYear()}` });
  }
  return opciones;
}

/**
 * Disparo manual del cierre mensual (§5.19): previsualiza patrimonio, KPIs y
 * advertencias de conciliación antes de confirmar. La automatización vía
 * Cron/Edge Function (§7.3.3) queda fuera de alcance -- esto es solo el botón.
 */
export function CerrarMesDialog() {
  const router = useRouter();
  const opciones = useMemo(() => mesesCerrables(), []);
  const [open, setOpen] = useState(false);
  const [seleccion, setSeleccion] = useState(opciones[0]);
  const [preview, setPreview] = useState<DatosCierre | { ok: false; error: string } | null>(null);
  const [confirmando, startConfirmar] = useTransition();
  const [errorConfirmar, setErrorConfirmar] = useState<string | null>(null);

  /**
   * El checklist Kakeibo (§5.19, paso 2).
   *
   * Vive aquí, dentro del diálogo de cierre, y no en una pantalla propia,
   * porque el método consiste en pararse a contestarlas EN ese momento: sacarlo
   * a otro sitio lo convertiría en un formulario que nadie abre.
   *
   * Se guarda por clave y no por posición: reordenar `PREGUNTAS_KAKEIBO`
   * reescribiría lo ya contestado si el índice fuera la clave.
   */
  const [reflexion, setReflexion] = useState<Record<string, string>>({});

  // Identifica la previsualización que corresponde al estado actual. Cuando
  // cambia (al abrir el diálogo o al elegir otro mes), la previsualización que
  // haya en memoria deja de ser válida.
  const peticionActual = open ? `${seleccion.anio}-${seleccion.mes}` : null;
  const [peticionCargada, setPeticionCargada] = useState<string | null>(null);

  // Ajuste durante el render, el patrón que React documenta para invalidar
  // estado cuando cambia una entrada. Antes esto vivía en el efecto como
  // `setCargandoPreview(true)` + `setErrorConfirmar(null)`, que es un `setState`
  // síncrono en el cuerpo del efecto y provoca un render en cascada.
  if (peticionCargada !== null && peticionCargada !== peticionActual) {
    setPeticionCargada(null);
    setPreview(null);
    setErrorConfirmar(null);
    // La reflexión es de UN mes. Arrastrarla al cambiar de periodo guardaría en
    // marzo lo que alguien escribió pensando en febrero.
    setReflexion({});
  }

  // `cargando` es estado DERIVADO: el diálogo está abierto y su previsualización
  // todavía no ha llegado. No hace falta almacenarlo.
  const cargandoPreview = open && preview === null;

  useEffect(() => {
    if (!peticionActual) return;
    let cancelado = false;
    previsualizarCierreAction(seleccion.anio, seleccion.mes).then((res) => {
      if (cancelado) return;
      setPreview(res);
      setPeticionCargada(peticionActual);
      // Un periodo reabierto ya puede traer respuestas: se recuperan para que
      // recerrarlo no obligue a reescribirlas ni las pierda sin avisar.
      if (res.ok) {
        const previas = reflexionParaFormulario(res.kakeiboReflexion);
        setReflexion(Object.fromEntries(previas.map((f) => [f.clave, f.respuesta])));
      }
    });
    return () => {
      cancelado = true;
    };
  }, [peticionActual, seleccion.anio, seleccion.mes]);

  function confirmar() {
    setErrorConfirmar(null);
    startConfirmar(async () => {
      const res = await ejecutarCierreAction(seleccion.anio, seleccion.mes, reflexion);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setErrorConfirmar(res.error);
      }
    });
  }

  const puedeConfirmar = preview?.ok === true;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-bold text-foreground shadow-sm transition-all hover:bg-muted/50">
        <CalendarCheck className="size-4" />
        Cerrar mes
      </SheetTrigger>
      <SheetContent
        title="Cerrar mes"
        description="Guarda una foto inmutable de tu patrimonio y KPIs para el histórico"
      >
        <div className="space-y-4 pb-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground/80">
              Periodo a cerrar
            </span>
            <select
              className="h-11 rounded-xl border border-border bg-card px-3 text-sm font-semibold"
              value={`${seleccion.anio}-${seleccion.mes}`}
              onChange={(e) => {
                const [anio, mes] = e.target.value.split("-").map(Number);
                setSeleccion(opciones.find((o) => o.anio === anio && o.mes === mes) ?? opciones[0]);
              }}
            >
              {opciones.map((o) => (
                <option key={`${o.anio}-${o.mes}`} value={`${o.anio}-${o.mes}`}>
                  {o.etiqueta}
                </option>
              ))}
            </select>
          </label>

          {cargandoPreview && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Calculando previsualización…
            </div>
          )}

          {!cargandoPreview && preview && !preview.ok && (
            <p className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              <Lock className="size-4 shrink-0 translate-y-0.5" />
              {preview.error}
            </p>
          )}

          {!cargandoPreview && preview?.ok && (
            <>
              <Card className="space-y-3 p-4">
                <p className="text-xs font-medium text-muted-foreground">Se guardará este snapshot</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-muted-foreground/70">Patrimonio neto</p>
                    <Money monto={preview.patrimonio.neto} decimales={false} className="text-lg font-extrabold" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-muted-foreground/70">Balance del mes</p>
                    <Money monto={preview.resumenMes.flujo} decimales={false} className="text-lg font-extrabold" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-muted-foreground/70">Activos</p>
                    <Money monto={preview.patrimonio.activos} decimales={false} className="text-sm font-bold text-positive" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase text-muted-foreground/70">Pasivos</p>
                    <Money monto={preview.patrimonio.pasivos} decimales={false} className="text-sm font-bold text-negative" />
                  </div>
                </div>
                {(() => {
                  const score = preview.kpis.find((k) => k.kpiCodigo === "score_salud");
                  return score ? (
                    <div className="border-t border-border pt-3">
                      <p className="text-[11px] font-semibold uppercase text-muted-foreground/70">Score de salud</p>
                      <p className="text-lg font-extrabold">{score.valor} / 100</p>
                    </div>
                  ) : null;
                })()}
              </Card>

              {/*
                §5.19 paso 2: el checklist Kakeibo, "si está activo".
                Cuatro campos opcionales — el cierre es sugerido, no forzoso, y
                el checklist también: se puede confirmar con los cuatro vacíos.
              */}
              {preview.kakeiboChecklist && (
                <Card className="space-y-3 p-4" data-checklist-kakeibo>
                  <div>
                    <p className="text-sm font-bold">Las cuatro preguntas</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Kakeibo funciona porque obliga a parar y contestarlas. Ninguna es
                      obligatoria, y podrás releerlas el mes que viene.
                    </p>
                  </div>
                  {reflexionParaFormulario(preview.kakeiboReflexion).map((p) => (
                    <label key={p.clave} className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{p.texto}</span>
                      <Textarea
                        value={reflexion[p.clave] ?? ""}
                        maxLength={MAX_CARACTERES_RESPUESTA}
                        aria-label={p.texto}
                        placeholder="Tus palabras, no un número"
                        onChange={(e) =>
                          setReflexion((r) => ({ ...r, [p.clave]: e.target.value }))
                        }
                      />
                    </label>
                  ))}
                </Card>
              )}

              {preview.advertencias.length > 0 && (
                <div className="space-y-1.5">
                  {preview.advertencias.map((a, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground border border-border/50"
                    >
                      <AlertTriangle className="size-4 shrink-0 text-primary" />
                      <span>{a}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {errorConfirmar && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-2.5 text-sm font-semibold text-destructive">
              {errorConfirmar}
            </p>
          )}

          <Button
            onClick={confirmar}
            disabled={!puedeConfirmar || confirmando}
            className="h-12 w-full gap-2 font-bold"
          >
            {confirmando ? <Loader2 className="size-4 animate-spin" /> : <CalendarCheck className="size-4" />}
            {confirmando ? "Cerrando…" : `Confirmar cierre de ${seleccion.etiqueta}`}
          </Button>
          <SheetClose className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground">
            Cancelar
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}
