"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  FileText,
  Loader2,
  Save,
  Scale,
  Tag,
  Wallet,
  ArrowDownRight,
  ArrowUpLeft,
  RefreshCw,
  CreditCard,
  Sliders,
  Calendar,
  Coins,
} from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { parseMontoInput, dineroToNumericString, sumarMontos } from "@/lib/money";
import { registrarMovimiento } from "@/app/(app)/transacciones/actions";
import { editarMovimientoAction, type MovimientoDB } from "@/lib/queries/movimientos";
import type { CuentaDB } from "@/lib/queries/cuentas";
import type { CategoriaDB } from "@/lib/queries/categorias";
import type { TarjetaDB } from "@/lib/queries/tarjetas";
import type { DeudaDB } from "@/lib/queries/deudas";

/* ─── Tipos ────────────────────────────────────────────────── */

export interface RegistrarSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cuentas: CuentaDB[];
  categorias: CategoriaDB[];
  tarjetas: TarjetaDB[];
  deudas: DeudaDB[];
  etiquetasMap: Record<string, string>; // { [categoria_id]: etiqueta }
  /** Si se pasa, el sheet abre en modo edición precargado con estos valores. */
  movimientoEditar?: MovimientoDB | null;
}

/* ─── Constantes estáticas de UI ───────────────────────────── */

const TIPOS = [
  {
    valor: "gasto",
    etiqueta: "Gasto",
    iconColor: "text-red-500 dark:text-red-400",
    borderColor:
      "border-red-500/30 dark:border-red-500/20 focus-within:border-red-500 focus-within:ring-red-500/10",
    textColor: "text-red-600 dark:text-red-400",
    bgColor: "bg-red-500/5 dark:bg-red-500/10",
    icon: ArrowDownRight,
    descripcion: "Registra una salida de dinero de tus cuentas",
  },
  {
    valor: "ingreso",
    etiqueta: "Ingreso",
    iconColor: "text-emerald-500 dark:text-emerald-400",
    borderColor:
      "border-emerald-500/30 dark:border-emerald-500/20 focus-within:border-emerald-500 focus-within:ring-emerald-500/10",
    textColor: "text-emerald-600 dark:text-emerald-400",
    bgColor: "bg-emerald-500/5 dark:bg-emerald-500/10",
    icon: ArrowUpLeft,
    descripcion: "Registra una entrada de dinero a tus cuentas",
  },
  {
    valor: "transferencia_interna",
    etiqueta: "Transferencia interna",
    iconColor: "text-blue-500 dark:text-blue-400",
    borderColor:
      "border-blue-500/30 dark:border-blue-500/20 focus-within:border-blue-500 focus-within:ring-blue-500/10",
    textColor: "text-blue-600 dark:text-blue-400",
    bgColor: "bg-blue-500/5 dark:bg-blue-500/10",
    icon: RefreshCw,
    descripcion: "Mueve dinero entre tus propias cuentas",
  },
  {
    valor: "pago_deuda",
    etiqueta: "Pago de deuda",
    iconColor: "text-amber-500 dark:text-amber-400",
    borderColor:
      "border-amber-500/30 dark:border-amber-500/20 focus-within:border-amber-500 focus-within:ring-amber-500/10",
    textColor: "text-amber-600 dark:text-amber-400",
    bgColor: "bg-amber-500/5 dark:bg-amber-500/10",
    icon: CreditCard,
    descripcion: "Abona o liquida el saldo de tus deudas",
  },
  {
    valor: "ajuste",
    etiqueta: "Ajuste de conciliación",
    iconColor: "text-slate-500 dark:text-slate-400",
    borderColor:
      "border-slate-500/30 dark:border-slate-500/20 focus-within:border-slate-500 focus-within:ring-slate-500/10",
    textColor: "text-slate-600 dark:text-slate-400",
    bgColor: "bg-slate-500/5 dark:bg-slate-500/10",
    icon: Sliders,
    descripcion: "Corrige saldos para conciliación",
  },
] as const;

/* ─── Sub-componentes Visuales ─────────────────────────────── */

