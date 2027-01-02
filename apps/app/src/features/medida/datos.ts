// Junta lo que se sabe de la persona para decir qué más puede hacer Koontar por ella.
import { esCero, fechas } from '@koontar/core';
import { useMemo } from 'react';

import { useNotificaciones } from '@/features/ajustes/notificaciones';
import { useBloqueo } from '@/features/bloqueo/bloqueo';
import { useCobros } from '@/features/cobros/datos';
import { useImportaciones } from '@/features/importar/datos';
import { useInstalar } from '@/features/instalar/instalar';
import { useCuentas, useMetas, usePresupuesto, useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';

import { mejoras, type Mejora } from './logica';

export function useMejoras(): Mejora[] | null {
  const { espacio, hoy } = useEspacio();
  const cuentas = useCuentas();
  const metas = useMetas();
  const fijos = useRecurrentes();
  const presupuesto = usePresupuesto(fechas.inicioDeMes(hoy));
  const importaciones = useImportaciones();
  const { cobros } = useCobros();
  const avisos = useNotificaciones().estado;
  const { puesto } = useBloqueo();
  const instalar = useInstalar();
  const vistos = cobros.filter((c) => !c.parado && !c.programado).length;
  const instalada = !instalar
    ? null
    : instalar.como.modo === 'instalada'
      ? true
      : instalar.ofrecer
        ? false
        : null;
  return useMemo(() => {
    // Sin saberlo todo se ofrecería algo que ya está puesto.
    if (!cuentas.data || !metas.data || !fijos.data) return null;
    if (presupuesto.isPending || importaciones.isPending) return null;
    const vivas = cuentas.data.filter((c) => !c.archivada_en);
    const conInteres = (x: string | null) => !!x && Number(x) > 0;
    return mejoras({
      objetivo: espacio.objetivo,
      conSueldo: !!espacio.salario_mensual && !esCero(String(espacio.salario_mensual)),
      fijos: fijos.data.filter((r) => r.activo).length,
      vistos,
      tarjetas: vivas
        .filter((c) => c.tipo === 'tarjeta' && !c.tarjeta_id)
        .map((c) => ({
          id: c.id,
          nombre: corto(c.nombre),
          conFechas: !!c.dia_corte && !!c.dia_pago,
          conInteres: conInteres(c.tasa_anual),
        })),
      prestamos: vivas
        .filter((c) => c.tipo === 'prestamo')
        .map((c) => ({
          id: c.id,
          nombre: corto(c.nombre),
          conInteres: conInteres(c.tasa_anual) || conInteres(c.redito_pct),
        })),
      conLimite: !!presupuesto.data && !esCero(String(presupuesto.data.planificado)),
      metas: metas.data.map((m) => ({
        id: m.id,
        nombre: corto(m.nombre),
        sola: !!m.aparta_monto,
      })),
      avisos: avisos === 'encendidas' ? true : avisos === 'apagadas' ? false : null,
      conBanco: (importaciones.data?.length ?? 0) > 0,
      conPin: puesto,
      instalada,
    });
  }, [
    espacio,
    cuentas.data,
    metas.data,
    fijos.data,
    presupuesto.isPending,
    presupuesto.data,
    importaciones.isPending,
    importaciones.data,
    vistos,
    avisos,
    puesto,
    instalada,
  ]);
}
