// Lógica pura de Ajustes y Avisos: validaciones, textos de hora, rutas de avisos y tasas.
import { leerEntrada, type Fecha } from '@koontar/core';

import type { NombreIcono } from '@/ui/iconos';

// ------------------------------------------------------------------ avisos

export type TipoAviso =
  | 'factura_proxima'
  | 'corte_tarjeta'
  | 'pago_tarjeta'
  | 'cuota_prestamo'
  | 'cuota_san'
  | 'meta_riesgo'
  | 'presupuesto_80'
  | 'cargo_duplicado'
  | 'recordatorio'
  | 'por_confirmar'
  | 'certificado_vence'
  | 'regalia';

/** Los tipos de aviso que crea el servidor (check de public.avisos.tipo), agrupados. */
export const GRUPOS_AVISO: readonly {
  titulo: string;
  tipos: readonly { tipo: TipoAviso; nombre: string; descripcion: string }[];
}[] = [
  {
    titulo: 'Pagos y fechas',
    tipos: [
      {
        tipo: 'factura_proxima',
        nombre: 'Pagos fijos que vencen',
        descripcion: 'Tres días antes',
      },
      {
        tipo: 'corte_tarjeta',
        nombre: 'Corte de tarjeta',
        descripcion: 'Antes del corte',
      },
      {
        tipo: 'pago_tarjeta',
        nombre: 'Pago de tarjeta',
        descripcion: 'Antes de que cobren intereses',
      },
      {
        tipo: 'cuota_prestamo',
        nombre: 'Cuotas de préstamos',
        descripcion: 'Antes de cada cuota de un préstamo.',
      },
      {
        tipo: 'cuota_san',
        nombre: 'Cuotas de SAN',
        descripcion: 'Cuando te toca pagar',
      },
      {
        tipo: 'certificado_vence',
        nombre: 'Certificados que vencen',
        descripcion: 'Cuando está por vencer',
      },
    ],
  },
  {
    titulo: 'Tu plan',
    tipos: [
      {
        tipo: 'presupuesto_80',
        nombre: 'Presupuesto',
        descripcion: 'Al llegar al 80 % de una categoría y al pasarte',
      },
      {
        tipo: 'meta_riesgo',
        nombre: 'Metas atrasadas',
        descripcion: 'Si no llegas a la fecha',
      },
      {
        tipo: 'regalia',
        nombre: 'Regalía',
        descripcion: 'Te avisa en noviembre, para planificarla',
      },
    ],
  },
  {
    titulo: 'Tus movimientos',
    tipos: [
      {
        tipo: 'por_confirmar',
        nombre: 'Por confirmar',
        descripcion: 'Pagos que esperan por ti',
      },
      {
        tipo: 'cargo_duplicado',
        nombre: 'Cargos repetidos',
        descripcion: 'Dos iguales el mismo día',
      },
      {
        tipo: 'recordatorio',
        nombre: 'Recordatorio de anotar',
        descripcion: 'Si ese día no anotaste nada',
      },
    ],
  },
];

/** Ícono sugerido para un aviso según su tipo (nombres de iconos.tsx). */
export const ICONO_AVISO: Record<string, NombreIcono> = {
  factura_proxima: 'receipt',
  corte_tarjeta: 'credit-card',
  pago_tarjeta: 'calendar',
  cuota_prestamo: 'bank',
  cuota_san: 'users-three',
  meta_riesgo: 'target',
  presupuesto_80: 'chart-pie',
  cargo_duplicado: 'copy',
  recordatorio: 'note',
  por_confirmar: 'check-circle',
  certificado_vence: 'hourglass',
  regalia: 'confetti',
};

/**
 * Las rutas que guarda el servidor en public.avisos.ruta → las rutas reales de la app.
 * El servidor usa algunas rutas viejas (/inicio, /deudas/:id, /plan/san/:id, /plan/metas/:id).
 */
export function rutaAviso(ruta: string | null | undefined): string | null {
  if (!ruta) return null;
  const [camino = '', consulta] = ruta.split('?');
  const sufijo = consulta ? `?${consulta}` : '';
  if (camino === '/inicio' || camino === '/') return '/';
  let m: RegExpExecArray | null;
  if ((m = /^\/deudas\/([\w-]+)$/.exec(camino))) return `/cuenta/${m[1]}`;
  if ((m = /^\/plan\/san\/([\w-]+)$/.exec(camino))) return `/san/${m[1]}`;
  if ((m = /^\/plan\/metas\/([\w-]+)$/.exec(camino))) return `/meta/${m[1]}`;
  if ((m = /^\/movimientos\/([\w-]+)$/.exec(camino))) return `/movimiento/${m[1]}`;
  if (camino === '/plan/regalia') return '/herramientas/regalia';
  return `${camino}${sufijo}`;
}

/**
 * El texto de un aviso, a la medida de una fila: el servidor lo escribe para que se entienda en una
 * notificación, sola y sin contexto; aquí ya se ve el icono y el día.
 */
