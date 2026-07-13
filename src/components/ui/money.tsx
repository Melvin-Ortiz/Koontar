import { cn } from "@/lib/utils";
import { formatMoney, type CodigoMoneda } from "@/lib/format";

/**
 * Cifra de dinero. Siempre tabular (columnas cuadran) y opcionalmente
 * coloreada por signo (verde entra / rojo sale) para flujos.
 */
export function Money({
  monto,
  moneda = "DOP",
  className,
  colorearSigno = false,
  signoExplicito = false,
  compacto = false,
  decimales = true,
}: {
  monto: number | string | null | undefined;
  moneda?: CodigoMoneda;
  className?: string;
  colorearSigno?: boolean;
  signoExplicito?: boolean;
  compacto?: boolean;
  decimales?: boolean;
}) {
  const valor = typeof monto === "string" ? Number(monto) : (monto ?? 0);
  const color = colorearSigno
    ? valor > 0
      ? "text-positive"
      : valor < 0
        ? "text-negative"
        : ""
    : "";

  return (
    <span className={cn("tabular font-semibold", color, className)}>
      {formatMoney(monto, moneda, { signoExplicito, compacto, decimales })}
    </span>
  );
}
