"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useTransition, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Lock, ArrowRight, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthHeroTrailer } from "@/components/auth/auth-hero-trailer";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { loginAction, recuperarPasswordAction } from "./actions";

function LoginFormContent() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") ?? "";
  const eliminadaParam = searchParams.get("eliminada");
  const errorParam = searchParams.get("error");

  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  // Estado para el flujo de "Olvidé mi contraseña"
  const [modoRecuperar, setModoRecuperar] = useState(false);
  const [recuperarEmail, setRecuperarEmail] = useState(emailParam);
  const [recuperarPending, startRecuperarTransition] = useTransition();
  const [recuperarError, setRecuperarError] = useState<string | null>(null);
  const [recuperarExito, setRecuperarExito] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: emailParam },
  });

  // Si cambia emailParam, actualizar campo del form
  if (emailParam && !modoRecuperar) {
    // prefill silencioso si no se ha tocado
  }

  function onSubmit(data: LoginInput) {
    setServerError(null);
    const fd = new FormData();
    fd.set("email", data.email);
    fd.set("password", data.password);
    startTransition(async () => {
      const result = await loginAction(null, fd);
      if (result?.error) setServerError(result.error);
    });
  }

  function handleSolicitarRecuperacion(e: React.FormEvent) {
    e.preventDefault();
    setRecuperarError(null);
    setRecuperarExito(false);

    if (!recuperarEmail || !recuperarEmail.includes("@")) {
      setRecuperarError("Por favor ingresa un correo electrónico válido.");
      return;
    }

    startRecuperarTransition(async () => {
      const res = await recuperarPasswordAction(recuperarEmail);
      if (res.ok) {
        setRecuperarExito(true);
      } else {
        setRecuperarError(res.error || "No se pudo enviar el correo de recuperación.");
      }
    });
  }

  return (
    <div className="w-full max-w-md space-y-8">
      {/* Header Mobile / Logo Oficial 4K+ */}
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="w-48 sm:w-56 mb-2">
          <Image
            src="/logo-dark.webp"
            alt="Koontar"
            width={4096}
            height={2730}
            className="h-auto w-full object-contain dark:hidden"
            priority
          />
          <Image
            src="/logo.webp"
            alt="Koontar"
            width={4096}
            height={2730}
            className="hidden h-auto w-full object-contain dark:block"
            priority
          />
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {modoRecuperar
              ? "Recuperar Contraseña"
              : "¡Hola de nuevo! 👋"}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {modoRecuperar
              ? "Ingresa tu correo y te enviaremos las instrucciones para restablecer tu contraseña."
              : "Ingresa tus credenciales para acceder a tu espacio financiero."}
          </p>
        </div>
      </div>

      {/* Alerta de enlace de confirmación/recuperación expirado o inválido */}
      {errorParam === "confirmacion" && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs font-medium text-destructive flex items-center gap-2">
          <span>
            El enlace expiró o ya fue utilizado. Si intentabas restablecer tu
            contraseña, solicita un nuevo correo con &quot;¿Olvidaste tu
            contraseña?&quot;.
          </span>
        </div>
      )}

      {/* Alerta de confirmación de cuenta eliminada */}
      {eliminadaParam === "1" && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>Tu cuenta y todos sus datos asociados fueron eliminados permanentemente.</span>
        </div>
      )}

      {/* VISTA 1: Modo Recuperación de Contraseña */}
      {modoRecuperar ? (
        <div className="space-y-5">
          {recuperarExito ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-3">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-500">
                <CheckCircle2 className="size-6" />
              </div>
              <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                Correo de recuperación enviado
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Hemos enviado un enlace a <strong className="text-foreground">{recuperarEmail}</strong>.
                Revisa tu bandeja de entrada o carpeta de spam para restablecer tu contraseña.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setModoRecuperar(false);
                  setRecuperarExito(false);
                  if (recuperarEmail) setValue("email", recuperarEmail);
                }}
                className="w-full font-bold gap-2 mt-2"
              >
                <ArrowLeft className="size-4" />
                <span>Volver a Iniciar Sesión</span>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSolicitarRecuperacion} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label htmlFor="login-recuperar-email" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                    <Mail className="size-4" />
                  </div>
                  <input
                    id="login-recuperar-email"
                    type="email"
                    value={recuperarEmail}
                    onChange={(e) => setRecuperarEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    required
                    className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                  />
                </div>
              </div>

              {recuperarError && (
                <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                  {recuperarError}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full rounded-xl py-6 font-bold shadow-md transition-all gap-2 text-base"
                disabled={recuperarPending}
              >
                {recuperarPending ? (
                  "Enviando correo..."
                ) : (
                  <>
                    <KeyRound className="size-4" />
                    <span>Enviar correo de recuperación</span>
                  </>
                )}
              </Button>

              <button
                type="button"
                onClick={() => setModoRecuperar(false)}
                className="flex items-center justify-center gap-1.5 w-full text-xs font-semibold text-muted-foreground hover:text-foreground py-2 transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                <span>Volver a Iniciar Sesión</span>
              </button>
            </form>
          )}
        </div>
      ) : (
        /* VISTA 2: Formulario Normal de Iniciar Sesión */
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {/* Campo Email */}
          <div className="space-y-2">
            <label htmlFor="login-email" className="text-xs font-semibold text-foreground tracking-wide uppercase">
              Correo Electrónico
            </label>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                <Mail className="size-4" />
              </div>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                {...register("email")}
              />
            </div>
            {errors.email?.message && (
              <p className="text-xs font-medium text-destructive">{errors.email.message}</p>
            )}
          </div>

          {/* Campo Contraseña */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Contraseña
              </label>
              <button
                type="button"
                onClick={() => {
                  setModoRecuperar(true);
                  setRecuperarError(null);
                  setRecuperarExito(false);
                }}
                className="text-xs font-semibold text-primary hover:underline transition-colors"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                <Lock className="size-4" />
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                {...register("password")}
              />
            </div>
            {errors.password?.message && (
              <p className="text-xs font-medium text-destructive">{errors.password.message}</p>
            )}
          </div>

          {/* Server Error Alert */}
          {serverError && (
            <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive">
              {serverError}
            </div>
          )}

          {/* Submit Button */}
          <Button
            type="submit"
            size="lg"
            className="w-full rounded-xl py-6 font-bold shadow-md transition-all hover:shadow-lg gap-2 text-base"
            disabled={pending}
          >
            {pending ? (
              "Verificando..."
            ) : (
              <>
                <span>Iniciar Sesión</span>
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>
        </form>
      )}

      {/* Toggle para ir a Registro & Enlaces Legales Reales */}
      <div className="text-center pt-2 space-y-4">
        <p className="text-sm text-muted-foreground">
          ¿Aún no tienes una cuenta?{" "}
          <Link
            href="/registro"
            className="font-bold text-primary hover:underline transition-colors"
          >
            Crear cuenta gratis
          </Link>
        </p>

        <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground border-t border-border pt-4">
          <Link href="/terminos" className="hover:text-foreground hover:underline">
            Términos
          </Link>
          <span>•</span>
          <Link href="/privacidad" className="hover:text-foreground hover:underline">
            Privacidad
          </Link>
          <span>•</span>
          <Link href="/derechos-de-autor" className="hover:text-foreground hover:underline">
            Derechos de Autor
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen w-full bg-background font-sans antialiased">
      {/* Columna Izquierda: Trailer Interactivo de Producto */}
      <AuthHeroTrailer />

      {/* Columna Derecha: Formulario de Iniciar Sesión / Recuperar */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2 lg:p-12">
        <Suspense fallback={<div className="w-full max-w-md animate-pulse py-12 text-center text-xs text-muted-foreground">Cargando…</div>}>
          <LoginFormContent />
        </Suspense>
      </div>
    </div>
  );
}