function FL({ children, req }: { children: React.ReactNode; req?: boolean }) {
  return (
    <span className="text-xs font-bold tracking-wide uppercase text-muted-foreground/80 dark:text-muted-foreground/90">
      {children}
      {req && (
        <span className="text-negative ml-0.5" aria-hidden>
          *
        </span>
      )}
    </span>
  );
}

interface NativeSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  leading?: React.ReactNode;
  compact?: boolean;
  borderAndRingClass?: string;
  selectBgClass?: string;
  selectTextClass?: string;
}

function NativeSelect({
  leading,
  compact,
  borderAndRingClass,
  selectBgClass,
  selectTextClass,
  children,
  className,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative group", className)}>
      {leading && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 flex -translate-y-1/2 items-center transition-colors group-focus-within:text-primary">
          {leading}
        </span>
      )}
      <select
        className={cn(
          "h-11 w-full appearance-none rounded-xl border text-sm font-bold shadow-xs transition-all",
          borderAndRingClass ||
            "border-input/80 focus:border-primary focus:ring-4 focus:ring-primary/10",
          selectBgClass ||
            "bg-card/60 dark:bg-card/40 hover:bg-card/85 dark:hover:bg-card/60",
          selectTextClass || "text-foreground",
          "focus-visible:outline-none",
          leading ? "pl-10" : "pl-4",
          compact ? "pr-8" : "pr-10",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className={cn(
          "pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground/80 transition-transform group-focus-within:rotate-180",
          compact ? "right-2.5" : "right-3.5",
        )}
      />
    </div>
  );
}

function MonedaPrefix({ simbolo }: { simbolo: string }) {
  return (
    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-muted-foreground/70 dark:text-muted-foreground/80">
      {simbolo}
    </span>
  );
}

/* ─── Helpers ──────────────────────────────────────────────── */

function tipoCuentaIcon(tipo: string) {
  switch (tipo) {
    case "tarjeta":
    case "tarjeta_credito":
      return <CreditCard className="size-4 text-purple-500 dark:text-purple-400" />;
    case "efectivo":
      return <Coins className="size-4 text-emerald-500 dark:text-emerald-400" />;
    default:
      return <Wallet className="size-4 text-blue-500 dark:text-blue-400" />;
  }
}

/* ─── Componente principal ────────────────────────────────── */

/* ─── Contenedor ──────────────────────────────────────────── */

/**
 * Panel de registro/edición de movimiento.
 *
 * Solo abre el panel y decide QUÉ formulario montar. Todo el estado vive en
 * `FormularioMovimiento`, que se monta con `key`: al pasar de "nuevo" a
 * "editar el movimiento X" (o entre dos movimientos distintos), React desmonta
 * el hijo y monta otro, y los ~18 campos vuelven solos a su valor inicial.
 *
 * Antes esto lo hacía un `useEffect` con 18 `setState` que corría en cada
 * apertura — la deuda técnica que el archivo documentaba con un
 * `eslint-disable`. La diferencia no es de estilo: aquel efecto provocaba un
 * render con los datos del movimiento ANTERIOR antes de corregirse, y forzaba
 * a mantener sincronizadas a mano dos listas de 18 asignaciones (la de crear y
 * la de editar) cada vez que se añadía un campo.
 *
 * `{open && ...}` acompaña a la `key`: sin desmontar al cerrar, reabrir el
 * panel para crear un movimiento nuevo conservaría lo tecleado en el anterior.
 */
export function RegistrarSheet({
  open,
  onOpenChange,
  cuentas,
  categorias,
  tarjetas,
  deudas,
  etiquetasMap,
  movimientoEditar,
}: RegistrarSheetProps) {
  const editando = !!movimientoEditar;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={editando ? "Editar movimiento" : "Agregar movimiento"}
        description={
          editando
            ? "El tipo de movimiento no se puede cambiar -- anula este y crea uno nuevo si te equivocaste de tipo"
            : "Registra tus ingresos, gastos o transferencias"
        }
        size="lg"
      >
        {open && (
          <FormularioMovimiento
            key={movimientoEditar?.id ?? "nuevo"}
            cuentas={cuentas}
            categorias={categorias}
            tarjetas={tarjetas}
            deudas={deudas}
            etiquetasMap={etiquetasMap}
            movimientoEditar={movimientoEditar ?? null}
            onCerrar={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ─── Formulario ──────────────────────────────────────────── */

interface FormularioMovimientoProps {
  cuentas: CuentaDB[];
  categorias: CategoriaDB[];
  tarjetas: TarjetaDB[];
  deudas: DeudaDB[];
  etiquetasMap: Record<string, string>;
  movimientoEditar: MovimientoDB | null;
  onCerrar: () => void;
}

/**
 * Estado inicial de los campos, derivado del movimiento a editar (o de los
 * valores por defecto de creación).
 *
 * Se calcula UNA vez, en el inicializador perezoso de cada `useState`: el
 * componente se remonta con `key` cuando cambia el movimiento, así que no hay
 * nada que resincronizar después.
 */
function estadoInicial(
  movimientoEditar: MovimientoDB | null,
  cuentas: CuentaDB[],
  categorias: CategoriaDB[],
  tarjetas: TarjetaDB[],
  deudas: DeudaDB[],
) {
  const primeraCuenta = cuentas[0]?.id ?? "";
  const segundaCuenta = cuentas[1]?.id ?? primeraCuenta;

  if (!movimientoEditar) {
    return {
      tipo: "ingreso",
      descripcion: "",
      monto: "",
      fecha: new Date().toISOString().split("T")[0],
      notas: "",
      conciliado: false,
      esHormiga: false,
      esExtraordinario: false,
      categoriaId: "",
      subcategoriaId: "",
      cuentaOrigenId: primeraCuenta,
      cuentaDestinoId: segundaCuenta,
      pagarConTarjeta: false,
      tarjetaId: tarjetas[0]?.id ?? "",
      deudaId: deudas[0]?.id ?? "",
      montoInteres: "",
      montoCapital: "",
    };
  }

  // El movimiento guarda la hoja del árbol de categorías; la interfaz muestra
  // padre + hijo, así que hay que remontar el padre desde el catálogo.
  const cat = movimientoEditar.categoria_id
    ? categorias.find((c) => c.id === movimientoEditar.categoria_id)
    : null;
  const conTarjeta = !!movimientoEditar.tarjeta_id;

  return {
    tipo: movimientoEditar.tipo,
    descripcion: movimientoEditar.descripcion ?? "",
    monto: movimientoEditar.monto,
    fecha: movimientoEditar.fecha.slice(0, 10),
    notas: movimientoEditar.notas ?? "",
    conciliado: movimientoEditar.conciliado,
    esHormiga: movimientoEditar.es_hormiga,
    esExtraordinario: movimientoEditar.es_extraordinario,
    categoriaId: cat?.categoria_padre_id ?? movimientoEditar.categoria_id ?? "",
    subcategoriaId: cat?.categoria_padre_id ? cat.id : "",
    cuentaOrigenId: movimientoEditar.cuenta_origen_id ?? primeraCuenta,
    cuentaDestinoId: movimientoEditar.cuenta_destino_id ?? segundaCuenta,
    pagarConTarjeta: conTarjeta,
    tarjetaId: conTarjeta ? movimientoEditar.tarjeta_id! : (tarjetas[0]?.id ?? ""),
    deudaId: deudas[0]?.id ?? "",
    // El desglose interés/capital NO se precarga: `pago_deuda` no es editable
    // (`puedeEditarseTipo`), así que aquí nunca llega uno.
    montoInteres: "",
    montoCapital: "",
  };
}

function FormularioMovimiento({
  cuentas,
  categorias,
  tarjetas,
  deudas,
  etiquetasMap,
  movimientoEditar,
  onCerrar,
}: FormularioMovimientoProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const editando = !!movimientoEditar;

  const inicial = estadoInicial(movimientoEditar, cuentas, categorias, tarjetas, deudas);


  // Campos del formulario
  const [tipo, setTipo] = useState<string>(inicial.tipo);
  const [descripcion, setDescripcion] = useState(inicial.descripcion);
  const [monto, setMonto] = useState(inicial.monto);
  const [cuentaOrigenId, setCuentaOrigenId] = useState(inicial.cuentaOrigenId);
  const [cuentaDestinoId, setCuentaDestinoId] = useState(inicial.cuentaDestinoId);
  const [categoriaId, setCategoriaId] = useState(inicial.categoriaId);
  const [subcategoriaId, setSubcategoriaId] = useState(inicial.subcategoriaId);
  const [notas, setNotas] = useState(inicial.notas);
  const [conciliado, setConciliado] = useState(inicial.conciliado);
  const [esHormiga, setEsHormiga] = useState(inicial.esHormiga);
  const [esExtraordinario, setEsExtraordinario] = useState(inicial.esExtraordinario);
  const [avanzadasAbiertas, setAvanzadasAbiertas] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null,
  );

  // Gasto pagado con tarjeta (en vez de una cuenta): activa fn_movimientos_
  // actualizar_saldo_deudas_tarjeta en la BD. Pago de deuda: deuda + desglose
  // interés/capital -- monto = interés + capital (chk_movimientos_pago_deuda_split).
  const [pagarConTarjeta, setPagarConTarjeta] = useState(inicial.pagarConTarjeta);
  const [tarjetaId, setTarjetaId] = useState(inicial.tarjetaId);
  const [deudaId, setDeudaId] = useState(inicial.deudaId);
  const [montoInteres, setMontoInteres] = useState(inicial.montoInteres);
  const [montoCapital, setMontoCapital] = useState(inicial.montoCapital);

  const [fecha, setFecha] = useState(inicial.fecha);


  // Derivar categorías principales y subcategorías reales
  const categoriasPrincipales = categorias.filter((c) => !c.categoria_padre_id);
  const subcatsDeLaCat = categorias.filter(
    (c) => c.categoria_padre_id === categoriaId,
  );

  // Etiqueta derivada del mapeo configurable
  const etiqueta = etiquetasMap[subcategoriaId] ?? etiquetasMap[categoriaId] ?? "";

  const tipoActual = TIPOS.find((t) => t.valor === tipo) ?? TIPOS[0];
  const TipoIcon = tipoActual.icon;

  // La cuenta "activa" para el prefijo de moneda del monto: origen para todo
  // salvo ingreso, que solo tiene destino; si el gasto se paga con tarjeta,
  // no hay cuenta involucrada en el monto.
  const cuentaActivaId = tipo === "ingreso" ? cuentaDestinoId : cuentaOrigenId;
  const simboloMontoActivo =
    tipo === "gasto" && pagarConTarjeta
      ? "RD$"
      : cuentas.find((c) => c.id === cuentaActivaId)?.moneda?.simbolo ?? "RD$";

  function guardar() {
    if (tipo === "transferencia_interna" && cuentaOrigenId === cuentaDestinoId) {
      setFeedback({ ok: false, msg: "La cuenta origen y destino deben ser distintas." });
      return;
    }

    // Construir el input según el tipo
    const base = {
      tipo,
      descripcion: descripcion || undefined,
      notas: notas || undefined,
      fecha: fecha || undefined,
      categoriaId: subcategoriaId || categoriaId || undefined,
      conciliado,
      esHormiga,
      esExtraordinario,
    } as Record<string, unknown>;

    if (tipo === "pago_deuda") {
      // monto = interés + capital, calculado con Dinero.js -- nunca con
      // suma de floats -- para cumplir chk_movimientos_pago_deuda_split.
      let montoTotal: string;
      try {
        const interesD = parseMontoInput(montoInteres || "0", "DOP");
        const capitalD = parseMontoInput(montoCapital || "0", "DOP");
        montoTotal = dineroToNumericString(sumarMontos([interesD, capitalD]));
      } catch {
        setFeedback({ ok: false, msg: "Interés y capital deben ser montos válidos." });
        return;
      }
      if (Number(montoTotal) <= 0) {
        setFeedback({ ok: false, msg: "El pago debe tener interés y/o capital mayor a cero." });
        return;
      }
      base.monto = montoTotal;
      base.cuentaOrigenId = cuentaOrigenId;
      base.deudaId = deudaId;
      base.montoInteres = montoInteres || "0";
      base.montoCapital = montoCapital || "0";
    } else {
      try {
        parseMontoInput(monto, "DOP"); // valida formato sin pasar por Number()/parseFloat
      } catch {
        setFeedback({ ok: false, msg: "Ingresa un monto válido." });
        return;
      }
      base.monto = monto;

      if (tipo === "ingreso") {
        base.cuentaDestinoId = cuentaDestinoId;
      } else if (tipo === "gasto") {
        if (pagarConTarjeta) {
          base.tarjetaId = tarjetaId;
        } else {
          base.cuentaOrigenId = cuentaOrigenId;
        }
      } else if (tipo === "transferencia_interna") {
        base.cuentaOrigenId = cuentaOrigenId;
        base.cuentaDestinoId = cuentaDestinoId;
      } else if (tipo === "ajuste") {
        base.cuentaOrigenId = cuentaOrigenId;
      }
    }

    setFeedback(null);
    startTransition(async () => {
      const result = editando
        ? await editarMovimientoAction(movimientoEditar!.id, base)
        : await registrarMovimiento(base);
      if (result.ok) {
        onCerrar();
        router.refresh();
      } else {
        setFeedback({ ok: false, msg: result.error });
      }
    });
  }

  const sinCuentas = cuentas.length === 0;
  const sinDeudas = deudas.length === 0;
  const puedeEnviar =
    tipo === "pago_deuda"
      ? /^\d*\.?\d+$/.test(montoInteres || "0") && /^\d*\.?\d+$/.test(montoCapital || "0") && !sinDeudas
      : /^\d*\.?\d+$/.test(monto) && !sinCuentas;

  return (
        <div className="space-y-4 pb-2">
          {/* Aviso de espacio sin cuentas */}
          {sinCuentas && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              Crea una cuenta primero para poder registrar movimientos.
            </div>
          )}
          {tipo === "pago_deuda" && sinDeudas && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              No tienes deudas registradas. Crea una primero en Deudas.
            </div>
          )}

          {/* ══ SECCIÓN 1: Información principal ══════════════════ */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 p-4 shadow-sm space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase text-primary/95">
              <FileText className="size-4 shrink-0" />
              Información principal
            </h3>

            <div className="space-y-3.5">
              {/* Tipo de movimiento */}
              <div className="flex flex-col gap-1.5">
                <FL req>Tipo de movimiento</FL>
                <NativeSelect
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  disabled={editando}
                  leading={
                    <TipoIcon
                      className={cn(
                        "size-4 transition-transform duration-200 scale-110",
                        tipoActual.iconColor,
                      )}
                    />
                  }
                  borderAndRingClass={tipoActual.borderColor}
                  selectBgClass={tipoActual.bgColor}
                  selectTextClass={tipoActual.textColor}
                >
                  {TIPOS.map((t) => (
                    <option
                      key={t.valor}
                      value={t.valor}
                      className="text-foreground bg-card font-semibold"
                    >
                      {t.etiqueta}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-[11px] font-semibold text-muted-foreground/80 pl-1 italic">
                  {tipoActual.descripcion}
                </p>
              </div>

              {/* Descripción */}
              <div className="flex flex-col gap-1.5">
                <FL req>Descripción</FL>
                <Input
                  placeholder="Ej: Compra mensual, Salario, etc."
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className={cn(
                    "h-11 font-semibold bg-card/60 dark:bg-card/40 border-input/80",
                    "hover:bg-card/85 dark:hover:bg-card/60",
                    "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                  )}
                />
              </div>

              {/* Monto -- la moneda la define la cuenta elegida, no es un
                  campo aparte (evita un control que no coincida con la
                  cuenta real y nunca se envía al servidor). Para pago de
                  deuda no se pide directo: se deriva de interés + capital
                  (más abajo), como exige chk_movimientos_pago_deuda_split. */}
              {tipo !== "pago_deuda" && (
                <div className="flex flex-col gap-1.5">
                  <FL req>Monto</FL>
                  <div className="relative group">
                    <MonedaPrefix simbolo={simboloMontoActivo} />
                    <Input
                      inputMode="decimal"
                      placeholder="0.00"
                      value={monto}
                      onChange={(e) =>
                        setMonto(e.target.value.replace(/[^0-9.]/g, ""))
                      }
                      className={cn(
                        "h-11 tabular font-extrabold text-base bg-card/60 dark:bg-card/40 border-input/80",
                        "hover:bg-card/85 dark:hover:bg-card/60",
                        "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                        simboloMontoActivo === "€" ? "pl-8" : "pl-12",
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Pago de deuda: elegir la deuda + desglose interés/capital.
                  El interés es la porción que cuenta como costo financiero;
                  el capital es lo que realmente reduce el pasivo (§5.1.2). */}
              {tipo === "pago_deuda" && (
                <>
                  <div className="flex flex-col gap-1.5">
                    <FL req>Deuda</FL>
                    <NativeSelect
                      value={deudaId}
                      onChange={(e) => setDeudaId(e.target.value)}
                      leading={<CreditCard className="size-4 text-amber-500 dark:text-amber-400" />}
                      disabled={sinDeudas}
                    >
                      {sinDeudas ? (
                        <option value="">Sin deudas disponibles</option>
                      ) : (
                        deudas.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.nombre}
                          </option>
                        ))
                      )}
                    </NativeSelect>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <FL req>Interés</FL>
                      <div className="relative group">
                        <MonedaPrefix simbolo="RD$" />
                        <Input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={montoInteres}
                          onChange={(e) => setMontoInteres(e.target.value.replace(/[^0-9.]/g, ""))}
                          className="h-11 pl-12 tabular font-extrabold text-base bg-card/60 dark:bg-card/40 border-input/80"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <FL req>Capital</FL>
                      <div className="relative group">
                        <MonedaPrefix simbolo="RD$" />
                        <Input
                          inputMode="decimal"
                          placeholder="0.00"
                          value={montoCapital}
                          onChange={(e) => setMontoCapital(e.target.value.replace(/[^0-9.]/g, ""))}
                          className="h-11 pl-12 tabular font-extrabold text-base bg-card/60 dark:bg-card/40 border-input/80"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Pagado con tarjeta: solo para gasto, cuando hay tarjetas
                  registradas -- alterna entre cuenta y tarjeta como origen
                  del gasto (chk_movimientos_gasto_medio_pago exige
                  exactamente una de las dos). */}
              {tipo === "gasto" && tarjetas.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPagarConTarjeta((v) => !v)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                      pagarConTarjeta
                        ? "border-primary bg-primary text-primary-foreground scale-105"
                        : "border-input bg-card",
                    )}
                  >
                    {pagarConTarjeta && (
                      <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                    Pagado con tarjeta de crédito
                  </span>
                </button>
              )}

              {/* Tarjeta (cuando el gasto se paga con tarjeta) */}
              {tipo === "gasto" && pagarConTarjeta && (
                <div className="flex flex-col gap-1.5">
                  <FL req>Tarjeta</FL>
                  <NativeSelect
                    value={tarjetaId}
                    onChange={(e) => setTarjetaId(e.target.value)}
                    leading={<CreditCard className="size-4 text-purple-500 dark:text-purple-400" />}
                  >
                    {tarjetas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.alias ?? t.emisor}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              {/* Cuenta origen */}
              {((tipo === "gasto" && !pagarConTarjeta) ||
                tipo === "transferencia_interna" ||
                tipo === "ajuste" ||
                tipo === "pago_deuda") && (
                <div className="flex flex-col gap-1.5">
                  <FL req>
                    {tipo === "transferencia_interna"
                      ? "Cuenta origen"
                      : "Cuenta"}
                  </FL>
                  <NativeSelect
                    value={cuentaOrigenId}
                    onChange={(e) => setCuentaOrigenId(e.target.value)}
                    leading={tipoCuentaIcon(
                      cuentas.find((c) => c.id === cuentaOrigenId)?.tipo ?? "",
                    )}
                    disabled={sinCuentas}
                  >
                    {cuentas.length === 0 ? (
                      <option value="">Sin cuentas disponibles</option>
                    ) : (
                      cuentas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}{" "}
                          {c.moneda?.simbolo
                            ? `(${c.moneda.simbolo})`
                            : ""}
                        </option>
                      ))
                    )}
                  </NativeSelect>
                </div>
              )}

              {/* Cuenta destino */}
              {(tipo === "ingreso" || tipo === "transferencia_interna") && (
                <div className="flex flex-col gap-1.5">
                  <FL req>
                    {tipo === "transferencia_interna"
                      ? "Cuenta destino"
                      : "Cuenta destino"}
                  </FL>
                  <NativeSelect
                    value={cuentaDestinoId}
                    onChange={(e) => setCuentaDestinoId(e.target.value)}
                    leading={tipoCuentaIcon(
                      cuentas.find((c) => c.id === cuentaDestinoId)?.tipo ?? "",
                    )}
                    disabled={sinCuentas}
                  >
                    {cuentas.length === 0 ? (
                      <option value="">Sin cuentas disponibles</option>
                    ) : (
                      cuentas.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}{" "}
                          {c.moneda?.simbolo
                            ? `(${c.moneda.simbolo})`
                            : ""}
                        </option>
                      ))
                    )}
                  </NativeSelect>
                </div>
              )}

              {/* Categoría y Subcategoría — solo para gasto/ingreso */}
              {(tipo === "gasto" || tipo === "ingreso") && (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <FL>Categoría</FL>
                    <NativeSelect
                      value={categoriaId}
                      onChange={(e) => {
                        setCategoriaId(e.target.value);
                        setSubcategoriaId("");
                      }}
                    >
                      <option value="">(sin categoría)</option>
                      {categoriasPrincipales
                        .filter((c) =>
                          tipo === "gasto"
                            ? c.tipo === "gasto"
                            : c.tipo === "ingreso",
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}
                          </option>
                        ))}
                    </NativeSelect>
                  </div>

                  {subcatsDeLaCat.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <FL>Subcategoría</FL>
                      <NativeSelect
                        value={subcategoriaId}
                        onChange={(e) => setSubcategoriaId(e.target.value)}
                      >
                        <option value="">(ninguna)</option>
                        {subcatsDeLaCat.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nombre}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}
                </div>
              )}

              {/* Fecha + Efecto contable */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <FL req>Fecha</FL>
                  <div className="relative group">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input
                      type="date"
                      value={fecha}
                      onChange={(e) => setFecha(e.target.value)}
                      suppressHydrationWarning
                      className={cn(
                        "h-11 pl-10 font-semibold bg-card/60 dark:bg-card/40 border-input/80",
                        "hover:bg-card/85 dark:hover:bg-card/60",
                        "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                      )}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <FL>Efecto contable</FL>
                  <NativeSelect
                    defaultValue="normal"
                    compact
                    disabled
                    leading={<Scale className="size-4 text-blue-500 dark:text-blue-400" />}
                  >
                    <option value="normal">Normal (D/C)</option>
                  </NativeSelect>
                  <p className="text-[10px] font-medium leading-tight text-muted-foreground/80 pl-1">
                    Derivado de la estructura del movimiento
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* ══ SECCIÓN 2: Detalles ════════════════════════════════ */}
          <section className="rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 p-4 shadow-sm space-y-4">
            <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase text-primary/95">
              <Tag className="size-4 shrink-0" />
              Detalles adicionales
            </h3>

            <div className="space-y-3.5">
              {/* Etiqueta derivada */}
              {etiqueta && (
                <div className="flex flex-col gap-1.5">
                  <FL>Etiqueta (derivada)</FL>
                  <div className="relative group opacity-85">
                    <Tag className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      disabled
                      value={etiqueta}
                      className="h-11 pl-10 font-bold bg-muted/60 text-muted-foreground border-input/40 cursor-not-allowed"
                    />
                  </div>
                  <p className="text-[10px] font-semibold text-muted-foreground/80 pl-1">
                    Clasificación automática basada en la categoría seleccionada
                  </p>
                </div>
              )}

              {/* Notas */}
              <div className="flex flex-col gap-1.5">
                <FL>Notas y detalles</FL>
                <Textarea
                  placeholder="Ej: Pago mensual de servicios básicos..."
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  className={cn(
                    "min-h-[76px] font-medium bg-card/60 dark:bg-card/40 border-input/80 rounded-xl",
                    "hover:bg-card/85 dark:hover:bg-card/60",
                    "focus:border-primary focus:bg-card focus:ring-4 focus:ring-primary/10 focus-visible:outline-none focus-visible:ring-offset-0",
                  )}
                />
              </div>

            </div>
          </section>

          {/* ══ SECCIÓN 3: Opciones avanzadas ══════════════════════ */}
          <section className="overflow-hidden rounded-2xl border border-border/80 bg-muted/60 dark:bg-muted/20 shadow-sm">
            <button
              type="button"
              onClick={() => setAvanzadasAbiertas((a) => !a)}
              className="flex w-full items-center justify-center gap-2 px-4 py-3 text-xs font-extrabold tracking-wider uppercase text-muted-foreground transition-all hover:text-foreground active:bg-muted/10"
            >
              Opciones avanzadas
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-300",
                  avanzadasAbiertas && "rotate-180",
                )}
              />
            </button>

            {avanzadasAbiertas && (
              <div className="space-y-3 border-t border-border/80 px-4 pb-4 pt-3.5">
                {/* Gasto hormiga */}
                <button
                  type="button"
                  onClick={() => setEsHormiga((v) => !v)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                      esHormiga
                        ? "border-primary bg-primary text-primary-foreground scale-105"
                        : "border-input bg-card",
                    )}
                  >
                    {esHormiga && (
                      <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                      Gasto hormiga
                    </span>
                    <span className="text-[10px] text-muted-foreground/80">
                      Pequeño gasto frecuente que suma sin notarse
                    </span>
                  </div>
                </button>

                {/* Gasto extraordinario */}
                <button
                  type="button"
                  onClick={() => setEsExtraordinario((v) => !v)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                      esExtraordinario
                        ? "border-primary bg-primary text-primary-foreground scale-105"
                        : "border-input bg-card",
                    )}
                  >
                    {esExtraordinario && (
                      <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                      Gasto extraordinario
                    </span>
                    <span className="text-[10px] text-muted-foreground/80">
                      Fuera del presupuesto habitual
                    </span>
                  </div>
                </button>

                {/* Conciliado con banco */}
                <button
                  type="button"
                  onClick={() => setConciliado((c) => !c)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/30 dark:bg-card/10 px-3.5 py-2.5 text-left transition-all hover:bg-card/60 hover:border-border"
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md border transition-all",
                      conciliado
                        ? "border-primary bg-primary text-primary-foreground scale-105"
                        : "border-input bg-card",
                    )}
                  >
                    {conciliado && (
                      <Check className="size-3.5 text-primary-foreground" strokeWidth={3} />
                    )}
                  </span>
                  <span className="text-xs font-bold tracking-wide uppercase text-foreground/90">
                    Conciliado con banco
                  </span>
                  <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-extrabold tracking-wider uppercase text-primary">
                    Opcional
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Feedback de error */}
          {feedback && !feedback.ok && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400">
              {feedback.msg}
            </p>
          )}

          {/* ══ ACCIONES ══════════════════════════════════════════ */}
          <div className="grid grid-cols-[2fr_3fr] gap-3 pb-1 pt-2">
            <Button
              variant="outline"
              onClick={onCerrar}
              disabled={isPending}
              className="h-12 whitespace-nowrap px-4 text-xs font-extrabold tracking-wider uppercase rounded-xl border-border/80 hover:bg-muted/30"
            >
              Cancelar
            </Button>
            <Button
              disabled={!puedeEnviar || isPending}
              onClick={guardar}
              className="h-12 gap-2 whitespace-nowrap px-4 text-xs font-extrabold tracking-wider uppercase rounded-xl shadow-md hover:shadow-lg transition-all"
            >
              {isPending ? (
                <Loader2 className="size-4 shrink-0 animate-spin" />
              ) : (
                <Save className="size-4 shrink-0" />
              )}
              {isPending ? "Guardando..." : editando ? "Guardar cambios" : "Guardar movimiento"}
            </Button>
          </div>
        </div>
  );
}