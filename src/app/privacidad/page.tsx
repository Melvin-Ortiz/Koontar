import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ShieldCheck, Lock, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Política de Privacidad — Koontar",
  description:
    "Política de protección de datos personales de Koontar conforme a la Ley No. 172-13 de República Dominicana.",
};

/** Enlace a ley externa con badge de icono */
function LeyLink({
  href,
  numero,
  titulo,
  organo,
}: {
  href: string;
  numero: string;
  titulo: string;
  organo: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5 group"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
        {numero}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-foreground">{titulo}</p>
        <p className="text-xs text-muted-foreground">{organo}</p>
      </div>
      <ExternalLink className="size-4 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
    </a>
  );
}

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased font-sans flex flex-col">
      {/* Header Legal Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/login" className="w-40 transition-opacity hover:opacity-90">
            <Image
              src="/logo-dark.webp"
              alt="Koontar"
              width={260}
              height={80}
              className="h-auto w-full object-contain dark:hidden"
              priority
            />
            <Image
              src="/logo.webp"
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
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-500 border border-emerald-500/20">
            <ShieldCheck className="size-3.5" />
            <span>Protección de Datos — Ley No. 172-13 (RD)</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Política de Privacidad y Protección de Datos
          </h1>
          <p className="text-sm text-muted-foreground">
            Última actualización: 21 de julio de 2026. En Koontar, la privacidad
            de su información financiera es nuestra máxima prioridad.
          </p>
        </div>

        {/* Legal Text Sections */}
        <div className="space-y-8 text-sm leading-relaxed text-foreground/90">

          {/* Marco Regulatorio con enlaces vivos */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500 text-xs font-bold">
                ⚖
              </span>
              Marco Regulatorio Aplicable
            </h2>
            <p className="text-muted-foreground">
              Koontar opera bajo el marco legal vigente de la República Dominicana.
              A continuación, los textos oficiales de las normas que nos rigen:
            </p>
            <div className="space-y-2.5">
              <LeyLink
                href="https://indotel.gob.do/legislacion/ley-172-13/"
                numero="172"
                titulo="Ley No. 172-13 — Protección Integral de Datos Personales"
                organo="Congreso Nacional · República Dominicana"
              />
              <LeyLink
                href="https://indotel.gob.do/legislacion/ley-53-07/"
                numero="53"
                titulo="Ley No. 53-07 — Crímenes y Delitos de Alta Tecnología"
                organo="Congreso Nacional · República Dominicana (Ciberseguridad)"
              />
              <LeyLink
                href="https://indotel.gob.do/legislacion/ley-126-02/"
                numero="126"
                titulo="Ley No. 126-02 — Comercio Electrónico, Documentos y Firmas Digitales"
                organo="Congreso Nacional · República Dominicana"
              />
              <a
                href="https://supabase.com/security"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm transition-colors hover:bg-emerald-500/10 group"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 text-xs font-bold">
                  SB
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-foreground">Supabase Security & Compliance</p>
                  <p className="text-xs text-muted-foreground">
                    SOC 2 Type II · ISO 27001 · GDPR · Infraestructura de datos de Koontar
                  </p>
                </div>
                <ExternalLink className="size-4 shrink-0 text-emerald-500 group-hover:text-emerald-400 transition-colors" />
              </a>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
              Cumplimiento con la Ley 172-13
            </h2>
            <p className="text-muted-foreground">
              Koontar cumple de manera estricta con las disposiciones de la{" "}
              <a
                href="https://indotel.gob.do/legislacion/ley-172-13/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 hover:text-primary/80 font-semibold"
              >
                Ley No. 172-13 de la República Dominicana
              </a>{" "}
              sobre la Protección Integral de los Datos Personales asentados en archivos,
              registros de datos, bancos de datos u otros medios técnicos.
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
              <li>
                <strong>Datos de Identificación y Contacto:</strong> Nombre completo y dirección de correo electrónico al registrarse.
              </li>
              <li>
                <strong>Datos Financieros Registrados por el Usuario:</strong> Cuentas, movimientos de ingresos y gastos, presupuestos, metas de ahorro y registro de deudas.
              </li>
              <li>
                <strong>Parámetros de Preferencia:</strong> Moneda principal (ej. DOP, USD), zona horaria y configuraciones de espacio.
              </li>
            </ul>
            <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-xs text-muted-foreground">
              <strong className="text-foreground">Sin tracking ni publicidad:</strong> Koontar no utiliza cookies de terceros, píxeles de seguimiento, ni comparte datos con redes publicitarias. Su información no se monetiza bajo ninguna circunstancia.
            </div>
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
                Toda la información registrada en Koontar está aislada a nivel de motor de base de datos
                mediante políticas de <strong className="text-foreground">Row Level Security (RLS)</strong> en{" "}
                <a
                  href="https://supabase.com/security"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 underline underline-offset-2"
                >
                  Supabase (SOC 2 Type II)
                </a>
                . Cada registro está vinculado estrictamente a su ID de usuario y espacio.
                Ningún otro usuario o tercero puede acceder a sus registros.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">4</span>
              No Venta ni Compartición de Datos
            </h2>
            <p className="text-muted-foreground">
              <strong>Koontar NO vende, ni alquila, ni comercializa sus datos personales o información
              financiera a terceros</strong> bajo ninguna circunstancia, ni para fines publicitarios ni de
              perfiles comerciales. Sus registros son 100% de su propiedad.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">5</span>
              Derechos ARCO — Acceso, Rectificación, Cancelación y Oposición
            </h2>
            <p className="text-muted-foreground">
              Conforme a la{" "}
              <a
                href="https://indotel.gob.do/legislacion/ley-172-13/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 hover:text-primary/80"
              >
                Ley 172-13
              </a>
              , usted conserva en todo momento los siguientes derechos:
            </p>
            <ul className="list-disc pl-5 text-muted-foreground space-y-1.5">
              <li>
                <strong>Acceso:</strong> Visualice la totalidad de sus datos en cualquier pantalla de la app.
              </li>
              <li>
                <strong>Rectificación:</strong> Modifique cualquier información incorrecta directamente desde Configuración.
              </li>
              <li>
                <strong>Cancelación (Derecho al Olvido):</strong> Elimine permanentemente su cuenta y todos sus datos desde{" "}
                <Link href="/configuracion" className="text-primary underline underline-offset-2 hover:text-primary/80">
                  Configuración → Mi Cuenta → Eliminar cuenta
                </Link>
                . Esta acción es irreversible e inmediata.
              </li>
              <li>
                <strong>Oposición:</strong> En cualquier momento puede oponerse al tratamiento de sus datos contactando a nuestro equipo.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">6</span>
              Transferencias Internacionales de Datos
            </h2>
            <p className="text-muted-foreground">
              Los datos son almacenados en servidores de{" "}
              <a
                href="https://supabase.com/security"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Supabase
              </a>{" "}
              (región us-east-2, Ohio, USA), proveedor certificado bajo SOC 2 Type II e ISO 27001.
              La transferencia cumple con los estándares de seguridad internacionales compatibles con la Ley 172-13 y el GDPR europeo.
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
