import { z } from "zod";

/**
 * Validación de registro de movimiento, discriminada por `tipo` para exigir en
 * el borde del cliente los mismos campos que los CHECK de `0006_movimientos.sql`
 * (ingreso→destino, gasto→origen|tarjeta, transferencia→ambos distintos, etc.).
 * Los CHECK de Postgres son el guardia final; esto da mensajes claros antes.
 *
 * Los montos viajan como string (el usuario los escribe; el borde de dinero
 * `money.ts` los convierte). Los ids son UUID reales de `cuentas`/`categorias`
 * del espacio — nunca claves inventadas.
 */

const monto = z.string().min(1, "Ingresa un monto");
const base = {
  descripcion: z.string().optional(),
  notas: z.string().optional(),
  fecha: z.string().optional(), // ISO; la Server Action usa hoy si falta
  categoriaId: z.string().uuid().optional(),
  esHormiga: z.boolean().optional(),
  esExtraordinario: z.boolean().optional(),
  conciliado: z.boolean().optional(),
};

export const movimientoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("ingreso"), monto, cuentaDestinoId: z.string().uuid(), ...base }),
  z.object({
    tipo: z.literal("gasto"),
    monto,
    cuentaOrigenId: z.string().uuid().optional(),
    tarjetaId: z.string().uuid().optional(),
    ...base,
  }),
  z.object({
    tipo: z.literal("transferencia_interna"),
    monto,
    cuentaOrigenId: z.string().uuid(),
    cuentaDestinoId: z.string().uuid(),
    ...base,
  }).refine((d) => d.cuentaOrigenId !== d.cuentaDestinoId, {
    message: "La cuenta origen y destino deben ser distintas.",
    path: ["cuentaDestinoId"],
  }),
  z.object({
    tipo: z.literal("pago_deuda"),
    monto,
    cuentaOrigenId: z.string().uuid(),
    deudaId: z.string().uuid(),
    montoInteres: monto,
    montoCapital: monto,
    ...base,
  }),
  z.object({ tipo: z.literal("ajuste"), monto, cuentaOrigenId: z.string().uuid(), ...base }),
]);

export type MovimientoInput = z.infer<typeof movimientoSchema>;
