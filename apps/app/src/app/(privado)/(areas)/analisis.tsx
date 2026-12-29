// Análisis: en qué se va el dinero y hacia dónde va. Ingresos contra gastos por mes, gastos
// por categoría comparados con el periodo anterior, "¿Llego a fin de mes?", la salud
// financiera y las calculadoras. La vista completa añade el detalle de cada bloque.
import { calcularSalud, comparar, esCero, fechas, proporcion, restar } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import {
  PERIODOS,
  compararCategorias,
  finDeMes,
  fraseVariacion,
  ingresoEsperado,
  nombreAnterior,
  rango,
  tasasVigentes,
  variacion,
  type Periodo,
} from '@/features/analisis/logica';
import { useCobros } from '@/features/cobros/datos';
import { totalAlMes } from '@/features/cobros/logica';
import { useCostos } from '@/features/costos/datos';
import { resumir as resumirCostos } from '@/features/costos/logica';
import { GUIA_SALUD, TEXTO_CONFIANZA, TEXTO_NIVEL } from '@/features/analisis/salud';
import {
  useCategorias,
  useEventos,
  useIndicadores,
  useInicio,
  usePresupuesto,
  useResumen,
  useSerie,
  useTasas,
} from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Aviso,
  Barra,
  Boton,
  Esqueleto,
  Fila,
  Insignia,
  Kpi,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { BarrasHorizontales, GraficoBarras, GraficoLinea } from '@/ui/graficos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function Analisis() {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const r = rango(periodo, hoy);

  const selector = (
    <Segmentado
      etiqueta="Periodo del análisis"
      opciones={PERIODOS}
      valor={periodo}
      alCambiar={setPeriodo}
    />
  );
  const subtitulo =
    periodo === 'mes'
      ? fechas.nombreMes(hoy).replace(/^./, (c) => c.toUpperCase())
      : `Del ${fechas.corta(r.desde, hoy)} al ${fechas.corta(r.hasta, hoy)}`;

  const flujo = <IngresosGastos periodo={periodo} />;
  const categorias = <GastosPorCategoria periodo={periodo} />;
  const fin = <LlegoAFinDeMes />;
  const salud = <SaludResumen />;
  const vigila = <Vigila />;
  const herramientas = <Herramientas />;

  return (
    <Pantalla>
      <Cabecera titulo="Análisis" subtitulo={subtitulo} />
      {selector}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 7, gap: t.esp.xl, minWidth: 0 }}>
            {flujo}
            {categorias}
          </View>
          <View style={{ flex: 5, gap: t.esp.xl, minWidth: 320 }}>
            {fin}
            {vigila}
            {salud}
            {herramientas}
          </View>
        </View>
      ) : (
        <>
          {flujo}
          {fin}
          {categorias}
          {vigila}
          {salud}
          {herramientas}
        </>
      )}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ ingresos y gastos

