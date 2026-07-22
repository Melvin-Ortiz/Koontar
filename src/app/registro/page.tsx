"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Lock, User, ArrowRight, ShieldCheck, MailCheck, CheckCircle2, PiggyBank, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { registroSchema, type RegistroInput } from "@/lib/validation/auth";
import { registroAction } from "./actions";

export default function RegistroPage() {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegistroInput>({ resolver: zodResolver(registroSchema) });

  function onSubmit(data: RegistroInput) {
    setServerError(null);
    const fd = new FormData();
    fd.set("nombre", data.nombre);
    fd.set("email", data.email);
    fd.set("password", data.password);
    fd.set("confirmarPassword", data.confirmarPassword);
    startTransition(async () => {
      const result = await registroAction(null, fd);
      if (result?.ok) setEnviadoA(result.email);
      else if (result) setServerError(result.error);
    });
  }

  if (enviadoA) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm">
            <Image
              src="/logo.png"
              alt="Koontar"
              width={100}
              height={100}
              className="size-full object-contain"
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
      {/* Columna Izquierda: Showcase Visual & Branding (Visible en lg) */}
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
          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 border border-emerald-500/20">
            Registro 100% Gratis
          </span>
        </div>

        {/* Center Feature Cards */}
        <div className="relative z-10 my-auto space-y-6 max-w-lg">
          <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight lg:text-5xl">
            Comienza tu viaje hacia la libertad financiera.
          </h1>

          <p className="text-base text-slate-400 leading-relaxed">
            Únete a la nueva era del control de dinero personal en República Dominicana. Configuración guiada en 2 minutos.
          </p>

          {/* Feature Grid */}
          <div className="grid grid-cols-1 gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-xl">
              <div className="flex size-10 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400 shrink-0">
                <PiggyBank className="size-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Reglas 50/30/20 Automáticas</h4>
                <p className="text-xs text-slate-400">Presupuestos inteligentes que se adaptan a tus ingresos quincenales.</p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-xl">
              <div className="flex size-10 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 shrink-0">
                <Target className="size-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">Metas y SAN Dominicano</h4>
                <p className="text-xs text-slate-400">Gestiona tus rondas de SAN y proyecta tus metas de ahorro sin sorpresas.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Badges */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 border-t border-white/10 pt-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-400" />
            <span>Protección de Datos conforme a la Ley 172-13 RD</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="size-3.5 text-blue-400" />
              Sin tarjeta requerida
            </span>
          </div>
        </div>
      </div>

      {/* Columna Derecha: Formulario de Registro */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2 lg:p-12">
        <div className="w-full max-w-md space-y-6">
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
              <label className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Nombre Completo
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <User className="size-4" />
                </div>
                <input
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
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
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
              <label className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Confirmar Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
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

            {/* Nota Legal */}
            <p className="text-[11px] text-center text-muted-foreground leading-relaxed pt-2">
              Al registrarte, aceptas nuestros{" "}
              <Link href="#" className="underline font-semibold hover:text-foreground">Términos de servicio</Link>{" "}
              y{" "}
              <Link href="#" className="underline font-semibold hover:text-foreground">Política de privacidad</Link>{" "}
              (Ley 172-13 sobre Protección de Datos Personal de RD).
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
