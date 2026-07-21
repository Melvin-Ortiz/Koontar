/**
 * Helper de etiquetado estático (placeholder temporal hasta parametrización completa).
 * Mapea combinación de categoría/subcategoría a etiquetas predefinidas del sistema:
 * Fijo, Semanal, Ocasional, Ocio, Movilidad.
 */
export function obtenerEtiqueta(categoria?: string | null, subcategoria?: string | null): string {
  const cat = (categoria ?? "").toLowerCase();
  const sub = (subcategoria ?? "").toLowerCase();

  if (cat.includes("vivienda") || cat.includes("alquiler") || cat.includes("servicio") || sub.includes("luz") || sub.includes("agua")) {
    return "Fijo";
  }
  if (cat.includes("aliment") || cat.includes("super") || sub.includes("supermercado")) {
    return "Semanal";
  }
  if (cat.includes("transporte") || cat.includes("combustible") || sub.includes("uber") || sub.includes("gasolina")) {
    return "Movilidad";
  }
  if (cat.includes("entretenimiento") || cat.includes("restaurante") || cat.includes("ocio") || cat.includes("salida")) {
    return "Ocio";
  }
  return "Ocasional";
}
