// Salir de deudas: la persona dice para cuándo quiere quedar libre, o cuánto puede poner de más, y
// sale su ruta: cuánto va a cada deuda, cuándo se salda, si le alcanza con lo que gana y gasta, y
// de dónde puede salir lo que falte. El plan que decide seguir se guarda con su cuenta.
import {
  aMensaje,
  comparar,
  esCero,
  fechas,
  leerEntrada,
  multiplicar,
  planDeSalida,
  restar,
  sumar,
  TASA_TARJETA_USUAL,
  type Estrategia,
  type ResultadoPlan,
} from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import {
  compararEstrategias,
  costoDePagarMinimo,
  ICONO_TIPO,
  monto,
  textoMeses,
} from '@/features/patrimonio/logica';
import { Alcance, medir } from '@/features/ruta/Alcance';
import { useDeudas, useGuardarPlan, usePlanDeudas, useRuta } from '@/features/ruta/datos';
import { HojaJuntar } from '@/features/ruta/Juntar';
import {
  extraDelPlan,
  faltaColchon,
  mesesHasta,
  plazosPosibles,
  type PlanDeudas,
} from '@/features/ruta/logica';
import { useCuentas, useMetas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { porPaginaDe } from '@/lib/paginas';
import {
  Aviso,
  Boton,
  Campo,
  CampoFecha,
  Chips,
  Divisor,
  Enlace,
  Esqueleto,
  Etiqueta,
  Fila,
  Insignia,
  Kpi,
  Reparto,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const EXPLICACION: Record<Estrategia, string> = {
  avalancha: 'Pagas menos intereses en total.',
  bola_de_nieve: 'Sales de una deuda más pronto.',
};

const NOMBRE_ESTRATEGIA: Record<Estrategia, string> = {
  avalancha: 'La que más cobra',
  bola_de_nieve: 'La más pequeña',
};

const RAPIDOS = ['0', '1000', '2500', '5000', '10000'];

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);
const mayuscula = (x: string) => x.replace(/^./, (l) => l.toUpperCase());

type Modo = 'fecha' | 'monto';
/** Lo que hay en la pantalla: el plan guardado hasta que se cambia algo. */
type Borrador = { modo: Modo; estrategia: Estrategia; extra: string; fecha: string };

const borradorDe = (p: PlanDeudas | null): Borrador => ({
  modo: p && !p.fecha && p.extra && !esCero(p.extra) ? 'monto' : 'fecha',
  estrategia: p?.estrategia ?? 'avalancha',
  extra: p?.extra && !esCero(p.extra) ? p.extra : '',
  fecha: p?.fecha ?? '',
});

export default function Deudas() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const q = useDeudas();
  const guardado = usePlanDeudas();
  const guardar = useGuardarPlan();
  const ruta = useRuta('deudas');
  const metas = useMetas();
  const [cambios, setCambios] = useState<Borrador | null>(null);
  const [otraFecha, setOtraFecha] = useState(false);
  const [juntando, setJuntando] = useState(false);

  const b = cambios ?? borradorDe(guardado.data ?? null);
  const cambiar = (c: Partial<Borrador>) => setCambios({ ...b, ...c });

  const leido = b.extra.trim() === '' ? '0.00' : leerEntrada(b.extra);
  const extraValido = leido !== null && !leido.startsWith('-');
  const fechaValida = fechas.esFecha(b.fecha) && mesesHasta(hoy, b.fecha) >= 1;
  const conFecha = b.modo === 'fecha' && fechaValida;
  const plan = useMemo<PlanDeudas>(
    () => ({
      estrategia: b.estrategia,
      fecha: conFecha ? b.fecha : null,
      extra: conFecha ? null : b.modo === 'monto' && extraValido ? leido : '0.00',
    }),
    [b.estrategia, b.modo, b.fecha, conFecha, extraValido, leido],
  );

  const datos = useMemo(() => {
    if (!q.data) return null;
    const { deudas, sinCambio } = q.data;
    if (deudas.length === 0) return { deudas, sinCambio, comp: null };
    const extra = extraDelPlan(deudas, plan, hoy);
    return {
      deudas,
      sinCambio,
      extra,
      comp: compararEstrategias(deudas, extra, hoy),
      deHoy: planDeSalida(deudas, plan.estrategia, '0', hoy),
    };
  }, [q.data, plan, hoy]);

  const cabecera = <Cabecera titulo="Salir de deudas" volver />;

  if (q.isPending || guardado.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={160} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoError error={q.error} alReintentar={q.refetch} />
      </Pantalla>
    );
  }
  if (!datos || !datos.comp) {
    const sinTasaDeCambio = !!datos && datos.sinCambio.length > 0;
    return (
      <Pantalla>
        {cabecera}
        <EstadoVacio
          ilustracion="vacio-deudas"
          titulo={
            sinTasaDeCambio
              ? 'Falta la tasa de cambio de tus deudas'
              : 'No tienes deudas pendientes'
          }
          texto={
            sinTasaDeCambio
              ? `Agrega en Ajustes la tasa a ${moneda}.`
              : 'Agrega lo que debes y armamos el plan.'
          }
          accion={{
            etiqueta: 'Agregar una deuda',
            icono: 'plus',
            alPresionar: () =>
              router.push({ pathname: '/cuenta/nueva', params: { tipo: 'tarjeta' } }),
          }}
        />
      </Pantalla>
    );
  }

  const { deudas, sinCambio, comp, deHoy, extra } = datos;
  const elegido = plan.estrategia === 'avalancha' ? comp.avalancha : comp.bola;
  const ordenadas = elegido.orden.map((id) => deudas.find((d) => d.id === id)!).filter(Boolean);
  const saldadaEn = new Map(elegido.porDeuda.map((x) => [x.id, x.mesSaldada]));
  const pagoDe = new Map(elegido.primerMes.map((x) => [x.id, x.pago]));
  const total = sumar(deudas.map((d) => d.saldo));
  const sinTasa = deudas.filter((d) => !d.tieneTasa);
  const sinMinimo = deudas.filter((d) => !d.tieneMinimo);
  const primera = ordenadas[0];
  const d = (m: string) => textoMonto(m, moneda, { decimales: false });
  const mesDe = (n: number) => {
    const f = fechas.sumarMeses(hoy, n);
    return `${fechas.nombreMesCorto(f)} ${fechas.partes(f).anio}`;
  };

  const seguido = guardado.data ?? null;
  const igual =
    !!seguido &&
    seguido.estrategia === plan.estrategia &&
    seguido.fecha === plan.fecha &&
    comparar(seguido.extra ?? '0', plan.extra ?? '0') === 0;

  // ---- ¿alcanza?
  const a = medir(ruta, extra);
  // Seguir un plan que no cabe se puede, pero no es lo que se le propone.
  const noAlcanza = a?.estado === 'no' && !esCero(extra);
  const mismoOrden = comp.avalancha.orden.join() === comp.bola.orden.join();
  const conMaximo =
    a?.estado === 'no' && !esCero(a.maximo)
      ? planDeSalida(
          deudas,
          plan.estrategia,
          // Hacia abajo, a decenas: la fecha que se propone tiene que caber de verdad.
          `${Math.floor(Number(a.maximo) / 10) * 10}`,
          hoy,
        )
      : null;
  const posible =
    conMaximo?.libreEn && (!deHoy.libreEn || conMaximo.meses < deHoy.meses)
      ? {
          fecha: conMaximo.libreEn,
          usar: () => {
            setOtraFecha(true);
            cambiar({ modo: 'fecha', fecha: conMaximo.libreEn! });
          },
        }
      : null;
  // Con dinero libre y sin plan, se propone usar la mayor parte y dejar algo para imprevistos.
  const parte =
    a?.estado === 'sobra' && esCero(a.pide)
      ? `${Math.floor(Number(multiplicar(a.libre, '0.8')) / 100) * 100}`
      : '0';
  const conParte = Number(parte) > 0 ? planDeSalida(deudas, plan.estrategia, parte, hoy) : null;
  const sobra =
    conParte?.libreEn && (!deHoy.libreEn || conParte.meses < deHoy.meses)
      ? {
          texto: `Con ${d(parte)} de eso cada mes quedas libre en ${fechas.nombreMes(conParte.libreEn)}, y te queda algo para imprevistos.`,
          etiqueta: 'Usar ese monto',
          usar: () => cambiar({ modo: 'monto', extra: parte }),
        }
      : null;
  const colchon =
    !!ruta?.mes &&
    !esCero(extra) &&
    faltaColchon(ruta.liquido, ruta.mes.gasto) &&
    a?.estado !== 'no';
  const tieneFondo = (metas.data ?? []).some((m) => m.tipo === 'emergencia');

  async function seguir(p: PlanDeudas | null) {
    try {
      await guardar.mutateAsync(p);
      setCambios(null);
      hapticos.exito();
      emergente(p ? 'Este es tu plan' : 'Dejaste el plan');
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  const plazos = plazosPosibles(deHoy.libreEn ? deHoy.meses : null);
  const plazoActivo = plazos.find((n) => conFecha && mesesHasta(hoy, b.fecha) === n);
  const eligeFecha = otraFecha || (b.fecha !== '' && plazoActivo === undefined);

  const resumen = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
        <View style={{ flex: 1 }}>
          <Texto rol="apoyo" tono="sobreTintaSuave">
            {elegido.libreEn ? 'Quedas libre de deudas en' : 'Con estos pagos'}
          </Texto>
        </View>
        {igual ? (
          <Texto rol="etiqueta" tono="sobreTinta">
            Tu plan
          </Texto>
        ) : null}
      </View>
      <Texto rol="cifraGrande" tono="sobreTinta">
        {elegido.libreEn ? mayuscula(fechas.nombreMes(elegido.libreEn)) : 'No terminas de pagar'}
      </Texto>
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {elegido.libreEn
          ? `Debes ${d(total)}. Pagas ${d(elegido.alMes)} al mes durante ${textoMeses(elegido.meses)}, con ${d(elegido.intereses)} de intereses.`
          : `Debes ${d(total)}. Pon algo de más cada mes para salir.`}
      </Texto>
      {!esCero(extra) && deHoy.libreEn && elegido.libreEn ? (
        <Texto rol="nota" tono="sobreTintaSuave">
          {`Terminas ${textoMeses(Math.max(1, deHoy.meses - elegido.meses))} antes y te ahorras ${d(maximoCero(restar(deHoy.intereses, elegido.intereses)))}.`}
        </Texto>
      ) : null}
    </Tarjeta>
  );

  const controles = (
    <>
      <View style={{ gap: t.esp.md }}>
        <Segmentado
          etiqueta="Cómo armar el plan"
          valor={b.modo}
          ancho
          alCambiar={(modo) => cambiar({ modo })}
          opciones={[
            { valor: 'fecha', etiqueta: 'Con una fecha', icono: 'calendar' },
            { valor: 'monto', etiqueta: 'Con un monto', icono: 'hand-coins' },
          ]}
        />
        {b.modo === 'fecha' ? (
          <View style={{ gap: t.esp.sm }}>
            <Etiqueta guia={GUIAS.fechaLibre}>¿Para cuándo quieres quedar libre?</Etiqueta>
            <Chips
              etiqueta="Plazo para quedar libre"
              opciones={[
                ...plazos.map((n) => ({ valor: String(n), etiqueta: `En ${textoMeses(n)}` })),
                { valor: 'otra', etiqueta: 'Otra fecha', icono: 'calendar' as const },
              ]}
              activos={eligeFecha ? ['otra'] : plazoActivo ? [String(plazoActivo)] : []}
              alCambiar={(x) => {
                setOtraFecha(x === 'otra');
                if (x !== 'otra') cambiar({ fecha: fechas.sumarMeses(hoy, Number(x)) });
              }}
            />
            {eligeFecha ? (
              <CampoFecha
                etiqueta="Fecha para quedar libre"
                value={b.fecha}
                min={fechas.sumarMeses(hoy, 1)}
                onChangeText={(fecha) => cambiar({ fecha })}
                error={
                  b.fecha !== '' && !fechaValida
                    ? 'Elige una fecha desde el mes que viene.'
                    : undefined
                }
              />
            ) : null}
            {conFecha ? (
              <Texto rol="apoyo" tono="suave">
                {esCero(extra)
                  ? 'Con lo que ya pagas llegas a esa fecha.'
                  : `Paga ${d(elegido.alMes)} al mes: tus pagos de siempre y ${d(extra)} de más.`}
              </Texto>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: t.esp.sm }}>
            <Campo
              etiqueta="Extra que puedes pagar cada mes (opcional)"
              moneda={moneda}
              guia={GUIAS.extraDeuda}
              value={b.extra}
              onChangeText={(x) => cambiar({ extra: x })}
              placeholder="0"
              error={extraValido ? undefined : 'Escribe un monto válido, sin signo.'}
            />
            <Chips
              etiqueta="Montos rápidos de extra"
              opciones={RAPIDOS.map((x) => ({
                valor: x,
                etiqueta: x === '0' ? 'Sin extra' : d(x),
              }))}
              activos={RAPIDOS.filter((x) => comparar(x, extra) === 0)}
              alCambiar={(x) => cambiar({ extra: x === '0' ? '' : x })}
            />
          </View>
        )}
      </View>

      <Alcance ruta={ruta} a={a} posible={posible} sobra={sobra} />
      {colchon ? (
        <Aviso
          titulo="Guarda también para imprevistos"
          accion={
            tieneFondo
              ? undefined
              : {
                  etiqueta: 'Crear mi fondo',
                  alPresionar: () =>
                    router.push({ pathname: '/meta/nueva', params: { tipo: 'emergencia' } }),
                }
          }
        >
          Tienes menos de un mes de gastos guardado. Sin eso, un imprevisto vuelve a la tarjeta.
        </Aviso>
      ) : null}

      {!mismoOrden ? (
        <Seccion titulo="¿Cuál pagas primero?" guia={GUIAS.estrategia} sinCaja>
          <View style={{ flexDirection: v.amplia ? 'row' : 'column', gap: t.esp.md }}>
            {(['avalancha', 'bola_de_nieve'] as const).map((x) => (
              <ResultadoEstrategia
                key={x}
                nombre={x}
                r={x === 'avalancha' ? comp.avalancha : comp.bola}
                elegida={plan.estrategia === x}
                moneda={moneda}
                alElegir={() => cambiar({ estrategia: x })}
              />
            ))}
          </View>
          <Texto rol="nota" tono="tenue">
            {compararEnPalabras(comp, d)}
          </Texto>
        </Seccion>
      ) : null}
    </>
  );

  const lista = (
    <>
      <Seccion
        titulo="Tu ruta de pagos"
        pie={`${
          mismoOrden && deudas.length > 1
            ? 'Va primero la que más cobra, que aquí también es la más pequeña.'
            : 'Lo que va a cada una este mes.'
        } Al saldar una, su pago pasa a la siguiente. Lo que compres nuevo con la tarjeta va aparte.`}
      >
        <ListaPaginas
          items={ordenadas}
          porPagina={porPaginaDe(ordenadas.length)}
          que="deudas"
          pintar={(x, primeraFila) => {
            const i = ordenadas.indexOf(x);
            const mes = saldadaEn.get(x.id);
            const pago = pagoDe.get(x.id) ?? '0.00';
            return (
              <View key={x.id}>
                {primeraFila ? null : <Divisor sangria={70} />}
                <Fila
                  unaLinea
                  icono={ICONO_TIPO[x.tipo]}
                  titulo={`${i + 1}.\u00A0${x.nombre}`}
                  subtitulo={`Debes ${d(x.saldo)}${x.tasaAnual > 0 ? ` al ${x.tasaAnual}\u00A0%` : ''}`}
                  valor={<Monto valor={pago} moneda={moneda} decimales={false} />}
                  valorSub={mes ? `Hasta ${mesDe(mes)}` : 'No se salda'}
                  etiquetaAccesible={`${i + 1}. ${x.nombre}: debes ${textoMonto(x.saldo, moneda)}, este mes paga ${textoMonto(pago, moneda)}${mes ? `, saldada en ${fechas.nombreMes(fechas.sumarMeses(hoy, mes))}` : ''}`}
                  alPresionar={() => router.push(`/cuenta/${x.id}`)}
                />
              </View>
            );
          }}
        />
      </Seccion>
      <View style={{ gap: t.esp.sm }}>
        {igual && primera ? (
          <Boton
            etiqueta={`Pagar ${corto(primera.nombre, 20)}`}
            icono="hand-coins"
            ancho
            alPresionar={() =>
              router.push({
                pathname: '/registrar',
                params: { tipo: 'pago_deuda', destino: primera.id },
              })
            }
          />
        ) : (
          <Boton
            etiqueta={
              noAlcanza
                ? 'Seguir este plan de todos modos'
                : seguido
                  ? 'Cambiar a este plan'
                  : 'Seguir este plan'
            }
            variante={noAlcanza ? 'secundario' : 'primario'}
            icono="flag"
            ancho
            cargando={guardar.isPending}
            deshabilitado={!elegido.libreEn}
            alPresionar={() => void seguir(plan)}
          />
        )}
        {seguido ? (
          <View style={{ alignItems: 'center' }}>
            <Enlace
              etiqueta={igual ? 'Dejar este plan' : 'Volver a mi plan'}
              alPresionar={() => {
                setOtraFecha(false);
                if (igual) void seguir(null);
                else setCambios(null);
              }}
            />
          </View>
        ) : null}
      </View>
      {sinTasa.length > 0 ? (
        <Aviso
          tono="aviso"
          titulo={
            sinTasa.length === 1
              ? `A ${corto(sinTasa[0]!.nombre)} le falta el interés`
              : `A ${sinTasa.length} deudas les falta el interés`
          }
          accion={{
            etiqueta: 'Poner el interés',
            alPresionar: () => router.push(`/cuenta/${sinTasa[0]!.id}`),
          }}
        >
          {sinTasa.every((x) => x.tipo === 'tarjeta')
            ? `Mientras, usamos ${TASA_TARJETA_USUAL} %, lo que suele cobrar una tarjeta. La tuya sale en tu estado de cuenta.`
            : 'Sin el interés, el plan sale más corto de lo real.'}
        </Aviso>
      ) : null}
      {sinMinimo.length > 0 ? (
        <Aviso
          tono="info"
          titulo={
            sinMinimo.length === 1
              ? `${corto(sinMinimo[0]!.nombre)} no tiene pago mensual`
              : `${sinMinimo.length} deudas no tienen pago mensual`
          }
          accion={{
            etiqueta: 'Agregar el pago mensual',
            alPresionar: () => router.push(`/cuenta/${sinMinimo[0]!.id}`),
          }}
        >
          Si acordaste una cuota, agrégala.
        </Aviso>
      ) : null}
      {sinCambio.length > 0 ? (
        <Aviso tono="aviso" titulo="Hay deudas fuera del plan">
          {`${sinCambio.length === 1 ? 'Una deuda no suma' : `${sinCambio.length} deudas no suman`}: falta la tasa de cambio.`}
        </Aviso>
      ) : null}
      {deudas.some((x) => x.tasaAnual >= 20) ? (
        <Seccion>
          <Fila
            icono="scales"
            titulo="Juntar mis deudas"
            subtitulo="Mira si un préstamo te conviene"
            alPresionar={() => setJuntando(true)}
          />
        </Seccion>
      ) : null}
      <CostoMinimo />
    </>
  );

  return (
    <Pantalla alRefrescar={q.refetch} refrescando={q.isRefetching}>
      {cabecera}
      {v.grande ? (
        <Parejas
          partes={[7, 5]}
          minimoDerecha={320}
          izquierda={[resumen, controles]}
          derecha={[lista]}
        />
      ) : (
        <>
          {resumen}
          {controles}
          {lista}
        </>
      )}
      {juntando ? (
        <HojaJuntar
          deudas={deudas}
          actual={elegido}
          estrategia={plan.estrategia}
          alCerrar={() => setJuntando(false)}
        />
      ) : null}
    </Pantalla>
  );
}

