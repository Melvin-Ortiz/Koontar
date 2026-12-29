// Inicio: un número protagonista (lo disponible para gastar hasta el próximo cobro), lo que
// viene en 7 días, avisos, metas y el mes. La vista completa añade tendencia y cuentas.
import { comparar, esCero, fechas, negar, proporcion } from '@koontar/core';
import { AtajoAnotar, ParaTi } from '@/features/parati/ParaTi';
import { rutaAviso } from '@/features/ajustes/logica';
import { TarjetaViaje } from '@/features/viajes/TarjetaViaje';
import { router } from 'expo-router';
import { View } from 'react-native';

import {
  useAvisos,
  useCategorias,
  useCuentas,
  useFavoritos,
  useInicio,
  useSerie,
  useViajes,
} from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { Evento } from '@/lib/tipos';
import {
  Barra,
  Boton,
  BotonIcono,
  Esqueleto,
  Fila,
  Kpi,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { GraficoBarras } from '@/ui/graficos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const ICONO_EVENTO: Record<Evento['tipo'], NombreIcono> = {
  cobro: 'briefcase',
  recurrente: 'repeat',
  corte_tarjeta: 'credit-card',
  pago_tarjeta: 'calendar',
  cuota_prestamo: 'bank',
  cuota_san: 'users-three',
  turno_san: 'hand-coins',
  meta: 'target',
  vence_certificado: 'hourglass',
};

function rutaEvento(e: Evento): string | null {
  if (!e.ref_id) return null;
  if (
    e.tipo === 'corte_tarjeta' ||
    e.tipo === 'pago_tarjeta' ||
    e.tipo === 'cuota_prestamo' ||
    e.tipo === 'vence_certificado'
  )
    return `/cuenta/${e.ref_id}`;
  if (e.tipo === 'cuota_san' || e.tipo === 'turno_san') return `/san/${e.ref_id}`;
  if (e.tipo === 'meta') return `/meta/${e.ref_id}`;
  if (e.tipo === 'recurrente') return '/recurrentes';
  return null;
}

function saludo(nombre: string | null): string {
  const h = new Date().getHours();
  const parte = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return nombre ? `${parte}, ${nombre.split(' ')[0]}` : parte;
}

