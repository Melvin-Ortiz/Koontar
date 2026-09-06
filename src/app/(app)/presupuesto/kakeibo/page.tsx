import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { rangoDesdePreset } from "@/lib/reportes";
import { getZonaHorariaEspacio } from "@/lib/queries/espacio";
import { hoyEnZona } from "@/lib/zona-horaria";
import { getResumenKakeibo, getCategoriasKakeibo } from "@/lib/queries/kakeibo";
import { ETIQUETAS_GRUPO, PREGUNTAS_KAKEIBO } from "@/lib/kakeibo";
import { KakeiboClient } from "./kakeibo-client";

export const metadata: Metadata = { title: "Vista Kakeibo" };

/**
 * Vista Kakeibo del presupuesto (§5.2).
 *
 * Vive bajo `/presupuesto` y no como sección propia del menú porque no es un
 * módulo: es una LENTE sobre el mismo presupuesto, y la ruta lo dice. Si
 * estuviera al nivel de Presupuesto, Metas o Deudas, el usuario leería que son
 * dos presupuestos distintos — que es justo el error que la regla "un motor de
 * presupuesto, no cinco" existe para evitar.
 */
export default async function KakeiboPage() {
  const rango = rangoDesdePreset("mes-actual", hoyEnZona(await getZonaHorariaEspacio()));

  const [resumen, categorias] = await Promise.all([
    getResumenKakeibo(rango),
    getCategoriasKakeibo(),
  ]);

  if (!resumen) {
    return (
      <p className="text-sm text-muted-foreground">
        No se pudo construir la vista. Comprueba que tu espacio esté configurado.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Link
          href="/presupuesto"
          aria-label="Volver al presupuesto"
          className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Vista Kakeibo</h1>
          <p className="text-sm text-muted-foreground">
            Los mismos gastos, mirados en cuatro grupos. Del {rango.desde} al {rango.hasta}.
          </p>
        </div>
      </div>

      {/* Las cuatro preguntas: el método ES el formulario. */}
      <Card className="p-4 sm:p-5">
        <h2 className="text-[15px] font-bold">Las cuatro preguntas</h2>
        <dl className="mt-3 divide-y divide-border">
          <Pregunta texto={PREGUNTAS_KAKEIBO[0].texto}>
            <Money monto={resumen.disponible} decimales={false} className="text-base font-extrabold" />
          </Pregunta>
          <Pregunta texto={PREGUNTAS_KAKEIBO[1].texto}>
            <Money
              monto={resumen.ahorro}
              decimales={false}
              className="text-base font-extrabold text-positive"
            />
          </Pregunta>
          <Pregunta texto={PREGUNTAS_KAKEIBO[2].texto}>
            <Money monto={resumen.totalGasto} decimales={false} className="text-base font-extrabold text-negative" />
          </Pregunta>
          <Pregunta texto={PREGUNTAS_KAKEIBO[3].texto}>
            {/*
              La cuarta pregunta no tiene respuesta calculable, y fingir una
              sería traicionar el método: Kakeibo funciona porque obliga a
              PENSAR, no porque el sistema decida por el usuario. Se le devuelve
              el dato que más ayuda a responderla y se le deja responder.
            */}
            <span className="text-right text-xs text-muted-foreground">
              {resumen.grupos.find((g) => g.grupo === "opcional")?.porcentaje ?? 0}% de tu gasto es
              opcional
            </span>
          </Pregunta>
        </dl>
      </Card>

      {/* Los cuatro grupos */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-bold">Los cuatro grupos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {resumen.grupos.map((g) => (
            <Card key={g.grupo} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">{ETIQUETAS_GRUPO[g.grupo].nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {ETIQUETAS_GRUPO[g.grupo].explicacion}
                  </p>
                </div>
                <span className="tabular shrink-0 text-sm font-bold">{g.porcentaje}%</span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-3">
                <Money monto={g.total} decimales={false} className="text-lg font-extrabold" />
                <span className="shrink-0 text-xs text-muted-foreground">
                  {g.movimientos} {g.movimientos === 1 ? "movimiento" : "movimientos"}
                </span>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${Math.min(100, g.porcentaje)}%` }}
                />
              </div>
            </Card>
          ))}
        </div>
      </section>

      {resumen.faltaClasificarCultura && (
        <Card className="flex items-start gap-3 border-border/60 bg-muted/40 p-4 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            Ninguna categoría está clasificada como <strong>Cultura</strong>. El reparto inicial sale
            de tus categorías y deja ese grupo vacío a propósito: decidir qué gasto te forma es la
            parte del método que no puede hacer el sistema.
          </span>
        </Card>
      )}

      <KakeiboClient categorias={categorias} />
    </div>
  );
}

function Pregunta({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-sm text-muted-foreground">{texto}</dt>
      <dd className="shrink-0">{children}</dd>
    </div>
  );
}