function IngresosGastos({ periodo }: { periodo: Periodo }) {
  const t = useTema();
  const { hoy, moneda, completa } = useEspacio();
  const r = rango(periodo, hoy);
  const serie = useSerie(r.meses);
  const actual = useResumen(r.desde, r.hasta);
  const anterior = useResumen(r.antDesde, r.antHasta);
  const { formato, oculto } = useFormato(moneda);

  if (actual.isPending) {
    return (
      <Seccion titulo="Lo que entró y lo que gastaste" sinCaja>
        <Esqueleto alto={260} radio={t.radio.lg} />
      </Seccion>
    );
  }
  if (actual.isError) {
    return (
      <Seccion titulo="Lo que entró y lo que gastaste" sinCaja>
        <EstadoError error={actual.error} alReintentar={() => void actual.refetch()} enLinea />
      </Seccion>
    );
  }
  const d = actual.data;
  if (d.movimientos === 0 && esCero(d.ingresos) && esCero(d.gastos)) {
    return (
      <Seccion titulo="Lo que entró y lo que gastaste" sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-analisis"
            icono="chart-bar"
            titulo="Todavía no hay movimientos en este periodo"
            texto="Cuando anotes tus gastos e ingresos, aquí verás en qué se va tu dinero y cómo cambia mes a mes."
            accion={{
              etiqueta: 'Anotar un gasto',
              icono: 'plus',
              alPresionar: () => router.push('/registrar'),
            }}
          />
        </Tarjeta>
      </Seccion>
    );
  }
  const vg = anterior.data ? variacion(d.gastos, anterior.data.gastos) : null;
  const negativo = comparar(d.neto, '0') < 0;
  return (
    <Seccion titulo="Lo que entró y lo que gastaste" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
          <Kpi
            etiqueta="Entró"
            valor={
              <Monto
                valor={d.ingresos}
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
            valor={<Monto valor={d.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />}
            nota={vg ? fraseVariacion(vg, nombreAnterior(periodo)) : undefined}
          />
          <Kpi
            etiqueta={negativo ? 'Gastaste de más' : 'Te quedó'}
            valor={
              <Monto
                valor={d.neto}
                moneda={moneda}
                rol="cifraGrande"
                decimales={false}
                tipo={negativo ? 'peligro' : 'neutro'}
              />
            }
            nota={
              negativo
                ? 'Gastaste más de lo que entró.'
                : completa
                  ? `${d.movimientos} movimientos`
                  : undefined
            }
            tonoNota={negativo ? 'peligro' : undefined}
          />
        </View>
        {completa && !esCero(d.gastos) ? (
          <View style={{ gap: t.esp.sm }}>
            <Texto rol="etiqueta" tono="suave">
              Pagos fijos y gastos del día a día
            </Texto>
            <Barra
              valor={proporcion(d.fijos, d.gastos)}
              etiqueta={`Pagos fijos: ${Math.round(proporcion(d.fijos, d.gastos) * 100)} % de tus gastos`}
            />
            <Texto rol="nota" tono="tenue">
              {`Fijos: ${formato(d.fijos)} (${Math.round(proporcion(d.fijos, d.gastos) * 100)} %). Del día a día: ${formato(d.flexibles)}.`}
            </Texto>
          </View>
        ) : null}
        {serie.isPending ? (
          <Esqueleto alto={200} />
        ) : serie.isError ? (
          <EstadoError error={serie.error} alReintentar={() => void serie.refetch()} enLinea />
        ) : oculto ? (
          <Texto rol="nota" tono="tenue">
            Los montos están ocultos, así que el gráfico también. Puedes mostrarlos en Ajustes,
            Apariencia.
          </Texto>
        ) : (
          <GraficoBarras
            etiquetas={serie.data.map((x) => fechas.nombreMesCorto(x.mes))}
            series={[
              { nombre: 'Entró', color: t.c.entrada },
              { nombre: 'Gastaste', color: t.c.textoTenue, patron: 'rayado' },
            ]}
            valores={[serie.data.map((x) => x.ingresos), serie.data.map((x) => x.gastos)]}
            resumen={serie.data
              .map(
                (x) =>
                  `${fechas.nombreMes(x.mes)}: entró ${formato(x.ingresos)} y gastaste ${formato(x.gastos)}`,
              )
              .join('. ')}
          />
        )}
      </Tarjeta>
    </Seccion>
  );
}

// ------------------------------------------------------------------ categorías

function GastosPorCategoria({ periodo }: { periodo: Periodo }) {
  const t = useTema();
  const { hoy, moneda, completa } = useEspacio();
  const r = rango(periodo, hoy);
  const actual = useResumen(r.desde, r.hasta);
  const anterior = useResumen(r.antDesde, r.antHasta);
  const cats = useCategorias();
  const { formato } = useFormato(moneda);
  const titulo =
    periodo === 'mes' ? 'En qué gastaste este mes' : `En qué gastaste en ${r.meses} meses`;

  const filas = useMemo(
    () =>
      actual.data
        ? compararCategorias(actual.data.categorias, anterior.data?.categorias ?? [])
        : [],
    [actual.data, anterior.data],
  );

  if (actual.isPending || cats.isPending) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <Esqueleto alto={220} radio={t.radio.lg} />
      </Seccion>
    );
  }
  if (actual.isError || cats.isError) {
    const e = actual.error ?? cats.error;
    return (
      <Seccion titulo={titulo} sinCaja>
        <EstadoError
          error={e}
          enLinea
          alReintentar={() => {
            void actual.refetch();
            void cats.refetch();
          }}
        />
      </Seccion>
    );
  }
  if (filas.length === 0) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            ilustracion="vacio-analisis"
            icono="chart-pie"
            titulo="Sin gastos en este periodo"
            texto="Cuando anotes un gasto con su categoría, verás aquí cuánto se lleva cada una."
            accion={{
              etiqueta: 'Anotar un gasto',
              icono: 'plus',
              alPresionar: () => router.push('/registrar'),
            }}
          />
        </Tarjeta>
      </Seccion>
    );
  }
  const porId = new Map((cats.data ?? []).map((c) => [c.id, c]));
  const anteriorNombre = nombreAnterior(periodo);
  const maximo = completa ? undefined : 5;
  return (
    <Seccion
      titulo={titulo}
      sinCaja
      accion={{
        etiqueta: 'Ver movimientos',
        alPresionar: () =>
          router.push({
            pathname: '/movimientos',
            params: { desde: r.desde, hasta: r.hasta },
          } as never),
      }}
    >
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <BarrasHorizontales
          moneda={moneda}
          formato={(m) => formato(m)}
          maximo={maximo}
          filas={filas.map((f) => {
            const c = porId.get(f.categoria_id);
            const vr = variacion(f.total, f.anterior);
            return {
              clave: f.categoria_id,
              nombre: c?.nombre ?? 'Otra categoría',
              valor: f.total,
              icono: <Icono nombre={c?.icono ?? 'tag'} tamano={20} color={t.c.textoSuave} />,
              nota: anterior.data
                ? vr.direccion === 'sube' || vr.direccion === 'baja'
                  ? `${vr.direccion === 'sube' ? 'Sube' : 'Baja'} ${vr.pct} % frente a ${anteriorNombre} (${formato(f.anterior)}).`
                  : fraseVariacion(vr, anteriorNombre)
                : undefined,
            };
          })}
        />
        {maximo && filas.length > maximo ? (
          <Texto rol="nota" tono="tenue">
            {`Y ${filas.length - maximo} categorías más. Cambia a la vista completa en Ajustes para verlas todas.`}
          </Texto>
        ) : null}
      </Tarjeta>
    </Seccion>
  );
}

