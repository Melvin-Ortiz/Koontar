import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Copyright, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Derechos de Autor — Koontar",
  description: "Aviso legal de derechos de autor y propiedad intelectual de Koontar (Ley No. 65-00 de RD).",
};

export default function DerechosDeAutorPage() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased font-sans flex flex-col">
      {/* Header Legal Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/login" className="w-40 transition-opacity hover:opacity-90">
            <Image
              src="/logo-dark.png"
              alt="Koontar"
              width={260}
              height={80}
              className="h-auto w-full object-contain dark:hidden"
              priority
            />
            <Image
              src="/logo.png"
              alt="Koontar"
              width={260}
              height={80}
              className="hidden h-auto w-full object-contain dark:block"
              priority
            />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm" className="gap-2">
                <ArrowLeft className="size-4" />
                <span>Volver</span>
              </Button>
            </Link>
            <Link href="/registro">
              <Button size="sm" className="font-bold">
                Crear cuenta
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-4xl px-6 py-12 space-y-10">
        {/* Title Badge Section */}
        <div className="space-y-4 border-b border-border pb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-500 border border-blue-500/20">
            <Copyright className="size-3.5" />
            <span>Propiedad Intelectual — Ley No. 65-00 (RD)</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Aviso de Derechos de Autor y Marcas
          </h1>
          <p className="text-sm text-muted-foreground">
            Información legal sobre los derechos de autor, marcas registradas y propiedad intelectual de la plataforma Koontar.
          </p>
        </div>

        {/* Legal Text Sections */}
        <div className="space-y-8 text-sm leading-relaxed text-foreground/90">
          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
              Titularidad de Derechos (Ley 65-00)
            </h2>
            <p className="text-muted-foreground">
              Todo el contenido, diseño de interfaz, código fuente, componentes de software, motores de cálculo financiero (amortización, KPIs, presupuestos), gráficos, isotipos y elementos de branding de <strong>Koontar</strong> están protegidos por las leyes de derecho de autor y propiedad intelectual de la República Dominicana (<strong>Ley No. 65-00 sobre Derecho de Autor</strong>) y tratados internacionales aplicables.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
              Marcas y Logotipos Oficiales
            </h2>
            <p className="text-muted-foreground">
              El nombre "<strong>Koontar</strong>", el eslogan "<em>Cada decisión cuenta</em>", así como el isotipo gráfico en azul de acción e imágenes oficiales (incluyendo `Branding/Logo_.png`), constituyen signos distintivos y marcas de su respectivo titular.
            </p>
            <p className="text-muted-foreground">
              Queda estrictamente prohibida la reproducción, copia, distribución o modificación no autorizada de estos signos distintivos para fines comerciales sin el consentimiento explícito por escrito del titular.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">3</span>
              Licencia de Uso Limitado
            </h2>
            <p className="text-muted-foreground">
              Se otorga al usuario una licencia limitada, revocable, no exclusiva y no transferible para utilizar la aplicación web Koontar exclusivamente para fines de gestión financiera personal. Esta licencia no otorga derechos sobre el código fuente ni sobre la propiedad intelectual subyacente de la plataforma.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">4</span>
              Contacto y Notificaciones de Infracción
            </h2>
            <p className="text-muted-foreground">
              Si considera que algún contenido o elemento de la plataforma infringe sus derechos de propiedad intelectual, puede comunicarse con el equipo legal de Koontar para la revisión e investigación del caso.
            </p>
          </section>
        </div>
      </main>

      {/* Footer Legal */}
      <footer className="border-t border-border bg-card py-8 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 md:flex-row">
          <p>© {new Date().getFullYear()} Koontar. Todos los derechos reservados.</p>
          <div className="flex items-center gap-6">
            <Link href="/terminos" className="hover:underline">
              Términos de servicio
            </Link>
            <Link href="/privacidad" className="hover:underline">
              Política de privacidad
            </Link>
            <Link href="/derechos-de-autor" className="font-semibold text-foreground hover:underline">
              Derechos de autor
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
