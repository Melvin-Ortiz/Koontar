/** Prioridad: la UI usa alta/media/baja, la columna objetivos_ahorro.prioridad es un int (1=alta, 2=media, 3=baja). */
export function prioridadANumero(p: "alta" | "media" | "baja"): number {
  return p === "alta" ? 1 : p === "baja" ? 3 : 2;
}

export function numeroAPrioridad(n: number | null): "alta" | "media" | "baja" {
  if (n === 1) return "alta";
  if (n === 3) return "baja";
  return "media";
}
