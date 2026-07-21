import { CreditCard, Landmark, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { cn } from "@/lib/utils";
import { getDeudas } from "@/lib/queries/deudas";
import { getTarjetas } from "@/lib/queries/tarjetas";
import { numericStringToDinero, sumarMontos, dineroToNumericString, ceroMonto } from "@/lib/money";

/**
 * Deudas — Conectada a las tablas de deudas y tarjetas de crédito de Supabase.
 */
export default async function DeudasPage() {
  const [deudasDB, tarjetasDB] = await Promise.all([
    getDeudas().catch(() => []),
    getTarjetas().catch(() => []),
  ]);

  const saldosDeudaD = deudasDB.map((d) => numericStringToDinero(d.saldo_actual, "DOP"));
  const totalDeudaStr = saldosDeudaD.length ? dineroToNumericString(sumarMontos(saldosDeudaD)) : "0.00";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Deudas</h1>
          <p className="text-xs text-muted-foreground">
            {tarjetasDB.length} tarjetas · {deudasDB.length} préstamos
          </p>
        </div>
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Deuda total acumulada</p>
          <Money monto={totalDeudaStr} decimales={false} className="mt-1 block text-xl font-extrabold sm:text-2xl text-negative" />
        </Card>
      </div>

      {/* Tarjetas de crédito */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Tarjetas de crédito</h2>
        {tarjetasDB.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            <CreditCard className="mx-auto mb-2 size-8 opacity-40" />
            <p className="text-sm font-medium">Sin tarjetas de crédito asociadas</p>
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {tarjetasDB.map((t) => (
              <div key={t.id} className="px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-11 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                    <CreditCard className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{t.alias ?? t.emisor}</p>
                    <p className="tabular text-xs text-muted-foreground">
                      Límite:{" "}
                      <Money monto={t.limite_credito} decimales={false} className="text-xs font-medium text-muted-foreground" />
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>

      {/* Préstamos */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Préstamos y compromisos</h2>
        {deudasDB.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            <Landmark className="mx-auto mb-2 size-8 opacity-40" />
            <p className="text-sm font-medium">No tienes deudas activas registradas</p>
            <p className="text-xs">¡Excelente salud financiera!</p>
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {deudasDB.map((d) => (
              <div key={d.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{d.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.entidad_acreedora ?? "Acreedor no especificado"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Money monto={d.saldo_actual} decimales={false} className="block text-sm font-extrabold text-negative" />
                    <p className="text-[11px] text-muted-foreground">saldo pendiente</p>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