function maximoCero(m: string) {
  return m.startsWith('-') ? '0.00' : m;
}

function primeraVictoria(r: ResultadoPlan): number | null {
  return r.porDeuda.length ? Math.min(...r.porDeuda.map((x) => x.mesSaldada)) : null;
}

/** En qué se diferencian de verdad las dos, con las deudas de esta persona. */
function compararEnPalabras(
  comp: { avalancha: ResultadoPlan; bola: ResultadoPlan; ahorroAvalancha: string },
  d: (m: string) => string,
): string {
  const [x, y] = [primeraVictoria(comp.avalancha), primeraVictoria(comp.bola)];
  const antes =
    x !== null && y !== null && y < x
      ? `Empezar por la más pequeña salda tu primera deuda en ${textoMeses(y)}, no en ${textoMeses(x)}.`
      : '';
  // Unos pesos en años de pagos no deciden nada: se cuentan desde el 1 % de los intereses.
  const cuenta =
    !esCero(comp.ahorroAvalancha) &&
    Number(comp.ahorroAvalancha) >= Number(comp.bola.intereses) * 0.01;
  if (cuenta)
    return `Empezar por la que más cobra te ahorra ${d(comp.ahorroAvalancha)}. ${antes}`.trim();
  return antes ? `Te cuestan casi lo mismo. ${antes}` : 'Las dos te cuestan casi lo mismo.';
}

