"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { Lock, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { actualizarPasswordAction } from "@/app/login/actions";

export default function RestablecerPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [completado, setCompletado] = useState(false);
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== confirmarPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    startTransition(async () => {
      const res = await actualizarPasswordAction(password);
      if (res.ok) {
        setCompletado(true);
      } else {
        setError(res.error || "No se pudo actualizar la contraseña. El enlace puede haber expirado.");
      }
    });
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background p-6 font-sans antialiased">
      <div className="w-full max-w-md space-y-8 rounded-2xl border border-border bg-card p-8 shadow-lg">
        {/* Header Branding */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="w-44 mb-1">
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
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {completado ? "¡Contraseña actualizada!" : "Nueva Contraseña"}
            </h1>
            <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
              {completado
                ? "Tu contraseña ha sido restablecida exitosamente. Ya puedes acceder con tus nuevas credenciales."
                : "Crea una nueva contraseña segura para tu cuenta en Koontar."}
            </p>
          </div>
        </div>

        {completado ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <CheckCircle2 className="size-8" />
            </div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              ¡Tu contraseña se guardó correctamente!
            </p>
            <Link href="/login">
              <Button size="lg" className="w-full font-bold gap-2 mt-4">
                <span>Iniciar Sesión Ahora</span>
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Campo Nueva Contraseña */}
            <div className="space-y-1.5">
              <label htmlFor="recuperar-password" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Nueva Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
                  id="recuperar-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="w-full rounded-xl border border-input bg-background py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {/* Campo Confirmar Contraseña */}
            <div className="space-y-1.5">
              <label htmlFor="recuperar-password-confirmar" className="text-xs font-semibold text-foreground tracking-wide uppercase">
                Confirmar Contraseña
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-muted-foreground">
                  <Lock className="size-4" />
                </div>
                <input
                  id="recuperar-password-confirmar"
                  type="password"
                  value={confirmarPassword}
                  onChange={(e) => setConfirmarPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full rounded-xl border border-input bg-background py-2.5 pl-10 pr-4 text-sm text-foreground shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                {error}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full rounded-xl py-6 font-bold shadow-md transition-all gap-2 text-base"
              disabled={pending}
            >
              {pending ? "Guardando contraseña…" : "Establecer Nueva Contraseña"}
            </Button>
          </form>
        )}

        <div className="flex items-center justify-center gap-2 text-[11px] text-muted-foreground pt-2 border-t border-border">
          <ShieldCheck className="size-3.5 text-primary" />
          <span>Protegido por Supabase Auth & Ley 172-13 RD</span>
        </div>
      </div>
    </div>
  );
}