export default function Inicio() {
  const t = useTema();
  const v = useVentana();
  const { perfil, completa, moneda, hoy } = useEspacio();
  const q = useInicio();
  const avisos = useAvisos();
  const viajes = useViajes();
  const deViaje = (viajes.data ?? []).filter((x) => x.desde <= hoy && hoy <= x.hasta);

  const cabecera = (
    <Cabecera
      titulo={saludo(perfil.nombre)}
      subtitulo={fechas.larga(hoy).replace(/^./, (c) => c.toUpperCase())}
      acciones={
        !v.amplia ? (
          <>
            <BotonIcono icono="bell" etiqueta="Avisos" alPresionar={() => router.push('/avisos')} />
            <BotonIcono
              icono="user-circle"
              etiqueta="Ajustes y perfil"
              alPresionar={() => router.push('/ajustes')}
            />
          </>
        ) : undefined
      }
    />
  );

  if (q.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={180} radio={t.radio.xl} />
        <Esqueleto alto={120} radio={t.radio.lg} />
        <Esqueleto alto={220} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }
  const d = q.data;
  const sinLeer = (avisos.data ?? []).filter((a) => !a.leido_en).slice(0, 3);
  const negativo = comparar(d.disponible, '0') < 0;

  const heroe = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
        {d.proximo_cobro ? 'Disponible para gastar hasta tu cobro' : 'Disponible para gastar'}
      </Texto>
      <Monto
        valor={d.disponible}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: negativo ? t.c.peligroSobreTinta : t.c.sobreTinta }}
        decimales={false}
      />
      {d.por_dia && d.dias_hasta_cobro && d.proximo_cobro ? (
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {negativo
            ? 'Lo comprometido supera lo que tienes. Revisa lo que viene.'
            : `Unos ${textoMonto(d.por_dia, moneda, { decimales: false })} por día durante ${d.dias_hasta_cobro} ${d.dias_hasta_cobro === 1 ? 'día' : 'días'}. Cobras ${fechas.plazo(d.proximo_cobro, d.hoy)}.`}
        </Texto>
      ) : null}
      {completa || !esCero(d.comprometido) || !esCero(d.apartado_metas) ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl, marginTop: t.esp.xs }}
        >
          <Desglose etiqueta="En tus cuentas" valor={d.saldo_disponible} moneda={moneda} />
          {!esCero(d.comprometido) ? (
            <Desglose etiqueta="Ya comprometido" valor={d.comprometido} moneda={moneda} menos />
          ) : null}
          {!esCero(d.apartado_metas) ? (
            <Desglose etiqueta="Apartado en metas" valor={d.apartado_metas} moneda={moneda} menos />
          ) : null}
        </View>
      ) : null}
    </Tarjeta>
  );

  const porConfirmar =
    d.por_confirmar > 0 ? (
      <Tarjeta
        alPresionar={() =>
          router.push({ pathname: '/movimientos', params: { por_confirmar: '1' } })
        }
        etiqueta="Ver movimientos por confirmar"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icono nombre="check-circle" tamano={24} color={t.c.primario} />
          <View style={{ flex: 1 }}>
            <Texto rol="cuerpoFuerte">
              {d.por_confirmar === 1
                ? '1 movimiento por confirmar'
                : `${d.por_confirmar} movimientos por confirmar`}
            </Texto>
            <Texto rol="nota" tono="suave">
              Son pagos fijos que llegaron. No cuentan hasta que los confirmes.
            </Texto>
          </View>
          <Icono nombre="caret-right" tamano={18} color={t.c.textoTenue} />
        </View>
      </Tarjeta>
    ) : null;

  const proximos = (
    <Seccion
      titulo="Próximos 7 días"
      accion={
        completa
          ? { etiqueta: 'Ver flujo', alPresionar: () => router.push('/analisis') }
          : undefined
      }
    >
      {d.proximos.length === 0 ? (
        <Fila
          titulo="Nada programado esta semana"
          subtitulo="Agrega tus pagos fijos para verlos venir."
          icono="calendar"
          alPresionar={() => router.push('/recurrentes')}
        />
      ) : (
        d.proximos.slice(0, completa ? 8 : 5).map((e, k) => {
          const ruta = rutaEvento(e);
          return (
            <Fila
              key={`${e.tipo}-${e.ref_id}-${e.fecha}-${k}`}
              icono={ICONO_EVENTO[e.tipo]}
              titulo={e.titulo}
              subtitulo={fechas.relativa(e.fecha, d.hoy)}
              valor={
                e.monto ? (
                  <Monto
                    valor={e.monto}
                    moneda={e.moneda}
                    tipo={comparar(e.monto, '0') > 0 ? 'entrada' : 'salida'}
                  />
                ) : undefined
              }
              alPresionar={ruta ? () => router.push(ruta as never) : undefined}
            />
          );
        })
      )}
    </Seccion>
  );

  const metas =
    d.metas.length > 0 ? (
      <Seccion
        titulo="Metas"
        accion={{ etiqueta: 'Ver todas', alPresionar: () => router.push('/plan') }}
      >
        {d.metas.map((m) => (
          <Fila
            key={m.id}
            icono={m.icono}
            titulo={m.nombre}
            subtitulo={`${textoMonto(m.apartado, moneda, { decimales: false })} de ${textoMonto(m.objetivo, moneda, { decimales: false })}`}
            fin={
              <View style={{ width: 80 }}>
                <Barra
                  valor={proporcion(m.apartado, m.objetivo)}
                  tono="entrada"
                  etiqueta={`${m.nombre}: ${Math.round(proporcion(m.apartado, m.objetivo) * 100)} %`}
                />
              </View>
            }
            alPresionar={() => router.push(`/meta/${m.id}`)}
          />
        ))}
      </Seccion>
    ) : null;

  const mes = (
    <Seccion titulo={`Este mes · ${fechas.nombreMes(d.hoy)}`} sinCaja>
      <Tarjeta>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
          <Kpi
            etiqueta="Entró"
            valor={
              <Monto
                valor={d.mes.ingresos}
                moneda={moneda}
                tipo="entrada"
                signo={false}
                rol="cifraGrande"
                decimales={false}
              />
            }
          />
          <Kpi
            etiqueta="Gastaste"
            valor={
              <Monto valor={d.mes.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />
            }
          />
          {completa ? (
            <Kpi
              etiqueta="Te quedó"
              valor={
                <Monto
                  valor={d.mes.neto}
                  moneda={moneda}
                  rol="cifraGrande"
                  decimales={false}
                  tipo={comparar(d.mes.neto, '0') < 0 ? 'peligro' : 'neutro'}
                />
              }
              nota={`${d.mes.movimientos} movimientos`}
            />
          ) : null}
        </View>
        <View style={{ marginTop: t.esp.lg }}>
          <Boton
            variante="secundario"
            tamano="sm"
            etiqueta="Ver en qué se fue"
            icono="chart-pie"
            alPresionar={() => router.push('/analisis')}
          />
        </View>
      </Tarjeta>
    </Seccion>
  );

  const avisosSeccion =
    sinLeer.length > 0 ? (
      <Seccion
        titulo="Avisos"
        accion={{ etiqueta: 'Ver todos', alPresionar: () => router.push('/avisos') }}
      >
        {sinLeer.map((a) => (
          <Fila
            key={a.id}
            icono="bell"
            titulo={a.titulo}
            subtitulo={a.cuerpo}
            alPresionar={() => router.push((rutaAviso(a.ruta) ?? '/avisos') as never)}
          />
        ))}
      </Seccion>
    ) : null;

  const columnaPrincipal = (
    <View style={{ gap: t.esp.xl, flex: v.grande ? 7 : undefined, minWidth: 0 }}>
      {heroe}
      {deViaje.map((x) => (
        <TarjetaViaje key={x.id} v={x} />
      ))}
      <View style={{ gap: t.esp.lg }}>
        <AtajoAnotar />
        {d.tiene_movimientos ? <Favoritos /> : null}
      </View>
      {porConfirmar}
      {!d.tiene_movimientos ? <PrimerosPasos /> : v.grande ? null : <ParaTi />}
      {proximos}
      {v.grande ? null : avisosSeccion}
      {v.grande ? null : metas}
      {mes}
      {completa ? <PanelCompleto /> : null}
    </View>
  );

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          {columnaPrincipal}
          <View style={{ flex: 4, gap: t.esp.xl, minWidth: 300 }}>
            {d.tiene_movimientos ? <ParaTi /> : null}
            {avisosSeccion}
            {metas ?? (
              <Seccion titulo="Metas">
                <Fila
                  icono="target"
                  titulo="Crea tu primera meta"
                  subtitulo="Empieza por un fondo de emergencia."
                  alPresionar={() => router.push('/meta/nueva')}
                />
              </Seccion>
            )}
            <CuentasResumen />
          </View>
        </View>
      ) : (
        columnaPrincipal
      )}
    </Pantalla>
  );
}