function ResultadoEstrategia({
  nombre,
  r,
  elegida,
  moneda,
  alElegir,
}: {
  nombre: Estrategia;
  r: ResultadoPlan;
  elegida: boolean;
  moneda: string;
  alElegir: () => void;
}) {
  const t = useTema();
  return (
    <View style={{ flex: 1 }}>
      <Tarjeta
        alPresionar={elegida ? undefined : alElegir}
        etiqueta={`Elegir ${NOMBRE_ESTRATEGIA[nombre]}`}
        estilo={{
          gap: t.esp.sm,
          borderColor: elegida ? t.c.primario : 'transparent',
          borderWidth: 2,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
          }}
        >
          <Texto rol="cuerpoFuerte">{NOMBRE_ESTRATEGIA[nombre]}</Texto>
          {elegida ? <Insignia etiqueta="Elegida" tono="primario" /> : null}
        </View>
        <Texto rol="apoyo" tono="suave">
          {EXPLICACION[nombre]}
        </Texto>
        <Reparto>
          <Kpi
            etiqueta="Libre en"
            valor={r.libreEn ? fechas.nombreMes(r.libreEn) : 'Nunca'}
            nota={r.libreEn ? textoMeses(r.meses) : 'Pon algo de más'}
            tonoNota={r.libreEn ? undefined : 'peligro'}
          />
          <Kpi
            etiqueta="Intereses"
            valor={
              r.libreEn ? (
                <Monto valor={r.intereses} moneda={moneda} decimales={false} />
              ) : (
                'Sin fin'
              )
            }
            nota={r.libreEn ? 'En total' : 'Crecen cada mes'}
          />
        </Reparto>
      </Tarjeta>
    </View>
  );
}

