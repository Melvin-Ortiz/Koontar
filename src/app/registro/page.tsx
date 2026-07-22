"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { Wordmark } from "@/components/layout/brand";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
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
      <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex justify-center">
            <Wordmark showTagline />
          </div>
          <Card>
            <CardContent className="flex flex-col items-center gap-3 pt-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <MailCheck className="size-7" />
              </div>
              <h1 className="text-lg font-bold">Revisa tu correo</h1>
              <p className="text-sm text-muted-foreground">
                Enviamos un enlace de confirmación a{" "}
                <span className="font-semibold text-foreground">{enviadoA}</span>. Ábrelo para
                activar tu cuenta y entrar a Koontar.
              </p>
            </CardContent>
          </Card>
          <p className="text-center text-sm text-muted-foreground">
            ¿Ya confirmaste?{" "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Inicia sesión
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Wordmark showTagline />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Crea tu cuenta</CardTitle>
            <CardDescription>Empieza a controlar tus finanzas</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Field label="Nombre" hint={errors.nombre?.message}>
                <Input
                  autoComplete="name"
                  placeholder="Tu nombre"
                  {...register("nombre")}
                />
              </Field>

              <Field label="Correo" hint={errors.email?.message}>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="tu@correo.com"
                  {...register("email")}
                />
              </Field>

              <Field label="Contraseña" hint={errors.password?.message}>
                <Input
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo 6 caracteres"
                  {...register("password")}
                />
              </Field>

              <Field label="Confirmar contraseña" hint={errors.confirmarPassword?.message}>
                <Input
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  {...register("confirmarPassword")}
                />
              </Field>

              {serverError && (
                <p className="rounded-lg bg-negative/10 px-3 py-2 text-sm text-negative">
                  {serverError}
                </p>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending ? "Creando cuenta…" : "Crear cuenta"}
              </Button>

              <p className="text-[11px] text-center text-muted-foreground leading-relaxed pt-1">
                Al registrarte, aceptas nuestros{" "}
                <Link href="#" className="underline hover:text-foreground">Términos de servicio</Link>{" "}
                y{" "}
                <Link href="#" className="underline hover:text-foreground">Política de privacidad</Link>{" "}
                (Ley 172-13 sobre Protección de Datos Personal de RD).
              </p>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
