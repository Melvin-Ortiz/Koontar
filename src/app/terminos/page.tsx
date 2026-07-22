import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ShieldCheck, FileText, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Términos de Servicio — Koontar",
  description: "Términos y condiciones de uso de la plataforma financiera Koontar.",
};

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased font-sans flex flex-col">
      {/* Header Legal Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/login" className="w-40 transition-opacity hover:opacity-90">
            <Image
              src="/logo.png"
              alt="Koontar"
              width={260}
              height={80}
              className="h-auto w-full object-contain"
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
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <FileText className="size-3.5" />
            <span>Documento Legal Oficial</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Términos y Condiciones de Servicio
          </h1>
          <p className="text-sm text-muted-foreground">
            Última actualización: 21 de julio de 2026. Aplicable para todos los usuarios de la plataforma Koontar en la República Dominicana e internacional.
          </p>
        </div>

        {/* Legal Text Sections */}
        <div className="space-y-8 text-sm leading-relaxed text-foreground/90">
          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
              Aceptación de los Términos
            </h2>
            <p className="text-muted-foreground">
              Al acceder, registrarse o utilizar la plataforma <strong>Koontar</strong> (en adelante, "el Servicio"), usted acepta quedar vinculado por los presentes Términos y Condiciones. Si no está de acuerdo con alguna disposición, deberá abstenerse de utilizar la aplicación.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
              Naturaleza del Servicio
            </h2>
            <p className="text-muted-foreground">
              Koontar es una herramienta tecnológica avanzada de gestión de finanzas personales, planificación presupuestaria (modelos 50/30/20, ZBB), seguimiento de ahorro, amortización de deudas y control de rondas de SAN dominicano. 
            </p>
            <div className="rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground space-y-2">
              <p className="font-semibold text-foreground">Aviso de responsabilidad financiera:</p>
              <p>
                Koontar no es una entidad bancaria, ni una institución financiera regulada por la Superintendencia de Bancos de la República Dominicana, ni ofrece asesoría de inversión legal o fiscal formal. La información presentada en el dashboard y métricas es de carácter informativo basado en las entradas registradas por el usuario.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">3</span>
              Cuentas de Usuario y Seguridad
            </h2>
            <p className="text-muted-foreground">
              Para utilizar el Servicio, el usuario debe crear una cuenta proporcionando un correo electrónico válido y una contraseña segura. El usuario es el único responsable de mantener la confidencialidad de sus credenciales de acceso.
            </p>
            <ul className="list-disc pl-5 text-muted-foreground space-y-1">
              <li>Cada cuenta está protegida mediante Row Level Security (RLS) en la base de datos Supabase.</li>
              <li>El usuario se compromete a notificar de inmediato cualquier uso no autorizado de su cuenta.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">4</span>
              Uso Aceptable
            </h2>
            <p className="text-muted-foreground">
              Queda estrictamente prohibido utilizar Koontar para actividades ilícitas, intentos de vulneración de la infraestructura de servidor, extracción no autorizada de código fuente o ingeniería inversa.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">5</span>
              Modificaciones del Servicio
            </h2>
            <p className="text-muted-foreground">
              Nos reservamos el derecho de actualizar, modificar o discontinuar características del Servicio para mejorar la estabilidad, seguridad y funcionalidad de la plataforma. Las actualizaciones importantes se notificarán a través de la aplicación o por correo electrónico.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">6</span>
              Legislación Aplicable y Jurisdicción
            </h2>
            <p className="text-muted-foreground">
              Estos Términos se rigen e interpretan de acuerdo con las leyes de la <strong>República Dominicana</strong>. Cualquier controversia será sometida a la jurisdicción ordinaria de los tribunales correspondientes de la República Dominicana.
            </p>
          </section>
        </div>
      </main>

      {/* Footer Legal */}
      <footer className="border-t border-border bg-card py-8 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 md:flex-row">
          <p>© {new Date().getFullYear()} Koontar. Todos los derechos reservados.</p>
          <div className="flex items-center gap-6">
            <Link href="/terminos" className="font-semibold text-foreground hover:underline">
              Términos de servicio
            </Link>
            <Link href="/privacidad" className="hover:underline">
              Política de privacidad
            </Link>
            <Link href="/derechos-de-autor" className="hover:underline">
              Derechos de autor
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
