"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthHeroTrailer } from "@/components/auth/auth-hero-trailer";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { loginAction } from "./actions";

export default function LoginPage() {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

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

  return (
    <div className="flex min-h-screen w-full bg-background font-sans antialiased">
      {/* Columna Izquierda: Trailer Interactivo de Producto (Usa logo.png claro para fondo oscuro) */}
      <AuthHeroTrailer />

      {/* Columna Derecha: Formulario de Iniciar Sesión (Panel Claro — Usa logo-dark.png 4K+ con 'ntar' en negro) */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2 lg:p-12">
        <div className="w-full max-w-md space-y-8">
          {/* Header Mobile / Logo Oficial 4K+ con 'ntar' en negro para panel claro */}
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-48 sm:w-56 mb-2">
              <Image
                src="/logo-dark.png"
                alt="Koontar"
                width={4096}
                height={2730}
                className="h-auto w-full object-contain dark:hidden"
                priority
              />
              <Image
                src="/logo.png"
                alt="Koontar"
                width={4096}
                height={2730}
                className="hidden h-auto w-full object-contain dark:block"
                priority
              />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                ¡Hola de nuevo! 👋
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Ingresa tus credenciales para acceder a tu espacio financiero.
              </p>
            </div>
          </div>

          {/* Formulario */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            {/* Campo Email */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Correo Electrónico
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Mail className="size-4" />
                </div>
                <input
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
                <label className="text-xs font-semibold text-foreground tracking-wide uppercase">
                  Contraseña
                </label>
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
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
      </div>
    </div>
  );
}
