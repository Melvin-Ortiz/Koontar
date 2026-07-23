"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEspacioId } from "./espacio";
import { getCategorias, type CategoriaDB } from "./categorias";
import { getMetas } from "./metas";
import { getResumenMes } from "./resumen";
import { getCuentaPrincipalId } from "./cuentas";
import { crearPresupuestoMensual, guardarPresupuestoReglaAction } from "./presupuesto";
import { registrarAporteAction } from "./metas";
import {
  numericStringToDinero,
  dineroToNumericString,
  restarMontos,
  sumarMontos,
  ceroMonto,
} from "@/lib/money";
import {
  generarBorrador,
  type CategoriaConHistorial,
  type MetaFondeable,
  type PorcentajesPlantilla,
} from "@/lib/presupuesto-plantillas";

const MONEDA = "DOP" as const;

// ── Plantillas porcentuales ──────────────────────────────────────────────

export interface PlantillaPorcentualDB {
  id: string;
  nombre: string;
  porcentajes: PorcentajesPlantilla;
}

function lineasAPorcentajes(lineas: { macro_categoria: string; porcentaje: string }[]): PorcentajesPlantilla {
  const obj: PorcentajesPlantilla = { necesidad: 0, deseo: 0, ahorro_deuda: 0 };
  for (const l of lineas) {
    if (l.macro_categoria === "necesidad" || l.macro_categoria === "deseo" || l.macro_categoria === "ahorro_deuda") {
      obj[l.macro_categoria] = Number(l.porcentaje);
    }
  }
  return obj;
}

/** Plantillas porcentuales globales (5.2.7): 50/30/20, 70/20/10, 80/20 (simplificado). */
export async function getPlantillasPorcentualesGlobales(): Promise<PlantillaPorcentualDB[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plantillas_porcentuales")
    .select("id,nombre,lineas:plantilla_porcentual_lineas(macro_categoria,porcentaje::text)")
    .is("espacio_id", null)
    .eq("estado", "activo");

  if (error) throw new Error(`getPlantillasPorcentualesGlobales: ${error.message}`);

  return ((data ?? []) as unknown as { id: string; nombre: string; lineas: { macro_categoria: string; porcentaje: string }[] }[]).map(
    (p) => ({ id: p.id, nombre: p.nombre, porcentajes: lineasAPorcentajes(p.lineas) }),
  );
}

/**
 * Crea una plantilla porcentual personalizada del espacio (5.2.7: "los
 * porcentajes son editables"). Debe sumar 100 -- se valida aquí, no solo en
 * la UI, porque esta acción también puede llamarse fuera del formulario.
 */
export async function crearPlantillaPersonalizada(
  porcentajes: PorcentajesPlantilla,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const suma = porcentajes.necesidad + porcentajes.deseo + porcentajes.ahorro_deuda;
  if (suma !== 100) {
    return { ok: false, error: `Los porcentajes deben sumar 100 (actual: ${suma}).` };
  }

  const { data: plantilla, error: ePlantilla } = await supabase
    .from("plantillas_porcentuales")
    .insert({ nombre: "Personalizada", espacio_id: espacioId })
    .select("id")
    .single();

  if (ePlantilla || !plantilla) {
    return { ok: false, error: ePlantilla?.message ?? "No se pudo crear la plantilla." };
  }

  const filas = [
    { plantilla_id: plantilla.id, macro_categoria: "necesidad", porcentaje: porcentajes.necesidad, orden: 1 },
    { plantilla_id: plantilla.id, macro_categoria: "deseo", porcentaje: porcentajes.deseo, orden: 2 },
    { plantilla_id: plantilla.id, macro_categoria: "ahorro_deuda", porcentaje: porcentajes.ahorro_deuda, orden: 3 },
  ];

  const { error: eLineas } = await supabase.from("plantilla_porcentual_lineas").insert(filas);
  if (eLineas) {
    // Compensar: sin esto, la plantilla queda huérfana (sin líneas) si este
    // insert falla -- mismo patrón que el rollback del bolsillo en crearMetaAction.
    await supabase.from("plantillas_porcentuales").delete().eq("id", plantilla.id);
    return { ok: false, error: eLineas.message };
  }

  return { ok: true, id: plantilla.id };
}

// ── Generador incremental por categoría (5.2.2) ──────────────────────────

export interface GastoHistoricoCategoria {
  categoriaId: string;
  totalGastoStr: string;
}