// ------------------------------------------------------------------ fin de mes

function LlegoAFinDeMes() {
  const t = useTema();
  const { hoy, moneda, completa, espacio } = useEspacio();
  const fin = fechas.finDeMes(hoy);
  const inicio = useInicio();
  const eventos = useEventos(hoy, fin);
  const ind = useIndicadores();
  const pres = usePresupuesto(fechas.inicioDeMes(hoy));
  const tasas = useTasas();
  const { formato } = useFormato(moneda);

  const cargando = inicio.isPending || eventos.isPending || ind.isPending;
  const error = inicio.error ?? eventos.error ?? ind.error;

  const resultado = useMemo(() => {
    if (!inicio.data || !eventos.data || !ind.data) return null;
    const esperado = ingresoEsperado(
      pres.data?.ingreso_esperado,
      espacio.salario_mensual,
      ind.data.ingreso_promedio,
    );
    const r = finDeMes({
      saldo: restar(String(inicio.data.saldo_disponible), String(inicio.data.apartado_metas)),
      eventos: eventos.data,
      hoy,
      monedaBase: moneda,
      tasas: tasasVigentes(tasas.data ?? []),
      ingresoEsperadoMes: esperado.monto,
      ingresosDelMes: inicio.data.mes.ingresos,
      gastoPromedio: ind.data.gasto_promedio,
      gastosDelMes: inicio.data.mes.gastos,
    });
    return {
      ...r,
      fuente: esperado.fuente,
      saldoHoy: restar(String(inicio.data.saldo_disponible), String(inicio.data.apartado_metas)),
    };
  }, [
    inicio.data,
    eventos.data,
    ind.data,
    pres.data,
    tasas.data,
    espacio.salario_mensual,
    hoy,
    moneda,
  ]);

  const titulo = '¿Llego a fin de mes?';
  if (cargando) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Seccion>
    );
  }
  if (error || !resultado) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <EstadoError
          error={error}
          enLinea
          alReintentar={() => {
            void inicio.refetch();
            void eventos.refetch();
            void ind.refetch();
          }}
        />
      </Seccion>
    );
  }
  const r = resultado;
  const faltante = comparar(r.final, '0') < 0;
  const tono = faltante ? 'peligro' : r.quedaNegativo ? 'aviso' : 'exito';
  const encabezado = faltante
    ? 'A este ritmo, no llegas'
    : r.quedaNegativo
      ? 'Llegas, pero con un día apretado'
      : 'Sí, llegas a fin de mes';
  const explicacion = faltante
    ? `Te faltarían unos ${formato(r.final.replace('-', ''))} el ${fechas.corta(fin, hoy)}. Revisa los gastos del día a día o los pagos que puedes mover.`
    : r.quedaNegativo
      ? `El ${fechas.corta(r.fechaMinimo, hoy)} tu saldo bajaría a ${formato(r.minimo)} antes de que entre tu dinero. Aparta para los pagos de esos días.`
      : `Te quedarían unos ${formato(r.final)} el ${fechas.corta(fin, hoy)}.`;
  const fuenteTexto =
    r.fuente === 'presupuesto'
      ? 'el ingreso esperado de tu presupuesto'
      : r.fuente === 'salario'
        ? 'tu salario mensual'
        : r.fuente === 'promedio'
          ? 'tu ingreso promedio'
          : null;

  return (
    <Seccion titulo={titulo} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <Icono
            nombre={faltante ? 'warning-circle' : r.quedaNegativo ? 'warning' : 'check-circle'}
            tamano={24}
            color={t.c[tono]}
          />
          <View style={{ flex: 1 }}>
            <Texto rol="subtitulo">{encabezado}</Texto>
          </View>
        </View>
        <Texto tono="suave">{explicacion}</Texto>
        <View style={{ gap: 0 }}>
          <Linea
            etiqueta="Tienes hoy para gastar"
            valor={<Monto valor={r.saldoHoy} moneda={moneda} decimales={false} />}
          />
          {!esCero(r.ingresoPendiente) ? (
            <Linea
              etiqueta="Falta por entrar"
              valor={
                <Monto
                  valor={r.ingresoPendiente}
                  moneda={moneda}
                  tipo="entrada"
                  decimales={false}
                />
              }
            />
          ) : null}
          {!esCero(r.comprometido) ? (
            <Linea
              etiqueta="Pagos programados"
              valor={<Monto valor={r.comprometido} moneda={moneda} decimales={false} />}
            />
          ) : null}
          {!esCero(r.gastoEstimado) ? (
            <Linea
              etiqueta={`Gasto del día a día estimado (${r.diasRestantes} ${r.diasRestantes === 1 ? 'día' : 'días'})`}
              valor={
                <Monto valor={r.gastoEstimado} moneda={moneda} tipo="salida" decimales={false} />
              }
            />
          ) : null}
          <Linea
            fuerte
            etiqueta={`Al ${fechas.corta(fin, hoy)}`}
            valor={
              <Monto
                valor={r.final}
                moneda={moneda}
                decimales={false}
                rol="cifraGrande"
                tipo={faltante ? 'peligro' : 'neutro'}
              />
            }
          />
        </View>
        {completa && r.puntos.length > 1 ? (
          <GraficoLinea
            puntos={r.puntos.map((p) => p.saldo)}
            etiquetas={r.puntos.map((p) => fechas.corta(p.fecha, hoy))}
            cero
            color={t.c.proyectado}
            marcas={
              r.quedaNegativo
                ? [
                    {
                      indice: Math.max(
                        0,
                        r.puntos.findIndex((p) => p.fecha === r.fechaMinimo),
                      ),
                      etiqueta: 'Punto más bajo',
                    },
                  ]
                : undefined
            }
            resumen={`Saldo proyectado día a día hasta el ${fechas.corta(fin, hoy)}. Empieza en ${formato(r.saldoHoy)} y termina en ${formato(r.final)}. El punto más bajo es ${formato(r.minimo)} el ${fechas.corta(r.fechaMinimo, hoy)}.`}
          />
        ) : null}
        <Texto rol="nota" tono="tenue">
          {fuenteTexto
            ? `Cuenta tus pagos programados, ${fuenteTexto} y lo que sueles gastar al mes. Es una estimación, no una promesa.`
            : 'Cuenta tus pagos programados y lo que sueles gastar. Agrega tu salario en Ajustes para que también cuente lo que vas a cobrar.'}
        </Texto>
        {!fuenteTexto ? (
          <Boton
            variante="secundario"
            tamano="sm"
            icono="briefcase"
            etiqueta="Agregar mi salario"
            alPresionar={() => router.push('/ajustes/perfil')}
          />
        ) : null}
      </Tarjeta>
    </Seccion>
  );
}

