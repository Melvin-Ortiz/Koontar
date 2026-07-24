import { CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon";
import { Money } from "@/components/ui/money";
import { Badge } from "@/components/ui/badge";
import { getCuentas } from "@/lib/queries/cuentas";
import { getTarjetas } from "@/lib/queries/tarjetas";
import { getMonedasDisponibles } from "@/lib/queries/monedas";
import { sumarSaldosPorMoneda } from "@/lib/money";
import type { CodigoMoneda } from "@/lib/format";
import { CrearCuentaDialog } from "./crear-cuenta-dialog";


function iconoPorTipo(tipo: string) {
  switch (tipo) {
    case "efectivo":
      return "Banknote";
    case "billetera_digital":
      return "Smartphone";
    case "bolsillo_virtual":
      return "Shield";
    default:
      return "Landmark";
  }
}

/**
 * Cuentas — lista con datos reales de Supabase:
 * cuentas principales, bolsillos y tarjetas de crédito.
 */
function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

export default async function CuentasPage() {
  // Cuentas/tarjetas son el contenido principal: si fallan, propagan al error
  // boundary de la ruta en vez de mostrar "no tienes cuentas" ante un fallo real.
  const [cuentasDB, tarjetasDB, monedasDB] = await Promise.all([
    getCuentas(),
    getTarjetas(),
    getMonedasDisponibles().catch(() => []),
  ]);

  const principales = cuentasDB.filter((c) => !c.cuenta_padre_id);
  const bolsillos = cuentasDB.filter((c) => Boolean(c.cuenta_padre_id));

  // Liquidez incluye bolsillos (el trigger ya descuenta su saldo de la cuenta
  // padre al transferir, así que no hay doble conteo) y no asume DOP.
  const liquidez = sumarSaldosPorMoneda(cuentasDB);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Cuentas</h1>
          <p className="text-xs text-muted-foreground">
            {plural(principales.length, "cuenta", "cuentas")} ·{" "}
            {plural(tarjetasDB.length, "tarjeta", "tarjetas")} ·{" "}
            {plural(bolsillos.length, "bolsillo", "bolsillos")}
          </p>
        </div>
        <CrearCuentaDialog monedasDB={monedasDB} />
      </div>

      {/* Liquidez */}
      <section className="navy-surface rounded-2xl p-5 shadow-md">
        <p className="text-sm font-medium text-navy-muted">Liquidez total ({liquidez.moneda})</p>
        <Money monto={liquidez.total} moneda={liquidez.moneda} decimales={false} className="mt-1 block text-3xl font-extrabold" />
        {liquidez.monedasDistintas > 1 && (
          <p className="mt-1 text-[11px] text-navy-muted">
            Solo suma cuentas en {liquidez.moneda} — tienes cuentas en otras monedas.
          </p>
        )}
      </section>

      {/* Cuentas principales */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Cuentas y efectivo</h2>
        {principales.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-6 text-center text-muted-foreground">
            <div>
              <p className="text-sm font-medium">Aún no tienes cuentas</p>
              <p className="text-xs">Añade tu primera cuenta para empezar a registrar tu dinero.</p>
            </div>
            <CrearCuentaDialog monedasDB={monedasDB} />
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {principales.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <IconTile name={iconoPorTipo(c.tipo)} color={c.color ?? "chart-1"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold">{c.nombre}</p>
                    {c.moneda?.codigo_iso && c.moneda.codigo_iso !== "DOP" && (
                      <Badge variant="outline" size="sm">{c.moneda.codigo_iso}</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.alias ?? (c.tipo === "efectivo" ? "Efectivo" : "Cuenta bancaria")}
                  </p>
                </div>
                <Money
                  monto={c.saldo_actual}
                  moneda={(c.moneda?.codigo_iso as CodigoMoneda) ?? "DOP"}
                  className="shrink-0 text-sm"
                />
              </div>
            ))}
          </Card>
        )}
      </section>

      {/* Bolsillos */}
      {bolsillos.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[15px] font-bold">Bolsillos virtuales</h2>
          <Card className="divide-y divide-border p-0">
            {bolsillos.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <IconTile name="Shield" color={c.color ?? "chart-5"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.nombre}</p>
                  <p className="truncate text-xs text-muted-foreground">Bolsillo virtual</p>
                </div>
                <Money
                  monto={c.saldo_actual}
                  moneda={(c.moneda?.codigo_iso as CodigoMoneda) ?? "DOP"}
                  className="shrink-0 text-sm"
                />
              </div>
            ))}
          </Card>
        </section>
      )}

      {/* Tarjetas de crédito */}
      {tarjetasDB.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[15px] font-bold">Tarjetas de crédito</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {tarjetasDB.map((t) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <CreditCard className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{t.alias ?? t.emisor}</p>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t.alias ? t.emisor : ""} {t.red ? `${t.alias ? "· " : ""}${t.red}` : ""}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Límite:{" "}
                    <Money monto={t.limite_credito} decimales={false} className="text-xs font-semibold text-foreground" />
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
