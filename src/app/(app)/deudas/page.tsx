import { CreditCard, Landmark } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { getDeudas, getDeudaIdsConPagos } from "@/lib/queries/deudas";
import { getTarjetas } from "@/lib/queries/tarjetas";
import { sumarMontos, dineroToNumericString, numericStringToDinero } from "@/lib/money";
import { CrearTarjetaDialog } from "./crear-tarjeta-dialog";
import { CrearDeudaDialog } from "./crear-deuda-dialog";
import { EditarDeudaDialog } from "./editar-deuda-dialog";
import { EditarTarjetaDialog } from "./editar-tarjeta-dialog";
import { SimuladorDialog } from "./simulador-dialog";

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/**
 * Deudas — Conectada a las tablas de deudas y tarjetas de crédito de Supabase.
 */
export default async function DeudasPage() {
  // Contenido principal de la página: si falla, propaga al error boundary de
  // la ruta en vez de mostrarse como "sin deudas" (salud financiera falsa).
  const [deudasDB, tarjetasDB, idsConPagos] = await Promise.all([
    getDeudas(),
    getTarjetas(),
    getDeudaIdsConPagos().catch(() => new Set<string>()),
  ]);

  // deudas.tipo === 'tarjeta_credito' es la MISMA deuda que ya se muestra en
  // "Tarjetas de crédito" (vía tarjetas_credito.deuda_id) -- no duplicar en
  // "Préstamos y compromisos".
  const prestamos = deudasDB.filter((d) => d.tipo !== "tarjeta_credito");
  const deudasPorTarjetaId = new Map(deudasDB.filter((d) => d.tipo === "tarjeta_credito").map((d) => [d.id, d]));

  const saldosDeuda = deudasDB.map((d) => numericStringToDinero(d.saldo_actual, "DOP"));
  const totalDeudaStr = saldosDeuda.length ? dineroToNumericString(sumarMontos(saldosDeuda)) : "0.00";

  return (
    <div className="space-y-4">
      {/* En móvil el título y las tres acciones se apilan: juntos miden 408px y
          no caben en 320px. `shrink-0` impedía que el contenedor se encogiera,
          así que su `flex-wrap` nunca llegaba a activarse y la fila desbordaba
          88px. A partir de sm vuelven a la misma línea. */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
        <div className="min-w-0">
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Deudas</h1>
          <p className="text-xs text-muted-foreground">
            {plural(tarjetasDB.length, "tarjeta", "tarjetas")} · {plural(prestamos.length, "préstamo", "préstamos")}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
          <SimuladorDialog deudasDB={deudasDB} />
          <CrearDeudaDialog />
          <CrearTarjetaDialog />
        </div>
      </div>

      {/* Resumen */}
      <Card className="p-4">
        <p className="text-xs font-medium text-muted-foreground">Deuda total acumulada</p>
        <Money monto={totalDeudaStr} decimales={false} className="mt-1 block text-xl font-extrabold sm:text-2xl text-negative" />
      </Card>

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
            {tarjetasDB.map((t) => {
              const deudaTarjeta = deudasPorTarjetaId.get(t.deuda_id);
              return (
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
                    {deudaTarjeta && (
                      <div className="shrink-0 text-right">
                        <Money monto={deudaTarjeta.saldo_actual} decimales={false} className="block text-sm font-extrabold text-negative" />
                        <p className="text-[11px] text-muted-foreground">saldo actual</p>
                      </div>
                    )}
                    <EditarTarjetaDialog tarjeta={t} />
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </section>

      {/* Préstamos */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Préstamos y compromisos</h2>
        {prestamos.length === 0 ? (
          <Card className="p-6 text-center text-muted-foreground">
            <Landmark className="mx-auto mb-2 size-8 opacity-40" />
            <p className="text-sm font-medium">No tienes préstamos activos registrados</p>
            <p className="text-xs">¡Excelente salud financiera!</p>
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {prestamos.map((d) => (
              <div key={d.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{d.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.entidad_acreedora ?? "Acreedor no especificado"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-start gap-2">
                    <div className="text-right">
                      <Money monto={d.saldo_actual} decimales={false} className="block text-sm font-extrabold text-negative" />
                      <p className="text-[11px] text-muted-foreground">saldo pendiente</p>
                    </div>
                    <EditarDeudaDialog deuda={d} tienePagos={idsConPagos.has(d.id)} />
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
