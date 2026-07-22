"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Lock, ArrowRight, ShieldCheck, TrendingUp, Sparkles, CheckCircle2 } from "lucide-react";
import { Wordmark } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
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
      {/* Columna Izquierda: Showcase Visual & Branding (Oculto en móviles muy pequeños, visible en lg) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex">
        {/* Glow & Gradient Background Effects */}
        <div className="absolute -left-20 -top-20 size-96 rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute -bottom-20 -right-20 size-96 rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b15_1px,transparent_1px),linear-gradient(to_bottom,#1e293b15_1px,transparent_1px)] bg-[size:4rem_4rem]" />

        {/* Header Branding */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-white/10 p-2 backdrop-blur-md border border-white/10 shadow-2xl">
              <Image
                src="/logo.png"
                alt="Koontar"
                width={80}
                height={80}
                className="size-full object-contain"
                priority
              />
            </div>
            <span className="text-2xl font-black tracking-tight text-white">Koontar</span>
          </div>
          <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400 border border-blue-500/20">
            v2.0 MVP Dominicano
          </span>
        </div>

        {/* Center Feature Cards / Mockup Visual */}
        <div className="relative z-10 my-auto space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-blue-300 border border-white/10 backdrop-blur-md">
            <Sparkles className="size-3.5 text-blue-400" />
            <span>Gestión Financiera Inteligente</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight lg:text-5xl">
            Toma el control absoluto de tu dinero.
          </h1>

          <p className="text-base text-slate-400 leading-relaxed">
            Plataforma financiera diseñada para la República Dominicana. Presupuestos automáticos 50/30/20, seguimiento de SAN, deudas y patrimonio en tiempo real.
          </p>

          {/* Card Mockup Interactivo de Salud Financiera */}
          <div className="relative rounded-2xl border border-white/10 bg-slate-900/60 p-5 backdrop-blur-xl shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <TrendingUp className="size-5" />
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-400">Score de Salud Financiera</div>
                  <div className="text-lg font-bold text-white">88 / 100 — Excelente</div>
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-400">
                +12 pts este mes
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl bg-white/5 p-3 border border-white/5">
                <span className="text-[11px] font-medium text-slate-400">Disponible Total</span>
                <div className="text-base font-bold text-white mt-0.5">RD$ 124,500.00</div>
              </div>
              <div className="rounded-xl bg-white/5 p-3 border border-white/5">
                <span className="text-[11px] font-medium text-slate-400">Tasa de Ahorro</span>
                <div className="text-base font-bold text-blue-400 mt-0.5">24.5% del Ingreso</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Badges */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-400" />
            <span>Encriptación de grado bancario & RLS activo</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="size-3.5 text-blue-400" />
              SAN Dominicano
            </span>
            <span className="flex items-center gap-1">
              <CheckCircle2 className="size-3.5 text-blue-400" />
              Multi-moneda
            </span>
          </div>
        </div>
      </div>

      {/* Columna Derecha: Formulario de Iniciar Sesión */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2 lg:p-12">
        <div className="w-full max-w-md space-y-8">
          {/* Header Mobile / Branding */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 p-2 shadow-sm">
              <Image
                src="/logo.png"
                alt="Koontar Logo"
                width={100}
                height={100}
                className="size-full object-contain"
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

          {/* Toggle para ir a Registro */}
          <div className="text-center pt-2">
            <p className="text-sm text-muted-foreground">
              ¿Aún no tienes una cuenta?{" "}
              <Link
                href="/registro"
                className="font-bold text-primary hover:underline transition-colors"
              >
                Crear cuenta gratis
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