/**
 * Suma de gasto real por categoría en los últimos `nMeses` meses COMPLETOS
 * anteriores al mes en curso (el mes en curso queda fuera: está parcial y
 * sesgaría el reparto). Generador incremental de 5.2.2 -- reutilizable por
 * cualquier otra pieza del motor de presupuesto que necesite este mismo dato,
 * no solo por "aplicar plantilla".
 */
export async function getGastoHistoricoPorCategoria(
  nMeses = 3,
): Promise<GastoHistoricoCategoria[]> {
  const supabase = await createClient();

  const ahora = new Date();
  const inicioMesActual = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const desde = new Date(inicioMesActual);
  desde.setMonth(desde.getMonth() - nMeses);

  const { data, error } = await supabase
    .from("movimientos")
    .select("categoria_id,monto::text")
    .eq("estado", "activo")
    .eq("tipo", "gasto")
    .not("categoria_id", "is", null)
    .gte("fecha", desde.toISOString())
    .lt("fecha", inicioMesActual.toISOString());

  if (error) throw new Error(`getGastoHistoricoPorCategoria: ${error.message}`);

  const filas = (data ?? []) as { categoria_id: string; monto: string }[];
  const porCategoria = new Map<string, string[]>();
  for (const f of filas) {
    const arr = porCategoria.get(f.categoria_id) ?? [];
    arr.push(f.monto);
    porCategoria.set(f.categoria_id, arr);
  }

  return [...porCategoria.entries()].map(([categoriaId, montos]) => ({
    categoriaId,
    totalGastoStr: dineroToNumericString(sumarMontos(montos.map((m) => numericStringToDinero(m, MONEDA)))),
  }));
}

// ── Borrador (previsualización, no persiste nada) ────────────────────────

export interface BorradorLineaUI {
  categoriaId: string;
  categoriaNombre: string;
  macroCategoria: "necesidad" | "deseo";
  montoStr: string;
  tieneHistorial: boolean;
}

export interface BorradorFondeoUI {
  metaId: string;
  metaNombre: string;
  montoStr: string;
}

export interface BorradorPresupuestoUI {
  ingresoPeriodoStr: string;
  lineas: BorradorLineaUI[];
  fondeos: BorradorFondeoUI[];
  montoNecesidadStr: string;
  montoDeseoStr: string;
  montoAhorroDeudaStr: string;
  excedenteSinAsignarStr: string;
  advertencias: string[];
}

/**
 * Genera el borrador de presupuesto a partir de una plantilla porcentual:
 * consulta ingreso del período, categorías + su historial de gasto, y metas
 * activas; corre el motor puro (lib/presupuesto-plantillas.ts) y devuelve
 * todo como strings serializables. No persiste nada -- eso es
 * aplicarBorradorPresupuestoAction, después de que el usuario revisa/edita.
 */