function Linea({
  etiqueta,
  valor,
  fuerte,
}: {
  etiqueta: string;
  valor: ReactNode;
  fuerte?: boolean;
}) {
  const t = useTema();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: t.esp.md,
        minHeight: 36,
        paddingTop: fuerte ? t.esp.sm : 0,
        borderTopWidth: fuerte ? 1 : 0,
        borderTopColor: t.c.divisor,
      }}
    >
      <View style={{ flex: 1 }}>
        <Texto rol={fuerte ? 'cuerpoFuerte' : 'etiqueta'} tono={fuerte ? 'normal' : 'suave'}>
          {etiqueta}
        </Texto>
      </View>
      {valor}
    </View>
  );
}

// ------------------------------------------------------------------ salud

function SaludResumen() {
  const t = useTema();
  const { completa } = useEspacio();
  const ind = useIndicadores();
  const titulo = 'Tu salud financiera';
  if (ind.isPending) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <Esqueleto alto={180} radio={t.radio.lg} />
      </Seccion>
    );
  }
  if (ind.isError) {
    return (
      <Seccion titulo={titulo} sinCaja>
        <EstadoError error={ind.error} enLinea alReintentar={() => void ind.refetch()} />
      </Seccion>
    );
  }
  const s = calcularSalud(ind.data);
  const nivel = TEXTO_NIVEL[s.nivel];
  if (s.confianza === 'baja') {
    return (
      <Seccion
        titulo={titulo}
        sinCaja
        accion={{ etiqueta: 'Cómo se calcula', alPresionar: () => router.push('/salud') }}
      >
        <Tarjeta estilo={{ gap: t.esp.xs }}>
          <Texto rol="subtitulo">Aún sin puntaje</Texto>
          <Texto rol="etiqueta" tono="suave">
            Anota tus ingresos y gastos de este mes y te damos tu primer puntaje.
          </Texto>
        </Tarjeta>
      </Seccion>
    );
  }
  return (
    <Seccion
      titulo={titulo}
      sinCaja
      accion={{ etiqueta: 'Ver detalle', alPresionar: () => router.push('/salud') }}
    >
      <Tarjeta
        estilo={{ gap: t.esp.md }}
        alPresionar={() => router.push('/salud')}
        etiqueta={`Salud financiera: ${s.score} de 100, ${nivel.titulo}. Ver detalle.`}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: t.esp.md, flexWrap: 'wrap' }}
        >
          <Texto rol="cifraHeroe">{String(s.score)}</Texto>
          <View style={{ paddingBottom: 8, gap: 4 }}>
            <Texto rol="etiqueta" tono="suave">
              de 100
            </Texto>
            <Insignia etiqueta={nivel.titulo} tono={nivel.tono} />
          </View>
        </View>
        <Barra
          valor={s.score / 100}
          tono={nivel.tono === 'peligro' ? 'peligro' : nivel.tono === 'aviso' ? 'aviso' : 'exito'}
          etiqueta={`Puntaje ${s.score} de 100`}
        />
        <Texto rol="nota" tono="tenue">
          {TEXTO_CONFIANZA[s.confianza]}
        </Texto>
        {s.siguientePaso ? (
          <Aviso tono="info" titulo={`Lo primero: ${s.siguientePaso.nombre.toLowerCase()}`}>
            {`${s.siguientePaso.frase} ${GUIA_SALUD[s.siguientePaso.clave].mejorar}`}
          </Aviso>
        ) : (
          <Aviso tono="exito" titulo="Vas muy bien">
            Tienes todos los puntos que se pueden ganar. Sigue así.
          </Aviso>
        )}
      </Tarjeta>
      {completa ? (
        <View
          style={{
            gap: 0,
            borderRadius: t.radio.lg,
            borderWidth: 1,
            borderColor: t.c.borde,
            backgroundColor: t.c.superficie,
            overflow: 'hidden',
          }}
        >
          {s.dimensiones.map((d) => (
            <Fila
              key={d.clave}
              icono={GUIA_SALUD[d.clave].icono}
              titulo={`${d.nombre}: ${d.puntos} de ${d.maximo}`}
              subtitulo={d.frase}
              fin={
                <View style={{ width: 64 }}>
                  <Barra
                    valor={d.puntos / d.maximo}
                    etiqueta={`${d.nombre}: ${d.puntos} de ${d.maximo} puntos`}
                  />
                </View>
              }
              alPresionar={() => router.push('/salud')}
            />
          ))}
        </View>
      ) : null}
    </Seccion>
  );
}

