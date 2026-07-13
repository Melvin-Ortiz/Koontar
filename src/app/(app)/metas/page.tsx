import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { MetaCard } from "@/components/metas/meta-card";
import { FondoEmergenciaCard } from "@/components/metas/fondo-emergencia-card";
import { objetivos } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Metas" };

export default function MetasPage() {
  const otras = objetivos.filter((o) => o.tipo !== "fondo_emergencia");
  const totalAhorrado = objetivos.reduce((s, o) => s + o.acumulado, 0);
  const totalObjetivo = objetivos.reduce((s, o) => s + o.objetivo, 0);
  const pct = Math.round((totalAhorrado / totalObjetivo) * 100);

  return (
    <div>
      <PageHeader
        titulo="Metas y objetivos"
        subtitulo="Cada aporte te acerca a lo que quieres"
      />

      {/* Resumen */}
      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Ahorrado en total</p>
            <Money monto={totalAhorrado} decimales={false} className="text-3xl" />
          </div>
          <div className="text-right">
            <p className="text-sm font-medium text-muted-foreground">De {" "}
              <Money monto={totalObjetivo} decimales={false} compacto className="text-sm font-semibold text-foreground" />{" "}
              en {objetivos.length} metas
            </p>
            <p className="tabular text-3xl font-extrabold text-primary">{pct}%</p>
          </div>
        </CardContent>
      </Card>

      <FondoEmergenciaCard />

      <h2 className="mb-3 mt-6 text-base font-bold tracking-tight">Otras metas</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {otras.map((m) => (
          <MetaCard key={m.id} meta={m} />
        ))}
      </div>
    </div>
  );
}
