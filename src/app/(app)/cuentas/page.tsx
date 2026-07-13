import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { CuentaCard } from "@/components/cuentas/cuenta-card";
import { TarjetaCard } from "@/components/cuentas/tarjeta-card";
import { cuentas, tarjetas, resumen } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Cuentas" };

export default function CuentasPage() {
  const bancarias = cuentas.filter((c) => !c.esBolsillo);
  const bolsillos = cuentas.filter((c) => c.esBolsillo);

  return (
    <div>
      <PageHeader
        titulo="Cuentas"
        subtitulo="Todo tu dinero, en un solo lugar"
        acciones={
          <Link
            href="/movimientos"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted"
          >
            <BookOpen className="size-4" />
            Libro de movimientos
          </Link>
        }
      />

      {/* Total */}
      <Card className="mb-6 brand-gradient border-0 text-primary-foreground">
        <CardContent className="flex items-center justify-between p-5 sm:p-6">
          <div>
            <p className="text-sm font-medium text-primary-foreground/80">Liquidez total (en DOP)</p>
            <Money monto={resumen.liquidezTotal} decimales={false} className="mt-1 block text-3xl sm:text-4xl" />
          </div>
          <div className="text-right text-sm text-primary-foreground/80">
            <p>{bancarias.length} cuentas</p>
            <p>{tarjetas.length} tarjetas</p>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-bold tracking-tight">Cuentas y efectivo</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {bancarias.map((c) => (
            <CuentaCard key={c.id} cuenta={c} />
          ))}
        </div>
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-base font-bold tracking-tight">Bolsillos</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {bolsillos.map((c) => (
            <CuentaCard key={c.id} cuenta={c} />
          ))}
        </div>
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-base font-bold tracking-tight">Tarjetas de crédito</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {tarjetas.map((t) => (
            <TarjetaCard key={t.id} tarjeta={t} />
          ))}
        </div>
      </section>
    </div>
  );
}