// ------------------------------------------------------------------ lo que se va solo

function Vigila() {
  const { hoy, moneda } = useEspacio();
  const { formato } = useFormato(moneda);
  const cobros = useCobros();
  const costos = useCostos();
  const activos = cobros.cobros.filter((c) => !c.parado);
  const anio = resumirCostos(
    costos.costos.filter((c) => c.fecha.startsWith(hoy.slice(0, 4))),
    [],
  );
  return (
    <Seccion titulo="Lo que se va solo">
      <Fila
        icono="repeat"
        titulo="Cobros fijos"
        subtitulo={
          activos.length > 0
            ? `${activos.length === 1 ? '1 cobro' : `${activos.length} cobros`}, ${formato(totalAlMes(activos))} al mes`
            : 'Suscripciones, luz, internet y todo lo que se repite.'
        }
        alPresionar={() => router.push('/cobros' as never)}
      />
      <Fila
        icono="bank"
        titulo="Lo que te cobra el banco"
        subtitulo={
          esCero(anio.total)
            ? 'Comisiones, intereses, mora e impuestos.'
            : `${formato(anio.total)} en lo que va de año`
        }
        alPresionar={() => router.push('/costos' as never)}
      />
    </Seccion>
  );
}

// ------------------------------------------------------------------ herramientas

function Herramientas() {
  return (
    <Seccion titulo="Calculadoras">
      <Fila
        icono="calculator"
        titulo="Sueldo neto"
        subtitulo="Cuánto te llega después de AFP, SFS e ISR."
        alPresionar={() => router.push('/herramientas/sueldo')}
      />
      <Fila
        icono="confetti"
        titulo="Regalía pascual"
        subtitulo="Cuánto te toca de doble sueldo en diciembre."
        alPresionar={() => router.push('/herramientas/regalia')}
      />
    </Seccion>
  );
}