export async function generarBorradorPresupuestoAction(
  plantillaId: string,
  nMeses = 3,
): Promise<{ ok: true; borrador: BorradorPresupuestoUI } | { ok: false; error: string }> {
  const supabase = await createClient();
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const ahora = new Date();

  const [resumenMes, categorias, gastoHistorico, metasDB, plantillaLineasRes] = await Promise.all([
    getResumenMes(ahora.getFullYear(), ahora.getMonth() + 1, MONEDA),
    getCategorias(),
    getGastoHistoricoPorCategoria(nMeses),
    getMetas(),
    supabase
      .from("plantilla_porcentual_lineas")
      .select("macro_categoria,porcentaje::text")
      .eq("plantilla_id", plantillaId)
      .eq("estado", "activo"),
  ]);

  if (plantillaLineasRes.error) {
    return { ok: false, error: `No se pudo leer la plantilla: ${plantillaLineasRes.error.message}` };
  }

  const ingresoPeriodoD = numericStringToDinero(resumenMes.ingresos, MONEDA);
  if (ingresoPeriodoD.toJSON().amount <= 0) {
    return {
      ok: false,
      error: "Todavía no registras ingresos este período. Registra tu ingreso antes de generar el presupuesto.",
    };
  }

  const porcentajes = lineasAPorcentajes(
    plantillaLineasRes.data as { macro_categoria: string; porcentaje: string }[],
  );

  const historicoMap = new Map(gastoHistorico.map((g) => [g.categoriaId, g.totalGastoStr]));
  const aCategoriaConHistorial = (c: CategoriaDB): CategoriaConHistorial => ({
    categoriaId: c.id,
    nombre: c.nombre,
    totalGastoHistorico: numericStringToDinero(historicoMap.get(c.id) ?? "0.00", MONEDA),
  });

  const categoriasNecesidad = categorias
    .filter((c) => c.tipo === "gasto" && c.macro_categoria === "necesidad")
    .map(aCategoriaConHistorial);
  const categoriasDeseo = categorias
    .filter((c) => c.tipo === "gasto" && c.macro_categoria === "deseo")
    .map(aCategoriaConHistorial);

  const metas: MetaFondeable[] = metasDB.map((m) => {
    const objetivoD = numericStringToDinero(m.monto_objetivo ?? "0.00", MONEDA);
    const acumuladoD = numericStringToDinero(m.bolsillo?.saldo_actual ?? "0.00", MONEDA);
    const faltanteD =
      objetivoD.toJSON().amount > acumuladoD.toJSON().amount
        ? restarMontos(objetivoD, acumuladoD)
        : ceroMonto(MONEDA);
    return {
      metaId: m.id,
      nombre: m.nombre,
      prioridad: m.prioridad ?? 99,
      faltante: faltanteD,
      cuotaSugerida: m.aporte_mensual_sugerido ? numericStringToDinero(m.aporte_mensual_sugerido, MONEDA) : null,
    };
  });

  const borrador = generarBorrador(ingresoPeriodoD, MONEDA, porcentajes, categoriasNecesidad, categoriasDeseo, metas);

  const nombreMetaMap = new Map(metasDB.map((m) => [m.id, m.nombre]));

  return {
    ok: true,
    borrador: {
      ingresoPeriodoStr: dineroToNumericString(ingresoPeriodoD),
      lineas: borrador.lineas.map((l) => ({
        categoriaId: l.categoriaId,
        categoriaNombre: l.nombre,
        macroCategoria: l.macroCategoria as "necesidad" | "deseo",
        montoStr: dineroToNumericString(l.monto),
        tieneHistorial: l.tieneHistorial,
      })),
      fondeos: borrador.fondeos.map((f) => ({
        metaId: f.metaId,
        metaNombre: nombreMetaMap.get(f.metaId) ?? f.nombre,
        montoStr: dineroToNumericString(f.monto),
      })),
      montoNecesidadStr: dineroToNumericString(borrador.montoNecesidad),
      montoDeseoStr: dineroToNumericString(borrador.montoDeseo),
      montoAhorroDeudaStr: dineroToNumericString(borrador.montoAhorroDeuda),
      excedenteSinAsignarStr: dineroToNumericString(borrador.excedenteSinAsignar),
      advertencias: borrador.advertencias,
    },
  };
}

// ── Aplicar (persistencia real) ───────────────────────────────────────────

export interface AplicarBorradorPayload {
  plantillaId: string;
  plantillaNombre: string;
  lineas: { categoriaId: string; montoStr: string }[];
  fondeos: { metaId: string; montoStr: string }[];
}

/**
 * Persiste el borrador (ya revisado/editado por el usuario -- 5.2.8 "el
 * sistema informa, el usuario decide"): crea el presupuesto del mes si hace
 * falta, guarda una línea por categoría con su origen, y fondea cada meta
 * con una transferencia interna real (mismo mecanismo que un aporte manual,
 * no un tipo de movimiento nuevo).
 */
export async function aplicarBorradorPresupuestoAction(
  payload: AplicarBorradorPayload,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const espacioId = await getEspacioId();
  if (!espacioId) return { ok: false, error: "Sin espacio activo" };

  const presupuesto = await crearPresupuestoMensual(payload.plantillaId);
  if ("error" in presupuesto) return { ok: false, error: presupuesto.error };

  for (const linea of payload.lineas) {
    if (Number(linea.montoStr) <= 0) continue;
    const res = await guardarPresupuestoReglaAction({
      presupuestoId: presupuesto.id,
      categoriaId: linea.categoriaId,
      modoAsignacion: "monto_fijo",
      montoFijo: linea.montoStr,
      origen: payload.plantillaNombre,
    });
    if ("error" in res) return { ok: false, error: res.error };
  }

  const fondeosPendientes = payload.fondeos.filter((f) => Number(f.montoStr) > 0);
  if (fondeosPendientes.length > 0) {
    const cuentaOrigenId = await getCuentaPrincipalId();
    if (!cuentaOrigenId) {
      return { ok: false, error: "No tienes una cuenta principal desde la cual fondear tus metas." };
    }
    for (const fondeo of fondeosPendientes) {
      const res = await registrarAporteAction(fondeo.metaId, cuentaOrigenId, fondeo.montoStr);
      if (!res.ok) return { ok: false, error: res.error };
    }
  }

  revalidatePath("/presupuesto");
  revalidatePath("/dashboard");
  revalidatePath("/metas");
  revalidatePath("/transacciones");
  return { ok: true };
}
