import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { LibroMovimientos } from "@/components/movimiento/libro-movimientos";

export const metadata: Metadata = { title: "Movimientos" };

export default function MovimientosPage() {
  return (
    <div>
      <PageHeader
        titulo="Movimientos"
        subtitulo="Tu historial completo. Cambia a Modo Avanzado para ver débitos, créditos y saldo."
      />
      <LibroMovimientos />
    </div>
  );
}