function Desglose({
  etiqueta,
  valor,
  moneda,
  menos,
}: {
  etiqueta: string;
  valor: string;
  moneda: string;
  menos?: boolean;
}) {
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.75 }}>
        {etiqueta}
      </Texto>
      <Texto rol="cifra" tono="sobreTinta">
        {textoMonto(menos && !esCero(valor) ? negar(valor) : valor, moneda, { decimales: false })}
      </Texto>
    </View>
  );
}

/** Registrar en un toque desde los favoritos ("Colmado", "Pasaje", "Recarga"). */
function Favoritos() {
  const t = useTema();
  const f = useFavoritos();
  const cats = useCategorias();
  if (!f.data?.length) return null;
  return (
    <View style={{ gap: t.esp.sm }}>
      <Texto rol="subtitulo">Registrar rápido</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
        {f.data.slice(0, 6).map((x) => {
          const c = cats.data?.find((k) => k.id === x.categoria_id);
          return (
            <Boton
              key={x.id}
              variante="secundario"
              tamano="sm"
              icono={(c?.icono as NombreIcono) ?? 'tag'}
              etiqueta={x.nombre}
              alPresionar={() =>
                router.push({ pathname: '/registrar', params: { favorito: x.id } })
              }
            />
          );
        })}
      </View>
    </View>
  );
}

