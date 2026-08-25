"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Lock, User, ArrowRight, MailCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthHeroTrailer } from "@/components/auth/auth-hero-trailer";
import { registroSchema, type RegistroInput } from "@/lib/validation/auth";
import { registroAction } from "./actions";

export default function RegistroPage() {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [correoExistente, setCorreoExistente] = useState<string | null>(null);
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegistroInput>({ resolver: zodResolver(registroSchema) });

  function onSubmit(data: RegistroInput) {
    setServerError(null);
    setCorreoExistente(null);
    const fd = new FormData();
    fd.set("nombre", data.nombre);
    fd.set("email", data.email);
    fd.set("password", data.password);
    fd.set("confirmarPassword", data.confirmarPassword);
    startTransition(async () => {
      const result = await registroAction(null, fd);
      if (result?.ok) {
        setEnviadoA(result.email);
      } else if (result?.error === "ALREADY_REGISTERED") {
        setCorreoExistente(result.email || data.email);
      } else if (result) {
        setServerError(result.error);
      }
    });
  }

  if (enviadoA) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="mx-auto w-48 mb-4">
            <Image
              src="/logo-dark.webp"
              alt="Koontar"
              width={4096}
              height={2730}
              className="h-auto w-full object-contain"
              priority
            />
          </div>
          <div className="rounded-2xl border border-border bg-card p-8 shadow-xl space-y-4">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
              <MailCheck className="size-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              ¡Revisa tu correo electrónico!
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Hemos enviado un enlace de activación a{" "}
              <span className="font-bold text-foreground">{enviadoA}</span>.
              Haz clic en el enlace para confirmar tu cuenta y comenzar.
            </p>
            <div className="pt-4 border-t border-border">
              <Link href="/login">
                <Button variant="outline" className="w-full rounded-xl py-5">
                  Ir al Inicio de Sesión
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-background font-sans antialiased">
      {/* Columna Izquierda: Trailer Interactivo de Producto (Usa logo.webp claro para fondo oscuro) */}
      <AuthHeroTrailer />

      {/* Columna Derecha: Formulario de Registro (Panel Claro — Usa logo-dark.webp con 'ntar' en negro) */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          {/* Header Mobile / Logo Oficial 4K+ con 'ntar' en negro para panel claro */}
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-44 sm:w-52 mb-1">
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
                Crea tu cuenta gratis
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Toma solo 30 segundos empezar
              </p>
            </div>
          </div>

          {/* Formulario */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {/* Campo Nombre */}
            <div className="space-y-1.5">
              <label htmlFor="registro-nombre" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Nombre Completo
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <User className="size-4" />
                </div>
                <input
                  id="registro-nombre"
                  type="text"
                  autoComplete="name"
                  placeholder="Ej. Juan Pérez"
                  className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                  {...register("nombre")}
                />
              </div>
              {errors.nombre?.message && (
                <p className="text-xs font-medium text-destructive">{errors.nombre.message}</p>
              )}
            </div>

            {/* Campo Email */}
            <div className="space-y-1.5">
              <label htmlFor="registro-email" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Correo Electrónico
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Mail className="size-4" />
                </div>
                <input
                  id="registro-email"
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
            <div className="space-y-1.5">
              <label htmlFor="registro-password" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
                  id="registro-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                  {...register("password")}
                />
              </div>
              {errors.password?.message && (
                <p className="text-xs font-medium text-destructive">{errors.password.message}</p>
              )}
            </div>

            {/* Campo Confirmar Contraseña */}
            <div className="space-y-1.5">
              <label htmlFor="registro-password-confirmar" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Confirmar Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
                  id="registro-password-confirmar"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-input bg-card py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder:text-muted-foreground/60"
                  {...register("confirmarPassword")}
                />
              </div>
              {errors.confirmarPassword?.message && (
                <p className="text-xs font-medium text-destructive">{errors.confirmarPassword.message}</p>
              )}
            </div>

            {/* Correo Ya Registrado Alert */}
            {correoExistente && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs font-medium space-y-2.5">
                <p className="font-bold text-amber-600 dark:text-amber-400 text-sm flex items-center gap-1.5">
                  <UserCheck className="size-4 shrink-0" />
                  <span>Este correo electrónico ya está registrado</span>
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Ya existe una cuenta en Koontar vinculada a{" "}
                  <strong className="text-foreground">{correoExistente}</strong>.
                </p>
                <div className="pt-1">
                  <Link
                    href={`/login?email=${encodeURIComponent(correoExistente)}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:bg-primary-hover transition-all w-full"
                  >
                    <span>Ir a Iniciar Sesión</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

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
              className="w-full rounded-xl py-6 font-bold shadow-md transition-all hover:shadow-lg gap-2 text-base mt-2"
              disabled={pending}
            >
              {pending ? (
                "Creando tu cuenta..."
              ) : (
                <>
                  <span>Crear Cuenta Gratis</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>

            {/* Enlaces Legales Reales */}
            <p className="text-[11px] text-center text-muted-foreground leading-relaxed pt-2">
              Al registrarte, aceptas nuestros{" "}
              <Link href="/terminos" className="underline font-semibold hover:text-foreground">Términos de servicio</Link>
              , nuestra{" "}
              <Link href="/privacidad" className="underline font-semibold hover:text-foreground">Política de privacidad</Link>{" "}
              y reconoces nuestros{" "}
              <Link href="/derechos-de-autor" className="underline font-semibold hover:text-foreground">Derechos de autor</Link>{" "}
              (Ley 172-13 sobre Protección de Datos de RD).
            </p>
          </form>

          {/* Toggle para ir a Login */}
          <div className="text-center pt-2">
            <p className="text-sm text-muted-foreground">
              ¿Ya tienes una cuenta?{" "}
              <Link
                href="/login"
                className="font-bold text-primary hover:underline transition-colors"
              >
                Iniciar sesión
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
