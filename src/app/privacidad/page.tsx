import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ShieldCheck, Lock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Política de Privacidad — Koontar",
  description: "Política de protección de datos personales de Koontar conforme a la Ley No. 172-13 de República Dominicana.",
};

export default function PrivacidadPage() {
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
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-500 border border-emerald-500/20">
            <ShieldCheck className="size-3.5" />
            <span>Protección de Datos — Ley No. 172-13 (RD)</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Política de Privacidad y Protección de Datos
          </h1>
          <p className="text-sm text-muted-foreground">
            En Koontar, la privacidad de su información financiera es nuestra máxima prioridad. Este documento establece cómo tratamos y salvaguardamos sus datos.
          </p>
        </div>

        {/* Legal Text Sections */}
        <div className="space-y-8 text-sm leading-relaxed text-foreground/90">
          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
              Cumplimiento Normativo (Ley 172-13)
            </h2>
            <p className="text-muted-foreground">
              Koontar cumple de manera estricta con las disposiciones de la <strong>Ley No. 172-13 de la República Dominicana</strong> sobre la Protección Integral de los Datos Personales asentados en archivos, registros de datos, bancos de datos u otros medios técnicos.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
              Información Recopilada
            </h2>
            <p className="text-muted-foreground">
              Recopilamos únicamente la información necesaria para brindarle el servicio de gestión financiera:
            </p>
            <ul className="list-disc pl-5 text-muted-foreground space-y-1">
              <li><strong>Datos de Identificación y Contacto:</strong> Nombre completo y dirección de correo electrónico al registrarse.</li>
              <li><strong>Datos Financieros Registrados por el Usuario:</strong> Cuentas, movimientos de ingresos y gastos, presupuestos, metas de ahorro y registro de deudas.</li>
              <li><strong>Parámetros de Preferencia:</strong> Moneda principal (ej. DOP, USD), zona horaria y configuraciones de espacio.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">3</span>
              Aislamiento de Datos por Row Level Security (RLS)
            </h2>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs text-muted-foreground space-y-2">
              <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                <Lock className="size-4" />
                Arquitectura de Seguridad Garantizada:
              </p>
              <p>
                Toda la información registrada en Koontar está aislada a nivel de motor de base de datos mediante políticas de <strong>Row Level Security (RLS)</strong> en Supabase. Cada registro está vinculado estrictamente a su ID de usuario (`user_id`) y espacio (`espacio_id`). Ningún otro usuario o tercero puede acceder a sus registros.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">4</span>
              No Venta ni Compartición de Datos
            </h2>
            <p className="text-muted-foreground">
              <strong>Koontar NO vende, ni alquila, ni comercializa sus datos personales o información financiera a terceros</strong> under ninguna circunstancia, ni para fines publicitarios ni de perfiles comerciales. Sus registros son 100% de su propiedad.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">5</span>
              Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)
            </h2>
            <p className="text-muted-foreground">
              Conforme a la Ley 172-13, usted conserva en todo momento los derechos de:
            </p>
            <ul className="list-disc pl-5 text-muted-foreground space-y-1">
              <li>Acceder a la totalidad de sus datos almacenados en su perfil de Koontar.</li>
              <li>Rectificar o modificar cualquier información incorrecta en la sección de Configuración.</li>
              <li>Solicitar la eliminación o cancelación definitiva de su cuenta y todos sus datos asociados.</li>
            </ul>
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
            <Link href="/privacidad" className="font-semibold text-foreground hover:underline">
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