/** Primeros pasos: desaparece cuando hay movimientos. */
function PrimerosPasos() {
  return (
    <Seccion titulo="Primeros pasos">
      <Fila
        icono="plus-circle"
        titulo="Anota tu primer gasto"
        subtitulo="Toma tres toques."
        alPresionar={() => router.push('/registrar')}
      />
      <Fila
        icono="target"
        titulo="Empieza tu fondo de emergencia"
        subtitulo="La primera meta que recomendamos."
        alPresionar={() => router.push({ pathname: '/meta/nueva', params: { tipo: 'emergencia' } })}
      />
      <Fila
        icono="repeat"
        titulo="Agrega tus pagos fijos"
        subtitulo="Luz, internet, alquiler: así sabes lo que viene."
        alPresionar={() => router.push('/recurrentes')}
      />
      <Fila
        icono="bell"
        titulo="Activa los avisos"
        subtitulo="Cortes de tarjeta, cuotas y facturas a tiempo."
        alPresionar={() => router.push('/ajustes/avisos')}
      />
    </Seccion>
  );
}

/** Vista completa: tendencia de 6 meses. */
function PanelCompleto() {
  const t = useTema();
  const { moneda } = useEspacio();
  const s = useSerie(6);
  if (!s.data) return null;
  return (
    <Seccion titulo="Tendencia" sinCaja>
      <Tarjeta>
        <GraficoBarras
          etiquetas={s.data.map((x) => fechas.nombreMesCorto(x.mes))}
          series={[
            { nombre: 'Entró', color: t.c.entrada },
            { nombre: 'Gastaste', color: t.c.textoTenue },
          ]}
          valores={[s.data.map((x) => x.ingresos), s.data.map((x) => x.gastos)]}
          resumen={`Ingresos y gastos de los últimos 6 meses en ${moneda}.`}
        />
      </Tarjeta>
    </Seccion>
  );
}

function CuentasResumen() {
  const c = useCuentas();
  const { moneda } = useEspacio();
  if (!c.data) return null;
  const liquidas = c.data
    .filter((x) => ['efectivo', 'banco', 'ahorro', 'tarjeta'].includes(x.tipo))
    .slice(0, 6);
  return (
    <Seccion
      titulo="Cuentas"
      accion={{ etiqueta: 'Ver todas', alPresionar: () => router.push('/patrimonio') }}
    >
      {liquidas.map((x) => (
        <Fila
          key={x.id}
          icono={
            x.tipo === 'efectivo'
              ? 'money'
              : x.tipo === 'tarjeta'
                ? 'credit-card'
                : x.tipo === 'ahorro'
                  ? 'piggy-bank'
                  : 'bank'
          }
          titulo={x.nombre}
          valor={<Monto valor={x.saldo} moneda={x.moneda} />}
          valorSub={
            x.moneda !== moneda
              ? x.valor_base == null
                ? 'Falta la tasa'
                : textoMonto(x.valor_base, moneda, { decimales: false })
              : undefined
          }
          subtitulo={x.principal ? 'Cuenta principal' : undefined}
          alPresionar={() => router.push(`/cuenta/${x.id}`)}
        />
      ))}
    </Seccion>
  );
}
