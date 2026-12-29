// Detalle de un movimiento: monto, tipo, cuentas, categorías y su reparto, fecha, nota,
// etiquetas, tasa si hubo cambio de moneda e historial (vista completa). Con sus acciones:
// confirmar, editar, duplicar, borrar con Deshacer y restaurar. Lo usan /movimiento/[id] y
// el panel derecho de Movimientos en escritorio.
import { aMensaje, aCentavos, deCentavos, fechas, proporcion } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useMovimiento, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { MovimientoFila } from '@/lib/tipos';
import { Boton, Esqueleto, Fila, Insignia, Seccion, Texto } from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { EstadoError, EstadoVacio, useEmergente } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import {
  useBorrar,
  useConfirmar,
  useFactura,
  useHistorial,
  usePartidas,
  useRestaurar,
} from './datos';
import { iconoMovimiento, tituloMovimiento, useCatalogos } from './FilaMovimiento';
import { NOMBRE_TIPO, resumir } from './logica';

const ACCION_HISTORIAL: Record<string, string> = {
  editar: 'Editado',
  borrar: 'Enviado a la papelera',
  restaurar: 'Restaurado de la papelera',
};

/** "27 dic 2026, 3:40 p. m." en la zona del espacio. */
export function fechaHora(iso: string, zona: string): string {
  try {
    return new Intl.DateTimeFormat('es-DO', {
      timeZone: zona,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** "60.50000000" → "60.50"; deja los decimales que importan. */
function textoTasa(t: string): string {
  return t.replace(/(\.\d{2}\d*?)0+$/, '$1');
}

/** Params para abrir Registrar con los datos de este movimiento (Duplicar). */
export function paramsDuplicar(m: MovimientoFila): Record<string, string> {
  const r = resumir(m);
  const p: Record<string, string> = { tipo: m.tipo, monto: r.monto };
  if (r.origen) p.cuenta = r.origen;
  if (r.destino) p.destino = r.destino;
  if (m.categorias.length === 1) p.categoria = m.categorias[0]!.categoria_id;
  if (m.descripcion) p.descripcion = m.descripcion;
  if (m.moneda_original && m.monto_original) {
    p.moneda = m.moneda_original;
    p.monto = m.monto_original;
  }
  return p;
}

const EDITABLES = new Set(['gasto', 'ingreso', 'transferencia', 'pago_deuda']);

export function DetalleMovimiento({
  id,
  alSalir,
  enPanel,
}: {
  id: string;
  alSalir?: () => void;
  enPanel?: boolean;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { completa, hoy, moneda: base, espacio } = useEspacio();
  const q = useMovimiento(id);
  const partidas = usePartidas(id);
  const factura = useFactura(id);
  const historial = useHistorial(id, completa);
  const cat = useCatalogos();
  const confirmar = useConfirmar();
  const borrar = useBorrar();
  const restaurar = useRestaurar();
  const viajes = useViajes();

  if (q.isPending || cat.cargando) {
    return (
      <View style={{ gap: t.esp.lg }} accessibilityLabel="Cargando el movimiento">
        <Esqueleto alto={28} ancho="60%" />
        <Esqueleto alto={44} ancho="40%" />
        <Esqueleto alto={220} radio={t.radio.lg} />
      </View>
    );
  }
  if (q.isError) return <EstadoError error={q.error} alReintentar={() => void q.refetch()} />;
  const m = q.data;
  if (!m) {
    return (
      <EstadoVacio
        icono="receipt"
        titulo="Este movimiento ya no existe"
        texto="Puede que lo hayas borrado hace más de 30 días o que sea de otro espacio."
        accion={{
          etiqueta: 'Ver movimientos',
          alPresionar: () => (alSalir ? alSalir() : router.replace('/movimientos')),
        }}
        compacto={enPanel}
      />
    );
  }

  const r = resumir(m);
  const viaje = m.viaje_id ? viajes.data?.find((x) => x.id === m.viaje_id) : undefined;
  const origen = r.origen ? cat.cuentas.get(r.origen) : undefined;
  const destino = r.destino ? cat.cuentas.get(r.destino) : undefined;
  const moneda = origen?.moneda ?? base;
  const titulo = tituloMovimiento(m, cat);
  const enPapelera = !!m.borrado_en;
  const porConfirmar = m.estado === 'por_confirmar';
  const ocupado = confirmar.isPending || borrar.isPending || restaurar.isPending;
  const partidaOrigen = partidas.data?.find((p) => p.cuenta_id === r.origen);
  const totalCategorias = m.categorias.reduce((s, c) => s + aCentavos(c.importe_base), 0n);
  const tasas = (partidas.data ?? []).filter((p) => {
    const c = cat.cuentas.get(p.cuenta_id);
    return c && c.moneda !== base;
  });

  async function alBorrar() {
    try {
      await borrar.mutateAsync(m!.id);
      emergente('Movimiento enviado a la papelera', {
        deshacer: async () => {
          try {
            await restaurar.mutateAsync(m!.id);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
      alSalir?.();
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  async function alRestaurar() {
    try {
      await restaurar.mutateAsync(m!.id);
      emergente('Movimiento restaurado', {
        deshacer: async () => {
          try {
            await borrar.mutateAsync(m!.id);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
      alSalir?.();
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  async function alConfirmar() {
    try {
      await confirmar.mutateAsync(m!.id);
      emergente('Movimiento confirmado. Ya cuenta en tus saldos.');
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  return (
    <View style={{ gap: t.esp.xl }}>
      {/* Encabezado: qué es y cuánto */}
      <View style={{ gap: t.esp.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <Icono nombre={iconoMovimiento(m, cat)} tamano={28} color={t.c.textoSuave} />
          <View style={{ flex: 1 }}>
            <Texto rol="encabezado" rolAccesible="header" lineas={2}>
              {titulo}
            </Texto>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xs }}>
          <Insignia
            etiqueta={NOMBRE_TIPO[m.tipo]}
            tono={r.sentido === 'entrada' ? 'entrada' : 'neutro'}
          />
          {porConfirmar ? <Insignia etiqueta="Por confirmar" tono="aviso" /> : null}
          {enPapelera ? <Insignia etiqueta="En la papelera" tono="peligro" /> : null}
          {m.recurrente_id ? <Insignia etiqueta="Programado" tono="primario" /> : null}
        </View>
        <Monto
          valor={m.monto_original ?? r.monto}
          moneda={m.moneda_original ?? moneda}
          rol="cifraGrande"
          tipo={r.sentido === 'neutro' ? 'neutro' : r.sentido}
        />
        {m.moneda_original ? (
          <Texto rol="etiqueta" tono="suave">
            {`${r.sentido === 'entrada' ? 'Entraron' : 'Te cobraron'} ${textoMonto(r.monto, moneda)}`}
          </Texto>
        ) : null}
        {moneda !== base && partidaOrigen ? (
          <Texto rol="etiqueta" tono="suave">
            {`Equivale a ${textoMonto(partidaOrigen.importe_base.replace('-', ''), base)}`}
          </Texto>
        ) : null}
        {porConfirmar ? (
          <Texto rol="nota" tono="suave">
            Es un pago programado que llegó. No cuenta en tus saldos hasta que lo confirmes.
          </Texto>
        ) : null}
        {enPapelera && m.borrado_en ? (
          <Texto rol="nota" tono="suave">
            {`Se borra para siempre a los 30 días. Está en la papelera desde el ${fechaHora(m.borrado_en, espacio.zona_horaria)}`}
          </Texto>
        ) : null}
      </View>

      {/* Acciones */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
        {porConfirmar && !enPapelera ? (
          <Boton
            etiqueta="Confirmar"
            icono="check"
            cargando={confirmar.isPending}
            deshabilitado={ocupado}
            alPresionar={() => void alConfirmar()}
          />
        ) : null}
        {enPapelera ? (
          <Boton
            etiqueta="Restaurar"
            icono="undo"
            cargando={restaurar.isPending}
            deshabilitado={ocupado}
            alPresionar={() => void alRestaurar()}
          />
        ) : null}
        {!enPapelera && EDITABLES.has(m.tipo) ? (
          <Boton
            variante={porConfirmar ? 'secundario' : 'primario'}
            etiqueta="Editar"
            icono="pencil"
            deshabilitado={ocupado}
            alPresionar={() =>
              router.push({ pathname: '/registrar', params: { id: m.id } } as never)
            }
          />
        ) : null}
        {EDITABLES.has(m.tipo) ? (
          <Boton
            variante="secundario"
            etiqueta="Duplicar"
            icono="copy"
            deshabilitado={ocupado}
            alPresionar={() =>
              router.push({ pathname: '/registrar', params: paramsDuplicar(m) } as never)
            }
          />
        ) : null}
        {!enPapelera ? (
          <Boton
            variante="fantasma"
            etiqueta="Borrar"
            icono="trash"
            cargando={borrar.isPending}
            deshabilitado={ocupado}
            alPresionar={() => void alBorrar()}
          />
        ) : null}
      </View>

      {/* Datos */}
      <Seccion titulo="Detalle">
        <Fila icono="calendar" titulo="Fecha" subtitulo={textoFecha(m.fecha, hoy)} />
        {origen ? (
          <Fila
            icono={r.sentido === 'entrada' ? 'arrow-down' : 'arrow-up'}
            titulo={
              m.tipo === 'ingreso' || (m.tipo === 'ajuste' && r.sentido === 'entrada')
                ? 'Entró a'
                : 'Salió de'
            }
            subtitulo={
              origen.moneda !== base ? `${origen.nombre} (${origen.moneda})` : origen.nombre
            }
            alPresionar={() => router.push(`/cuenta/${origen.id}` as never)}
          />
        ) : null}
        {viaje ? (
          <Fila
            icono="airplane"
            titulo="Viaje"
            subtitulo={viaje.nombre}
            alPresionar={() => router.push(`/viaje/${viaje.id}` as never)}
          />
        ) : null}
        {destino ? (
          <Fila
            icono={m.tipo === 'pago_deuda' ? 'credit-card' : 'transfer'}
            titulo={m.tipo === 'pago_deuda' ? 'Pagaste' : 'Fue a'}
            subtitulo={
              destino.moneda !== base ? `${destino.nombre} (${destino.moneda})` : destino.nombre
            }
            valor={
              r.montoDestino && (destino.moneda !== moneda || r.montoDestino !== r.monto) ? (
                <Monto valor={r.montoDestino} moneda={destino.moneda} tipo="suave" />
              ) : undefined
            }
            valorSub={
              r.montoDestino && destino.moneda !== moneda
                ? 'Lo que llegó'
                : r.montoDestino && r.montoDestino !== r.monto
                  ? 'Bajó la deuda'
                  : undefined
            }
            alPresionar={() => router.push(`/cuenta/${destino.id}` as never)}
          />
        ) : null}
        {m.comercio && m.comercio !== titulo ? (
          <Fila icono="storefront" titulo="Comercio" subtitulo={m.comercio} />
        ) : null}
        {m.descripcion && m.descripcion !== titulo ? (
          <Fila icono="note" titulo="Descripción" subtitulo={m.descripcion} />
        ) : null}
        {factura.data ? (
          <Fila
            icono="receipt"
            titulo="Factura"
            subtitulo={
              [
                factura.data.ncf ? `NCF ${factura.data.ncf}` : null,
                factura.data.rnc ? `RNC ${factura.data.rnc}` : null,
              ]
                .filter(Boolean)
                .join(' · ') ||
              (factura.data.comercio ?? 'Leída de la foto')
            }
            valor={
              factura.data.itbis ? (
                <Monto valor={factura.data.itbis} moneda={moneda} tipo="suave" />
              ) : undefined
            }
            valorSub={factura.data.itbis ? 'ITBIS' : undefined}
          />
        ) : null}
        {m.etiquetas.length > 0 ? (
          <Fila
            icono="hash"
            titulo="Etiquetas"
            subtitulo={m.etiquetas
              .map((e) => cat.etiquetas.get(e)?.nombre ?? 'Etiqueta')
              .join(', ')}
          />
        ) : null}
      </Seccion>

      {m.nota ? (
        <Seccion titulo="Nota">
          <View style={{ padding: t.esp.lg }}>
            <Texto seleccionable>{m.nota}</Texto>
          </View>
        </Seccion>
      ) : null}

      {m.categorias.length > 0 ? (
        <Seccion
          titulo={m.categorias.length > 1 ? 'Reparto por categoría' : 'Categoría'}
          pie={moneda !== base ? `Montos en ${base}, la moneda de tu espacio.` : undefined}
        >
          {m.categorias.map((c) => {
            const k = cat.categorias.get(c.categoria_id);
            const pct =
              totalCategorias !== 0n && m.categorias.length > 1
                ? Math.round(proporcion(c.importe_base, deCentavos(totalCategorias)) * 100)
                : null;
            return (
              <Fila
                key={c.categoria_id}
                icono={k?.icono ?? 'tag'}
                titulo={
                  k?.sistema === 'intereses' ? 'Intereses y cargos' : (k?.nombre ?? 'Categoría')
                }
                subtitulo={pct !== null && completa ? `${pct}% del total` : undefined}
                valor={
                  m.categorias.length > 1 || moneda !== base || m.tipo === 'pago_deuda' ? (
                    <Monto valor={c.importe_base.replace('-', '')} moneda={base} tipo="suave" />
                  ) : undefined
                }
                alPresionar={() =>
                  router.push({
                    pathname: '/movimientos',
                    params: { categoria: c.categoria_id },
                  } as never)
                }
              />
            );
          })}
        </Seccion>
      ) : null}

      {tasas.length > 0 ? (
        <Seccion titulo="Tasa de cambio" pie="La tasa con la que se calculó el valor en tu moneda.">
          {tasas.map((p) => {
            const c = cat.cuentas.get(p.cuenta_id)!;
            return (
              <Fila
                key={p.cuenta_id}
                icono="currency-dollar"
                titulo={`1 ${c.moneda} = ${simbolo(base)} ${textoTasa(p.tasa)}`}
                subtitulo={c.nombre}
              />
            );
          })}
        </Seccion>
      ) : null}

      {completa ? (
        <Seccion titulo="Historial">
          {(historial.data ?? []).map((h) => (
            <Fila
              key={h.id}
              icono="clock"
              titulo={ACCION_HISTORIAL[h.accion] ?? 'Cambio'}
              subtitulo={fechaHora(h.creado_en, espacio.zona_horaria)}
            />
          ))}
          {historial.isError ? (
            <EstadoError
              enLinea
              error={historial.error}
              alReintentar={() => void historial.refetch()}
            />
          ) : null}
          <Fila
            icono="plus-circle"
            titulo={m.recurrente_id ? 'Llegó de un pago programado' : 'Registrado'}
            subtitulo={fechaHora(m.creado_en, espacio.zona_horaria)}
            alPresionar={m.recurrente_id ? () => router.push('/recurrentes' as never) : undefined}
          />
        </Seccion>
      ) : null}
    </View>
  );
}

/** "Hoy · lunes 28 de diciembre" o "jueves 17 de diciembre" (con el año si no es el de hoy). */
function textoFecha(f: string, hoy: string): string {
  const rel = fechas.relativa(f, hoy);
  const larga = fechas.larga(f);
  if (rel === 'Hoy' || rel === 'Ayer' || rel === 'Mañana') return `${rel} · ${larga}`;
  const anio = fechas.partes(f).anio;
  const conAnio = anio !== fechas.partes(hoy).anio ? `${larga} de ${anio}` : larga;
  return conAnio.charAt(0).toUpperCase() + conAnio.slice(1);
}
