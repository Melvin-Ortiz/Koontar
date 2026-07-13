import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MetaCard } from "@/components/metas/meta-card";
import { objetivos } from "@/lib/demo-data";

export function MetasMini() {
  const destacadas = objetivos.slice(0, 3);
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold tracking-tight">Tus metas</h2>
        <Link
          href="/metas"
          className="flex items-center gap-0.5 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
        >
          Ver todas
          <ChevronRight className="size-4" />
        </Link>
      </div>
      <div className="space-y-3">
        {destacadas.map((m) => (
          <MetaCard key={m.id} meta={m} />
        ))}
      </div>
    </section>
  );
}
