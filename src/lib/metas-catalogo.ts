/**
 * Catálogos estáticos de la interfaz de Metas.
 *
 * Son catálogos de PRESENTACIÓN (qué icono y qué color acompaña a cada
 * categoría de meta, qué imágenes de portada se ofrecen), no datos del usuario:
 * viven en código, no en la base, y por eso no pasan por `espacio_id` ni RLS.
 * Estaban en `demo-data.ts` solo por herencia de la Fase 4.
 */

import type { CategoriaMeta } from "./types";

export interface CategoriaMetaCatalogo {
  valor: CategoriaMeta;
  etiqueta: string;
  icono: string;
  color: string; // token chart-N
}

export const categoriasMeta: CategoriaMetaCatalogo[] = [
  { valor: "vivienda", etiqueta: "Vivienda", icono: "Home", color: "chart-1" },
  { valor: "viaje", etiqueta: "Viaje", icono: "Plane", color: "chart-6" },
  { valor: "educacion", etiqueta: "Educación", icono: "GraduationCap", color: "chart-4" },
  { valor: "tecnologia", etiqueta: "Tecnología", icono: "Laptop", color: "chart-3" },
  { valor: "vehiculo", etiqueta: "Vehículo", icono: "Car", color: "chart-7" },
  { valor: "emergencia", etiqueta: "Emergencia", icono: "Shield", color: "chart-5" },
  { valor: "salud", etiqueta: "Salud", icono: "HeartPulse", color: "chart-7" },
  { valor: "entretenimiento", etiqueta: "Entretenimiento", icono: "Sparkles", color: "chart-4" },
  { valor: "ahorro", etiqueta: "Ahorro general", icono: "PiggyBank", color: "chart-2" },
  { valor: "negocio", etiqueta: "Negocio", icono: "Building2", color: "chart-8" },
  { valor: "otro", etiqueta: "Otro", icono: "Target", color: "chart-8" },
];

export interface ImagenGaleria {
  id: string;
  etiqueta: string;
  url: string;
  icono?: string;
  color1?: string;
  color2?: string;
}

/**
 * Portadas ofrecidas al crear una meta.
 *
 * Las URLs apuntan a Unsplash. Son imágenes remotas servidas por un tercero:
 * si algún día Unsplash cambia o se cae, la meta se queda sin portada pero la
 * app sigue funcionando (cada entrada trae `icono` + degradado de respaldo,
 * que es lo que se pinta cuando la imagen no carga).
 */
export const galeriaImagenesBase: ImagenGaleria[] = [
  { id: "img-casa", etiqueta: "Casa", url: "https://images.unsplash.com/photo-1518780664697-55e3ad937233?auto=format&fit=crop&w=400&q=80", icono: "Home", color1: "#3b82f6", color2: "#1e40af" },
  { id: "img-viaje", etiqueta: "Viaje", url: "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=400&q=80", icono: "Plane", color1: "#06b6d4", color2: "#0284c7" },
  { id: "img-educacion", etiqueta: "Educación", url: "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=400&q=80", icono: "GraduationCap", color1: "#8b5cf6", color2: "#6d28d9" },
  { id: "img-tech", etiqueta: "Tecnología", url: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=400&q=80", icono: "Laptop", color1: "#64748b", color2: "#334155" },
  { id: "img-auto", etiqueta: "Vehículo", url: "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=400&q=80", icono: "Car", color1: "#f97316", color2: "#c2410c" },
  { id: "img-escudo", etiqueta: "Emergencia", url: "https://images.unsplash.com/photo-1533086723868-6060511e4168?auto=format&fit=crop&w=400&q=80", icono: "Shield", color1: "#10b981", color2: "#047857" },
  { id: "img-vacaciones", etiqueta: "Vacaciones", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80", icono: "Sparkles", color1: "#f59e0b", color2: "#d97706" },
  { id: "img-salud", etiqueta: "Salud", url: "https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=400&q=80", icono: "HeartPulse", color1: "#ec4899", color2: "#be185d" },
  { id: "img-ahorro", etiqueta: "Ahorro", url: "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=400&q=80", icono: "PiggyBank", color1: "#22c55e", color2: "#15803d" },
  { id: "img-regalo", etiqueta: "Regalos", url: "https://images.unsplash.com/photo-1512909006721-3d6018887383?auto=format&fit=crop&w=400&q=80", icono: "Gift", color1: "#e11d48", color2: "#9f1239" },
  { id: "img-negocio", etiqueta: "Negocio", url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=400&q=80", icono: "Building2", color1: "#475569", color2: "#1e293b" },
  { id: "img-trofeo", etiqueta: "Logro", url: "https://images.unsplash.com/photo-1578269174936-2709b6aeb913?auto=format&fit=crop&w=400&q=80", icono: "Trophy", color1: "#eab308", color2: "#a16207" },
];
