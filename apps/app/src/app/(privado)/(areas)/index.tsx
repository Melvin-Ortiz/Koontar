// Inicio: un número protagonista (lo disponible para gastar hasta el próximo cobro), lo que
// viene en 7 días, avisos, metas y el mes. La vista completa añade tendencia y cuentas.
import { comparar, esCero, fechas, negar, proporcion } from '@koontar/core';
import { GUIAS } from '@/features/ayuda/guias';
import { AtajoAnotar, ParaTi } from '@/features/parati/ParaTi';
import { montoPorCobro } from '@/features/analisis/logica';
import { Balance } from '@/features/analisis/Balance';
import { ICONO_AVISO, rutaAviso, textoAviso } from '@/features/ajustes/logica';
import { useGuia } from '@/features/ayuda/estado';
import { AvisoNovedades } from '@/features/ayuda/Novedades';
import { PrimerosPasos } from '@/features/ayuda/PrimerosPasos';
import { HojaOferta, LineaOferta, useOfertas } from '@/features/ofertas/Ofertas';
import { TarjetaViaje } from '@/features/viajes/TarjetaViaje';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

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
import { imagenDe } from '@/features/perfil/avatares';
import {
  Acciones,
  Avatar,
  Barra,
  BotonIcono,
  Esqueleto,
  FichaIcono,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
  CifraTexto,
  LineaMontos,
  Reparto,
} from '@/ui/componentes';
import { Monto, textoMonto, TituloConOjo } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { GraficoBarras } from '@/ui/graficos';
import { Parejas } from '@/ui/Parejas';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { Tocable } from '@/ui/movimiento';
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
  programado: 'calendar',
  por_confirmar: 'clock',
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
  if (e.tipo === 'programado' || e.tipo === 'por_confirmar') return `/movimiento/${e.ref_id}`;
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
  const { perfil, espacio, completa, moneda, hoy } = useEspacio();
  const q = useInicio();
  const avisos = useAvisos();
  const viajes = useViajes();
  const ofertas = useOfertas();
  const guia = useGuia(espacio.id);
  const deViaje = (viajes.data ?? []).filter((x) => x.desde <= hoy && hoy <= x.hasta);

  const hayNuevos = (avisos.data ?? []).some((a) => !a.leido_en);
  const cabecera = (
    <Cabecera
      titulo={saludo(perfil.nombre)}
      subtitulo={fechas.larga(hoy).replace(/^./, (c) => c.toUpperCase())}
      acciones={
        !v.amplia ? (
          <>
            <BotonIcono
              relieve
              icono="bell"
              etiqueta={hayNuevos ? 'Avisos, hay nuevos' : 'Avisos'}
              punto={hayNuevos}
              alPresionar={() => router.push('/avisos')}
            />
            <Tocable
              accessibilityRole="button"
              accessibilityLabel="Ajustes y perfil"
              hitSlop={6}
              hundir={0.9}
              onPress={() => router.push('/ajustes')}
            >
              <Avatar nombre={perfil.nombre ?? ''} imagen={imagenDe(perfil.avatar)} tamano={44} />
            </Tocable>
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
    <Tarjeta
      tono="tinta"
      panel="inicio"
      estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}
    >
      <TituloConOjo guia={GUIAS.puedesGastar}>Puedes gastar</TituloConOjo>
      <Monto
        valor={d.disponible}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        corre
        estilo={{ color: negativo ? t.c.peligroSobreTinta : t.c.sobreTinta }}
        decimales={false}
      />
      {d.por_dia && d.dias_hasta_cobro && d.proximo_cobro ? (
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {negativo
            ? 'Te falta para lo que viene'
            : esCero(d.saldo_disponible)
              ? 'Di cuánto tienes hoy y lo calculamos.'
              : `${d.dias_hasta_cobro > 1 ? `${textoMonto(d.por_dia, moneda, { decimales: false })} por día. ` : ''}Cobras ${fechas.plazo(d.proximo_cobro, d.hoy)}.`}
        </Texto>
      ) : null}
      {completa || !esCero(d.comprometido) || !esCero(d.apartado_metas) ? (
        <Reparto>
          <Desglose etiqueta="En tus cuentas" valor={d.saldo_disponible} moneda={moneda} />
          {!esCero(d.comprometido) ? (
            <Desglose etiqueta="Para tus pagos" valor={d.comprometido} moneda={moneda} menos />
          ) : null}
          {!esCero(d.apartado_metas) ? (
            <Desglose etiqueta="Para tus metas" valor={d.apartado_metas} moneda={moneda} menos />
          ) : null}
        </Reparto>
      ) : null}
    </Tarjeta>
  );

  // El aviso de muestra es de algo suyo, si hay un pago cerca.
  const pago = d.proximos.find((e) => e.tipo !== 'cobro');
  const ejemplo = pago
    ? {
        titulo: pago.titulo.replace(/^Cuota (· |de )/, ''),
        cuerpo: `Se paga ${fechas.relativa(pago.fecha, d.hoy).toLowerCase()}.`,
      }
    : { titulo: 'Tu tarjeta corta mañana', cuerpo: 'Paga antes y no cobran intereses.' };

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
              Toca para revisarlos
            </Texto>
          </View>
          <Icono nombre="caret-right" tamano={18} color={t.c.textoTenue} />
        </View>
      </Tarjeta>
    ) : null;

  const porCobro = montoPorCobro(espacio.salario_mensual, espacio.frecuencia_cobro);
  const proximos = (
    <Seccion
      titulo="Próximos 7 días"
      accion={
        completa
          ? { etiqueta: 'Ver lo que viene', alPresionar: () => router.push('/analisis') }
          : undefined
      }
    >
      {d.proximos.length === 0 ? (
        <Fila
          titulo="Nada programado esta semana"
          subtitulo="Agrega tus pagos fijos"
          icono="calendar"
          alPresionar={() => router.push('/recurrentes')}
        />
      ) : (
        d.proximos.slice(0, completa ? 8 : 5).map((e, k) => {
          // El cobro no trae monto: con el sueldo puesto se estima; sin él, al tocarlo se pone.
          const cobro = e.tipo === 'cobro' && !e.monto;
          const valor = cobro ? porCobro : e.monto;
          const ruta = cobro ? '/ajustes/perfil?ver=cobro' : rutaEvento(e);
          return (
            <Fila
              key={`${e.tipo}-${e.ref_id}-${e.fecha}-${k}`}
              icono={ICONO_EVENTO[e.tipo]}
              titulo={e.titulo.replace(/^Cuota (· |de )/, '')}
              subtitulo={`${/^Cuota (· |de )/.test(e.titulo) ? 'Cuota · ' : ''}${fechas.relativa(e.fecha, d.hoy)}${cobro ? (valor ? ' · estimado' : ' · di cuánto ganas') : ''}`}
              valor={
                valor ? (
                  <Monto
                    valor={valor}
                    moneda={e.moneda}
                    tipo={comparar(valor, '0') > 0 ? 'entrada' : 'salida'}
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
        {d.metas.map((m) => {
          const parte = proporcion(m.apartado, m.objetivo);
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.nombre}: ${Math.round(parte * 100)} %`}
              onPress={() => router.push(`/meta/${m.id}`)}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.esp.md,
                paddingHorizontal: t.esp.lg,
                paddingVertical: 12,
                backgroundColor: pressed || hovered ? t.c.superficieAlt : 'transparent',
              })}
            >
              <FichaIcono nombre={m.icono} />
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Texto lineas={2}>{m.nombre}</Texto>
                  </View>
                  <Texto rol="cifra">{`${Math.round(parte * 100)} %`}</Texto>
                </View>
                <Barra
                  valor={parte}
                  tono="entrada"
                  motiva
                  etiqueta={`${m.nombre}: ${Math.round(parte * 100)} %`}
                />
                <LineaMontos
                  texto={`${textoMonto(m.apartado, moneda, { decimales: false })} de ${textoMonto(m.objetivo, moneda, { decimales: false })}`}
                />
              </View>
            </Pressable>
          );
        })}
      </Seccion>
    ) : null;

  const mes = (
    <Seccion
      titulo="Este mes"
      accion={{ etiqueta: 'Ver análisis', alPresionar: () => router.push('/analisis') }}
      sinCaja
    >
      <Tarjeta>
        <Balance entro={d.mes.ingresos} salio={d.mes.gastos} moneda={moneda} />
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
            icono={ICONO_AVISO[a.tipo as keyof typeof ICONO_AVISO] ?? 'bell'}
            titulo={textoAviso(a).titulo}
            subtitulo={textoAviso(a).cuerpo}
            alPresionar={() => router.push((rutaAviso(a.ruta) ?? '/avisos') as never)}
          />
        ))}
      </Seccion>
    ) : null;

  const principal = [
    heroe,
    d.tiene_movimientos ? null : <PrimerosPasos key="pasos" />,
    ...deViaje.map((x) => <TarjetaViaje key={x.id} v={x} />),
    <View key="anotar" style={{ gap: t.esp.lg }}>
      <AtajoAnotar />
      {d.tiene_movimientos ? <Favoritos /> : null}
    </View>,
    porConfirmar,
    d.tiene_movimientos ? <PrimerosPasos key="pasos" /> : null,
    !d.tiene_movimientos ? null : ofertas.linea ? (
      <LineaOferta key="oferta" o={ofertas} />
    ) : (
      <AvisoNovedades key="oferta" />
    ),
  ];
  const elMes = esCero(d.mes.ingresos) && esCero(d.mes.gastos) ? null : mes;
  const mas = completa ? <PanelCompleto key="completo" /> : null;
  const paraTi = d.tiene_movimientos ? <ParaTi key="para-ti" /> : null;

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      {cabecera}
      {/* A quien acaba de llegar le toca primero la bienvenida. */}
      {d.tiene_movimientos || guia.bienvenida ? <HojaOferta o={ofertas} ejemplo={ejemplo} /> : null}
      {v.grande ? (
        <Parejas
          partes={[7, 5]}
          minimoDerecha={300}
          izquierda={[...principal, proximos, elMes, mas]}
          derecha={[
            paraTi,
            avisosSeccion,
            <CuentasResumen key="cuentas" />,
            metas ?? (
              <Seccion titulo="Metas">
                <Fila
                  icono="target"
                  titulo="Crea tu primera meta"
                  alPresionar={() => router.push('/meta/nueva')}
                />
              </Seccion>
            ),
          ]}
        />
      ) : (
        <View style={{ gap: t.esp.xl }}>
          {principal}
          {paraTi}
          {proximos}
          {avisosSeccion}
          {metas}
          {elMes}
          {mas}
        </View>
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
  const t = useTema();
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="nota" tono="sobreTintaSuave">
        {etiqueta}
      </Texto>
      <CifraTexto
        valor={textoMonto(menos && !esCero(valor) ? negar(valor) : valor, moneda, {
          decimales: false,
        })}
        color={t.c.sobreTinta}
      />
    </View>
  );
}

/** Registrar en un toque desde los favoritos ("Colmado", "Pasaje", "Recarga"). */
function Favoritos() {
  const f = useFavoritos();
  const cats = useCategorias();
  // El atajo de una categoría archivada abriría un gasto que no se puede guardar.
  const vivos = (f.data ?? []).filter(
    (x) => !cats.data?.find((k) => k.id === x.categoria_id)?.archivada_en,
  );
  if (!vivos.length) return null;
  return (
    <Acciones
      iguales
      opciones={vivos.slice(0, 4).map((x) => {
        const c = cats.data?.find((k) => k.id === x.categoria_id);
        return {
          etiqueta: x.nombre,
          icono: (c?.icono as NombreIcono) ?? 'tag',
          deCategoria: true,
          alPresionar: () => router.push({ pathname: '/registrar', params: { favorito: x.id } }),
        };
      })}
    />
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
          largas={s.data.map((x) => fechas.nombreMes(x.mes))}
          formato={(m) => textoMonto(m, moneda, { decimales: false })}
          diferencia={{ positiva: 'Te quedó', negativa: 'De más' }}
          series={[
            { nombre: 'Entró', color: t.c.entrada },
            { nombre: 'Gastaste', color: t.c.series[0], patron: 'rayado' },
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
