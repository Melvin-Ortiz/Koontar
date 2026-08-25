"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { guardarSuscripcionPush, eliminarSuscripcionPush } from "@/lib/queries/alertas";

/**
 * Interruptor de notificaciones en el teléfono (Web Push).
 *
 * ── Por qué NO se pide el permiso al cargar ──────────────────────────────
 *
 * Un `Notification.requestPermission()` disparado al entrar es la forma más
 * rápida de que el usuario pulse "Bloquear" — y ese bloqueo es permanente:
 * el navegador no vuelve a preguntar nunca, y recuperarlo exige que el usuario
 * entre en la configuración del sitio. Por eso el permiso se pide SOLO tras un
 * gesto explícito sobre este botón.
 */

/**
 * La clave pública VAPID llega como base64url y `subscribe` la quiere en bytes.
 *
 * Devuelve `ArrayBuffer` y no `Uint8Array`: los tipos recientes del DOM ya no
 * aceptan `Uint8Array<ArrayBufferLike>` donde esperan un `BufferSource`.
 */
function base64UrlABytes(base64: string): ArrayBuffer {
  const normalizado = base64.replace(/-/g, "+").replace(/_/g, "/");
  const relleno = normalizado.padEnd(
    normalizado.length + ((4 - (normalizado.length % 4)) % 4),
    "=",
  );
  const binario = atob(relleno);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes.buffer;
}

type Estado = "comprobando" | "no-soportado" | "bloqueado" | "inactivo" | "activo" | "trabajando";

export function ActivarPush() {
  const [estado, setEstado] = useState<Estado>("comprobando");
  const [error, setError] = useState<string | null>(null);

  const clavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    let vigente = true;

    (async () => {
      // iOS solo admite push si la PWA está INSTALADA en la pantalla de inicio.
      // En Safari sin instalar, `PushManager` no existe y hay que decirlo, no
      // mostrar un botón que no hará nada.
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (vigente) setEstado("no-soportado");
        return;
      }

      if (Notification.permission === "denied") {
        if (vigente) setEstado("bloqueado");
        return;
      }

      const registro = await navigator.serviceWorker.ready;
      const suscripcion = await registro.pushManager.getSubscription();
      if (vigente) setEstado(suscripcion ? "activo" : "inactivo");
    })().catch(() => {
      if (vigente) setEstado("no-soportado");
    });

    return () => {
      vigente = false;
    };
  }, []);

  async function activar() {
    setError(null);

    if (!clavePublica) {
      setError(
        "Faltan las claves de notificación. Ejecuta `node scripts/generar-vapid.mjs` y añade NEXT_PUBLIC_VAPID_PUBLIC_KEY.",
      );
      return;
    }

    setEstado("trabajando");

    const permiso = await Notification.requestPermission();
    if (permiso !== "granted") {
      setEstado(permiso === "denied" ? "bloqueado" : "inactivo");
      return;
    }

    try {
      const registro = await navigator.serviceWorker.ready;
      const suscripcion = await registro.pushManager.subscribe({
        // Obligatorio en Chrome: sin esto solo se permitirían mensajes que
        // muestren una notificación visible... que es justo lo que hacemos,
        // pero el navegador exige declararlo igualmente.
        userVisibleOnly: true,
        applicationServerKey: base64UrlABytes(clavePublica),
      });

      const json = suscripcion.toJSON() as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };

      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("El navegador no devolvió una suscripción completa.");
      }

      const res = await guardarSuscripcionPush({
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        userAgent: navigator.userAgent,
      });

      if (!res.ok) {
        // Se deshace la suscripción del navegador: dejarla viva sin fila en la
        // base significaría un dispositivo al que nadie enviará nunca nada,
        // pero que el usuario cree activo.
        await suscripcion.unsubscribe();
        setError(res.error);
        setEstado("inactivo");
        return;
      }

      setEstado("activo");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo activar.");
      setEstado("inactivo");
    }
  }

  async function desactivar() {
    setEstado("trabajando");
    try {
      const registro = await navigator.serviceWorker.ready;
      const suscripcion = await registro.pushManager.getSubscription();
      if (suscripcion) {
        await eliminarSuscripcionPush(suscripcion.endpoint);
        await suscripcion.unsubscribe();
      }
      setEstado("inactivo");
    } catch {
      setEstado("activo");
    }
  }

  if (estado === "comprobando") return null;

  if (estado === "no-soportado") {
    return (
      <p className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-[11px] leading-snug text-muted-foreground">
        Este navegador no admite notificaciones. En iPhone hay que instalar
        Koontar en la pantalla de inicio primero.
      </p>
    );
  }

  if (estado === "bloqueado") {
    return (
      <p className="rounded-xl border border-caution/30 bg-caution/10 px-3.5 py-2.5 text-[11px] leading-snug text-caution">
        Bloqueaste las notificaciones para Koontar. Para reactivarlas hay que
        permitirlas desde la configuración del sitio en tu navegador.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={estado === "activo" ? desactivar : activar}
        disabled={estado === "trabajando"}
        className={
          estado === "activo"
            ? "flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-bold transition-colors hover:bg-muted/50 disabled:opacity-60"
            : "flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-60"
        }
      >
        {estado === "trabajando" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : estado === "activo" ? (
          <BellOff className="size-4" />
        ) : (
          <Bell className="size-4" />
        )}
        {estado === "activo"
          ? "Desactivar notificaciones en este dispositivo"
          : "Activar notificaciones en este dispositivo"}
      </button>

      {error && (
        <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2 text-[11px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
