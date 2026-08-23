"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "@/lib/queries/espacio";
import {
  movimientosACsv,
  nombreArchivoExport,
  type FilaMovimientoExportable,
} from "@/lib/exportar-csv";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Exporta los movimientos del espacio a CSV (derecho de Acceso/Portabilidad,
 * Ley 172-13 RD).
 *
 * Devuelve el texto y el nombre de archivo; la descarga la dispara el cliente
 * con un Blob. Se hace así, y no con un Route Handler que devuelva el archivo,
 * porque una Server Action ya viaja con la sesión y la RLS del usuario: no hay
 * que reimplementar la autenticación ni exponer una URL que alguien pueda
 * compartir por accidente con sus movimientos dentro.
 */
export async function exportarMovimientosCsvAction(): Promise<
  { ok: true; csv: string; nombre: string; filas: number } | { ok: false; error: string }
> {
  const supabase = await createClient();

  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "No hay un espacio activo." };

  // `monto::text` mantiene el NUMERIC como string exacto: convertirlo a número
  // aquí redondearía centavos en el archivo que el usuario se lleva.
  const { data, error } = await supabase
    .from("movimientos")
    .select(
      `fecha,tipo,descripcion,notas,conciliado,monto::text,
       categorias:categoria_id(nombre),
       origen:cuenta_origen_id(nombre),
       destino:cuenta_destino_id(nombre)`,
    )
    .eq("espacio_id", espacioId)
    .eq("estado", "activo")
    .order("fecha", { ascending: false });

  if (error) return { ok: false, error: `No se pudieron leer los movimientos: ${error.message}` };

  const { data: espacio } = await supabase
    .from("espacios")
    .select("currency_code")
    .eq("id", espacioId)
    .maybeSingle();

  const moneda = espacio?.currency_code ?? "DOP";

  type FilaCruda = {
    fecha: string;
    tipo: string;
    descripcion: string | null;
    notas: string | null;
    conciliado: boolean;
    monto: string;
    categorias: { nombre: string } | null;
    origen: { nombre: string } | null;
    destino: { nombre: string } | null;
  };

  const filas: FilaMovimientoExportable[] = ((data ?? []) as unknown as FilaCruda[]).map((m) => ({
    fecha: m.fecha,
    tipo: m.tipo,
    descripcion: m.descripcion,
    categoria: m.categorias?.nombre ?? null,
    // Un ingreso solo tiene destino y un gasto solo origen; una transferencia
    // tiene los dos y se muestran como "origen → destino".
    cuenta:
      m.origen?.nombre && m.destino?.nombre
        ? `${m.origen.nombre} → ${m.destino.nombre}`
        : (m.origen?.nombre ?? m.destino?.nombre ?? null),
    monto: m.monto,
    moneda,
    conciliado: m.conciliado,
    notas: m.notas,
  }));

  return {
    ok: true,
    csv: movimientosACsv(filas),
    nombre: nombreArchivoExport("movimientos", new Date()),
    filas: filas.length,
  };
}