/** Lo que cuesta pagar solo el mínimo de cada tarjeta, en su moneda. */
function CostoMinimo() {
  const cuentas = useCuentas();
  const tarjetas = (cuentas.data ?? [])
    .filter((c) => c.tipo === 'tarjeta' && monto(c.saldo).startsWith('-'))
    .map((c) => ({ c, deuda: abs(monto(c.saldo)), r: costoDePagarMinimo(c) }));
  if (tarjetas.length === 0) return null;
  return (
    <Seccion
      titulo="Si pagas solo el mínimo"
      pie="Estimado con el mínimo que usan los bancos en RD."
    >
      <ListaPaginas
        items={tarjetas}
        porPagina={porPaginaDe(tarjetas.length, 6)}
        que="tarjetas"
        pintar={({ c, deuda, r }, primera) => (
          <View key={c.id}>
            {primera ? null : <Divisor sangria={70} />}
            <Fila
              icono={r.nunca ? 'warning' : 'hourglass'}
              titulo={c.nombre}
              subtitulo={
                r.nunca
                  ? 'Con el mínimo no terminas nunca.'
                  : `${textoMeses(r.meses)} y ${textoMonto(r.intereses, c.moneda, { decimales: false })} en intereses.`
              }
              valor={<Monto valor={deuda} moneda={c.moneda} decimales={false} />}
              alPresionar={() => router.push(`/cuenta/${c.id}`)}
            />
          </View>
        )}
      />
    </Seccion>
  );
}