export function textoAviso(a: { tipo: string; titulo: string; cuerpo: string }): {
  titulo: string;
  cuerpo: string;
} {
  if (a.tipo === 'presupuesto_80') {
    const m = /^(.*): vas por el (\d+) ?%$/.exec(a.titulo);
    if (m) return { titulo: m[1]!, cuerpo: `Ya usaste el ${m[2]} % de lo planificado.` };
    const c = /^(.*): llegaste al 100 ?%$/.exec(a.titulo);
    if (c) return { titulo: c[1]!, cuerpo: 'Ya usaste todo lo planificado.' };
    const p = /^(.*): te pasaste del presupuesto$/.exec(a.titulo);
    if (p) return { titulo: p[1]!, cuerpo: a.cuerpo };
  }
  if (a.tipo === 'cuota_san' || a.tipo === 'cuota_prestamo') {
    const titulo = a.titulo.replace(/^Cuota (· |de )/, '');
    if (titulo !== a.titulo)
      return { titulo, cuerpo: a.cuerpo.replace(/^Es (hoy|mañana)\.?$/, 'La cuota es $1.') };
  }
  if (a.tipo === 'meta_riesgo') {
    const m = /^(.*) va atrasada$/.exec(a.titulo);
    if (m) return { titulo: m[1]!, cuerpo: 'Va atrasada. Aporta algo más o mueve la fecha.' };
  }
  if (a.tipo === 'por_confirmar') return { titulo: a.titulo, cuerpo: 'Toca para revisarlos.' };
  return { titulo: a.titulo, cuerpo: a.cuerpo };
}

/** Hora 0-23 → "8:00 a. m.", como se lee en RD. */
export function textoHora(h: number): string {
  const sufijo = h < 12 ? 'a. m.' : 'p. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${sufijo}`;
}

/** A qué hora sale de verdad: lo que cae en las horas de silencio espera a que terminen. */
export function horaDeSalida(hora: number, desde: number | null, hasta: number | null): number {
  if (desde === null || hasta === null) return hora;
  const dentro = desde <= hasta ? hora >= desde && hora < hasta : hora >= desde || hora < hasta;
  return dentro ? hasta : hora;
}

// ------------------------------------------------------------------ perfil

export type FrecuenciaCobro = 'semanal' | 'quincenal' | 'mensual' | 'irregular';

export function diasPorDefecto(f: FrecuenciaCobro): number[] {
  return f === 'quincenal' ? [15, 30] : f === 'mensual' ? [30] : [];
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Qué falta para guardar el cobro. null = está bien. */
export function validarCobro(
  f: FrecuenciaCobro,
  dias: readonly number[],
  proximo: string,
): string | null {
  if (f === 'quincenal' || f === 'mensual') {
    if (dias.length === 0 || dias.some((d) => !d)) return 'Escribe qué días cobras.';
    if (dias.some((d) => d < 1 || d > 31)) return 'Los días van del 1 al 31.';
    if (f === 'quincenal' && dias[0] === dias[1])
      return 'Los dos días de cobro deben ser distintos.';
  }
  if (f === 'semanal' && !proximo.trim()) return 'Escribe la fecha de tu próximo cobro.';
  if (proximo.trim() && !FECHA.test(proximo.trim())) return 'Escribe la fecha así: 2027-01-30.';
  return null;
}

export function validarNombre(nombre: string, maximo = 60): string | null {
  const n = nombre.trim();
  if (!n) return 'Escribe un nombre.';
  if (n.length > maximo) return `Usa ${maximo} letras o menos.`;
  return null;
}

// ------------------------------------------------------------------ tasas

/** "60,50" o "60.5" → "60.5" (hasta 8 decimales, mayor que cero), o null si no es una tasa. */
export function leerTasa(entrada: string): string | null {
  const v = leerEntrada(entrada, 8);
  if (!v || v.startsWith('-')) return null;
  const limpio = v.replace(/\.?0+$/, '');
  if (!/^\d{1,10}(\.\d{1,8})?$/.test(limpio) || /^0(\.0*)?$/.test(limpio)) return null;
  return limpio;
}

// ------------------------------------------------------------------ datos

export const FRASE_BORRADO = 'borrar mi cuenta';

export function confirmaBorrado(texto: string): boolean {
  return texto.trim().toLowerCase().replace(/\s+/g, ' ') === FRASE_BORRADO;
}

export function nombreExportacion(hoy: Fecha): string {
  return `koontar-mis-datos-${hoy}.json`;
}

// ------------------------------------------------------------------ contraseña

export function validarContrasena(nueva: string, repetida: string): string | null {
  if (nueva.length < 8) return 'Usa al menos 8 caracteres.';
  if (!/[a-zA-Z]/.test(nueva) || !/\d/.test(nueva)) return 'Combina letras y números.';
  if (nueva !== repetida) return 'Las dos contraseñas no coinciden.';
  return null;
}

export function validarCorreo(correo: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo.trim()) ? null : 'Ese correo no es válido.';
}
