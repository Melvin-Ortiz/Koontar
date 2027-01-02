// Detalle de una cuenta: saldo, lo propio de su tipo (tarjeta: corte y pagos; préstamo:
// tabla de amortización; certificado: rendimiento; bien e inversión: valoraciones) y sus
// últimos movimientos. Acciones: registrar, pagar, editar, hacer principal y archivar.
import {
  aMensaje,
  comparar,
  esCero,
  fechas,
  formatear,
  leerEntrada,
  minimoTarjeta,
  pisoDelMinimo,
  proporcion,
  redito,
  restar,
  sumar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { listaCuentas } from '@/features/patrimonio/ElegirCuenta';
import { PagarMas } from '@/features/patrimonio/PagarMas';
import { HojaCuadrar } from '@/features/patrimonio/HojaCuadrar';
import { Recordar } from '@/features/me-deben/Recordar';
import { HojaCobrar } from '@/features/me-deben/HojaCobrar';
import { CamposCuenta } from '@/features/patrimonio/CamposCuenta';
import { LadosTarjeta } from '@/features/patrimonio/LadosTarjeta';
import { SaldoReciente } from '@/features/patrimonio/SaldoReciente';
import {
  useArchivarCuenta,
  useBorrarValoracion,
  useCuenta,
  useEditarCuenta,
  useElegirPrincipal,
  useGuardarValoracion,
  useValoraciones,
} from '@/features/patrimonio/datos';
import {
  costoDePagarMinimo,
  aCambiosCuenta,
  amortizacion,
  esPasivo,
  formDeCuenta,
  monto,
  montoONulo,
  NOMBRE_TIPO,
  numero,
  rendimientoCertificado,
  tasaDeDeuda,
  textoMeses,
  validarCuenta,
  validarValoracion,
  type FormCuenta,
} from '@/features/patrimonio/logica';
import {
  useCategorias,
  useCuentas,
  useInstituciones,
  useMovimientos,
  useSanes,
  useTarjeta,
} from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import type { CuentaConSaldo, MovimientoFila } from '@/lib/tipos';
import {
  Acciones,
  Aviso,
  Barra,
  Boton,
  BotonIcono,
  Campo,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  Kpi,
  MensajeError,
  Seccion,
  Tarjeta,
  Texto,
  CampoFecha,
  Reparto,
} from '@/ui/componentes';
import { Desplegable } from '@/ui/desplegable';
import { Monto, simbolo, textoMonto, TituloConOjo } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { usePreferencias } from '@/ui/preferencias';
import { hapticos } from '@/ui/hapticos';
import { Parejas } from '@/ui/Parejas';
import { Icono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const OPERABLES = new Set(['efectivo', 'banco', 'ahorro', 'tarjeta', 'inversion', 'otra_deuda']);
const PUEDE_CUADRAR = new Set(['efectivo', 'banco', 'ahorro', 'tarjeta', 'prestamo', 'otra_deuda']);
const PUEDE_PRINCIPAL = new Set(['efectivo', 'banco', 'ahorro', 'tarjeta']);

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);

export default function DetalleCuenta() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const {
    id = '',
    ajustar,
    editar,
  } = useLocalSearchParams<{ id: string; ajustar?: string; editar?: string }>();
  const { moneda: monedaBase, completa } = useEspacio();
  const q = useCuenta(id);
  const inst = useInstituciones('DO');
  const principal = useElegirPrincipal();
  const [editando, setEditando] = useState(editar === '1');
  const [archivando, setArchivando] = useState(false);
  const [cobrando, setCobrando] = useState(false);
  const [cuadrando, setCuadrando] = useState(ajustar === '1');

  if (q.isPending) {
    return (
      <Pantalla>
        <Cabecera titulo="Cuenta" volver />
        <Esqueleto alto={140} radio={t.radio.xl} />
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={240} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla>
        <Cabecera titulo="Cuenta" volver />
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }
  const c = q.data;
  if (!c) {
    return (
      <Pantalla>
        <Cabecera titulo="Cuenta" volver />
        <EstadoVacio
          icono="wallet"
          titulo="Esta cuenta ya no existe"
          texto="Puede que la hayan borrado desde otro dispositivo."
          accion={{ etiqueta: 'Ir a Cuentas', alPresionar: () => router.replace('/patrimonio') }}
        />
      </Pantalla>
    );
  }

  const archivada = !!c.archivada_en;
  const institucion = inst.data?.find((i) => i.id === c.institucion_id)?.nombre;
  const subtitulo = [
    (v.amplia || !institucion) && NOMBRE_TIPO[c.tipo] !== c.nombre ? NOMBRE_TIPO[c.tipo] : null,
    institucion,
    c.moneda !== monedaBase ? c.moneda : null,
    c.principal ? 'Cuenta principal' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const hacerPrincipal = async () => {
    try {
      await principal.mutateAsync(c.id);
      hapticos.exito();
      emergente(`${corto(c.nombre)} es ahora tu cuenta principal`);
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  };

  const pagar = () =>
    router.push({ pathname: '/registrar', params: { tipo: 'pago_deuda', destino: c.id } });
  const acciones = (
    <Acciones
      opciones={[
        c.tipo === 'por_cobrar' &&
          comparar(c.saldo, '0') > 0 && {
            etiqueta: 'Me pagó',
            icono: 'hand-coins',
            alPresionar: () => setCobrando(true),
          },
        c.tipo === 'por_cobrar' && {
          etiqueta: 'Prestar más',
          icono: 'plus',
          alPresionar: () => router.push('/me-deben/nuevo' as never),
        },
        c.tipo === 'tarjeta' && { etiqueta: 'Pagar', icono: 'hand-coins', alPresionar: pagar },
        (c.tipo === 'prestamo' || c.tipo === 'otra_deuda') && {
          etiqueta: c.tipo === 'prestamo' ? 'Pagar cuota' : 'Pagar',
          icono: 'hand-coins',
          alPresionar: pagar,
        },
        OPERABLES.has(c.tipo) &&
          c.tipo !== 'otra_deuda' && {
            etiqueta: 'Registrar',
            icono: 'plus',
            alPresionar: () => router.push({ pathname: '/registrar', params: { cuenta: c.id } }),
          },
        PUEDE_CUADRAR.has(c.tipo) && {
          etiqueta: 'Corregir saldo',
          icono: 'scales',
          alPresionar: () => setCuadrando(true),
        },
        PUEDE_PRINCIPAL.has(c.tipo) &&
          !c.principal && {
            etiqueta: 'Principal',
            icono: 'star',
            cargando: principal.isPending,
            alPresionar: () => void hacerPrincipal(),
          },
      ]}
    />
  );

  const recordar =
    c.tipo === 'por_cobrar' && !archivada && comparar(c.saldo, '0') > 0 ? (
      <Recordar deben={[c]} />
    ) : null;
  const pagarMas = archivada ? null : <MasDeLoMinimo c={c} alEditar={() => setEditando(true)} />;
  const propio =
    c.tipo === 'tarjeta' ? (
      <>
        <BloqueTarjeta c={c} alEditar={() => setEditando(true)} />
        {v.grande ? null : pagarMas}
      </>
    ) : c.tipo === 'prestamo' ? (
      <>
        <BloquePrestamo parte="pagos" c={c} alEditar={() => setEditando(true)} />
        {v.grande ? null : pagarMas}
        <BloquePrestamo parte="tabla" c={c} alEditar={() => setEditando(true)} />
      </>
    ) : c.tipo === 'certificado' ? (
      <BloqueCertificado c={c} alEditar={() => setEditando(true)} />
    ) : c.tipo === 'bien' || c.tipo === 'inversion' ? (
      <BloqueValoraciones c={c} />
    ) : c.tipo === 'san' ? (
      <BloqueSan cuentaId={c.id} />
    ) : c.tipo === 'otra_deuda' && c.informal ? (
      <BloqueRedito c={c} />
    ) : null;

  const izquierda = (
    <>
      {archivada ? (
        <Aviso tono="aviso" titulo="Esta cuenta está archivada">
          Su historial se conserva.
        </Aviso>
      ) : null}
      {c.tipo === 'tarjeta' && !archivada ? <LadosTarjeta c={c} /> : null}
      <Heroe c={c} monedaBase={monedaBase} />
      {!archivada ? acciones : null}
      {propio}
      {archivada || c.tipo === 'bien' || c.tipo === 'inversion' ? null : <SaldoReciente c={c} />}
      {completa && c.nota ? (
        <Seccion titulo="Nota">
          <Fila icono="note" titulo={c.nota} />
        </Seccion>
      ) : null}
    </>
  );

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      <Cabecera
        // El lado en dólares se llama como la tarjeta: arriba ya se ve la moneda.
        titulo={c.tarjeta_id ? c.nombre.replace(` ${c.moneda}`, '') : c.nombre}
        subtitulo={c.tipo === 'por_cobrar' ? undefined : subtitulo}
        volver
        acciones={
          !archivada ? (
            <>
              <BotonIcono
                icono="pencil"
                etiqueta="Editar cuenta"
                alPresionar={() => setEditando(true)}
              />
              <BotonIcono
                icono="archive"
                etiqueta="Archivar cuenta"
                alPresionar={() => setArchivando(true)}
              />
            </>
          ) : undefined
        }
      />
      {v.grande ? (
        <Parejas
          partes={[7, 5]}
          minimoDerecha={320}
          izquierda={[izquierda]}
          derecha={[<UltimosMovimientos key="ultimos" c={c} />, pagarMas, recordar]}
        />
      ) : (
        <>
          <View style={{ gap: t.esp.xl }}>{izquierda}</View>
          {recordar}
          <UltimosMovimientos c={c} />
        </>
      )}
      {editando ? <HojaEditar c={c} alCerrar={() => setEditando(false)} /> : null}
      {cuadrando && PUEDE_CUADRAR.has(c.tipo) ? (
        <HojaCuadrar
          c={c}
          alCerrar={() => setCuadrando(false)}
          primera={ajustar === '1' && esCero(monto(c.saldo))}
          // Desde los primeros pasos se vuelve a Inicio, donde espera el siguiente.
          alGuardar={
            ajustar === '1'
              ? () => (router.canGoBack() ? router.back() : router.replace('/'))
              : undefined
          }
        />
      ) : null}
      {cobrando ? <HojaCobrar c={c} alCerrar={() => setCobrando(false)} /> : null}
      {archivando ? <HojaArchivar c={c} alCerrar={() => setArchivando(false)} /> : null}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ saldo

function Heroe({ c, monedaBase }: { c: CuentaConSaldo; monedaBase: string }) {
  const t = useTema();
  const saldo = monto(c.saldo);
  const valor = monto(c.valor);
  const base = montoONulo(c.valor_base);
  const pasivo = esPasivo(c.tipo);
  const aFavor = pasivo && !saldo.startsWith('-') && !esCero(saldo);
  const valorado = c.tipo === 'bien' || c.tipo === 'inversion';
  const etiqueta = pasivo
    ? aFavor
      ? 'Saldo a favor'
      : 'Lo que debes'
    : valorado
      ? 'Lo que vale'
      : c.tipo === 'certificado'
        ? 'Lo que pusiste'
        : c.tipo === 'por_cobrar'
          ? saldo.startsWith('-')
            ? 'Te pagó de más'
            : esCero(saldo)
              ? 'Al día'
              : 'Te debe'
          : 'Saldo';
  const mostrado = pasivo || c.tipo === 'por_cobrar' ? abs(saldo) : valorado ? valor : saldo;
  const ganancia =
    c.tipo === 'inversion' && comparar(valor, saldo) !== 0 ? restar(valor, saldo) : null;
  return (
    <Tarjeta tono="tinta" estilo={{ padding: t.esp.xl, gap: t.esp.sm }}>
      <TituloConOjo>{etiqueta}</TituloConOjo>
      <Monto
        valor={mostrado}
        moneda={c.moneda}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: t.c.sobreTinta }}
      />
      {c.moneda !== monedaBase ? (
        <Texto rol="nota" tono="sobreTintaSuave">
          {base ? `Son ${textoMonto(abs(base), monedaBase)}` : `Falta la tasa de ${c.moneda}`}
        </Texto>
      ) : null}
      {c.programado && !esCero(c.programado) ? (
        <Texto rol="nota" tono="sobreTintaSuave">
          {`Programado: ${textoMonto(c.programado, c.moneda, { signo: true })}`}
        </Texto>
      ) : null}
      {ganancia ? (
        <Texto rol="nota" tono="sobreTintaSuave">
          {`${ganancia.startsWith('-') ? 'Pierdes' : 'Ganas'} ${textoMonto(abs(ganancia), c.moneda)}`}
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

// ------------------------------------------------------------------ tarjeta

function BloqueTarjeta({ c, alEditar }: { c: CuentaConSaldo; alEditar: () => void }) {
  const t = useTema();
  const { hoy, completa } = useEspacio();
  const q = useTarjeta(c.id);
  if (q.isPending) return <Esqueleto alto={180} radio={t.radio.lg} />;
  if (q.isError)
    return <EstadoError error={q.error} alReintentar={() => void q.refetch()} enLinea />;
  const e = q.data;
  const deuda = monto(e.deuda);
  const limite = montoONulo(e.limite);
  const uso = limite && !esCero(limite) ? Math.min(1, proporcion(deuda, limite)) : null;
  const tasa = numero(e.tasa_anual ?? c.tasa_anual);
  const minimo =
    !esCero(deuda) && tasa !== null
      ? costoDePagarMinimo({ ...c, saldo: deuda, tasa_anual: tasa })
      : null;

  if (!e.configurada) {
    return (
      <Aviso
        tono="info"
        titulo="¿Cuándo corta y cuándo se paga?"
        accion={{ etiqueta: 'Completar datos de la tarjeta', alPresionar: alEditar }}
      >
        Te diremos cuánto pagar para no pagar intereses.
      </Aviso>
    );
  }
  const sinIntereses = monto(e.pago_sin_intereses);
  return (
    <Seccion titulo="Tu tarjeta este mes" guia={GUIAS.estaTarjeta} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        {e.sin_corte ? (
          <View style={{ gap: t.esp.xs }}>
            <Texto rol="subtitulo">Tu primer corte aquí llega pronto</Texto>
            <Texto rol="cuerpo" tono="suave">
              {`Desde el corte del ${e.proximo_corte ? fechas.corta(e.proximo_corte, hoy) : 'próximo mes'} te decimos cuánto pagar.`}
            </Texto>
          </View>
        ) : (
          <Reparto>
            <Kpi
              etiqueta="Para no pagar intereses"
              valor={<Monto valor={sinIntereses} moneda={c.moneda} rol="cifraGrande" />}
              nota={
                e.fecha_limite
                  ? esCero(sinIntereses)
                    ? 'Ya pagaste lo del último corte.'
                    : `Antes del ${fechas.corta(e.fecha_limite, hoy)}, ${fechas.plazo(e.fecha_limite, hoy)}`
                  : 'Falta el día de pago.'
              }
              tonoNota={
                e.fecha_limite &&
                !esCero(sinIntereses) &&
                fechas.diasEntre(hoy, e.fecha_limite) <= 3
                  ? 'aviso'
                  : undefined
              }
            />
            <Kpi
              etiqueta="Pago mínimo"
              valor={<Monto valor={monto(e.pago_minimo)} moneda={c.moneda} />}
              nota={
                esCero(monto(e.pago_minimo)) && !esCero(sinIntereses)
                  ? 'Ya lo cubriste.'
                  : 'Por el resto te cobran intereses.'
              }
            />
          </Reparto>
        )}
        {e.del_banco && e.ultimo_corte ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
            <Icono nombre="seal-check" tamano={18} color={t.c.exito} />
            <View style={{ flex: 1 }}>
              <Texto rol="nota" tono="suave">
                {`Según tu estado del ${fechas.corta(e.ultimo_corte, hoy)}`}
              </Texto>
            </View>
          </View>
        ) : !e.sin_corte ? (
          <Texto rol="nota" tono="tenue">
            Estimado. Trae tu estado de cuenta para la cifra exacta.
          </Texto>
        ) : null}
        {limite ? (
          <View style={{ gap: t.esp.sm }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: t.esp.md,
                flexWrap: 'wrap',
              }}
            >
              <Texto rol="apoyo" tono="suave">
                {`Te quedan ${textoMonto(monto(e.disponible), c.moneda, { decimales: false })} de ${textoMonto(limite, c.moneda, { decimales: false })}`}
              </Texto>
            </View>
            {uso !== null ? (
              <Barra
                valor={uso}
                tono={uso > 0.7 ? 'aviso' : 'primario'}
                etiqueta={`Usas el ${Math.round(uso * 100)} % de tu límite`}
              />
            ) : null}
            {uso !== null && uso > 0.3 ? (
              <Texto rol="nota" tono="tenue">
                Lo sano es usar menos del 30 %.
              </Texto>
            ) : null}
          </View>
        ) : null}
        {completa && !e.sin_corte ? (
          <>
            <Divisor />
            <Reparto>
              <Kpi
                etiqueta="Deuda al último corte"
                valor={<Monto valor={monto(e.deuda_al_corte)} moneda={c.moneda} />}
                nota={e.ultimo_corte ? `Corte del ${fechas.corta(e.ultimo_corte, hoy)}` : undefined}
              />
              <Kpi
                etiqueta="Deuda de hoy"
                valor={<Monto valor={deuda} moneda={c.moneda} />}
                nota={
                  e.proximo_corte
                    ? `Próximo corte: ${fechas.corta(e.proximo_corte, hoy)}`
                    : undefined
                }
              />
            </Reparto>
          </>
        ) : null}
      </Tarjeta>
      {minimo ? (
        <Aviso
          tono={minimo.nunca ? 'peligro' : 'aviso'}
          titulo="Si pagas solo el mínimo"
          accion={{
            etiqueta: 'Ver plan para salir de deudas',
            alPresionar: () => router.push('/deudas'),
          }}
        >
          {minimo.nunca
            ? 'Con el mínimo no terminas nunca.'
            : `${textoMeses(minimo.meses)} y ${textoMonto(minimo.intereses, c.moneda, { decimales: false })} en intereses.`}
        </Aviso>
      ) : null}
    </Seccion>
  );
}

// ------------------------------------------------------------------ préstamo

/** Cuánto antes se termina pagando más que la cuota o que el mínimo. */
function MasDeLoMinimo({ c, alEditar }: { c: CuentaConSaldo; alEditar: () => void }) {
  const saldo = monto(c.saldo);
  if ((c.tipo !== 'tarjeta' && c.tipo !== 'prestamo') || c.informal || !saldo.startsWith('-'))
    return null;
  const deuda = abs(saldo);
  const suya = numero(c.tasa_anual);
  if (c.tipo === 'prestamo') {
    const cuota = montoONulo(c.cuota);
    if (!cuota || suya === null) return null;
    return (
      <PagarMas id={c.id} deuda={deuda} tasa={suya} pago={cuota} moneda={c.moneda} que="cuota" />
    );
  }
  const { tasa } = tasaDeDeuda(c);
  const minimo = minimoTarjeta(
    deuda,
    tasa,
    numero(c.pago_minimo_pct) ?? 5,
    pisoDelMinimo(c.moneda),
  );
  return (
    <PagarMas
      id={c.id}
      deuda={deuda}
      tasa={tasa}
      pago={minimo}
      moneda={c.moneda}
      que="mínimo"
      supuesta={suya === null}
      alPonerTasa={alEditar}
    />
  );
}

/** Los pagos y la tabla van por separado para que cada uno tenga al lado lo suyo. */
function BloquePrestamo({
  parte,
  c,
  alEditar,
}: {
  parte: 'pagos' | 'tabla';
  c: CuentaConSaldo;
  alEditar: () => void;
}) {
  const oculto = usePreferencias().ocultarMontos;
  const t = useTema();
  const v = useVentana();
  const { hoy, completa } = useEspacio();
  // Decide el ancho de la tarjeta y no el de la ventana: al lado de otra columna, la tabla cortaba la fecha.
  const [anchoTabla, setAnchoTabla] = useState<number | null>(null);
  const enTabla = anchoTabla === null ? v.amplia && !v.grande : anchoTabla >= 640;
  const r = useMemo(() => amortizacion(c, hoy, esCero(c.saldo) ? null : abs(c.saldo)), [c, hoy]);
  const informal = c.informal ? <BloqueRedito c={c} /> : null;
  if ('falta' in r) {
    return parte === 'tabla' ? null : (
      <View style={{ gap: t.esp.lg }}>
        {informal}
        <Aviso
          tono="info"
          titulo="Completa los datos del préstamo"
          accion={{ etiqueta: 'Editar préstamo', alPresionar: alEditar }}
        >
          {`Para ver la tabla de pagos falta ${r.falta}.`}
        </Aviso>
      </View>
    );
  }
  const { filas, pagadas, estimado } = r;
  const ultima = filas[filas.length - 1];
  const intereses = sumar(filas.map((f) => f.interes));
  // Es un calendario: abre en la cuota que viene y sigue en orden de fecha. Las pagadas, hacia atrás.
  const proxima = Math.max(0, Math.min(pagadas, filas.length - 1));
  const porPagina = completa ? 8 : 5;
  const cuota = montoONulo(c.cuota) ?? filas[0]?.cuota ?? '0';
  if (parte === 'pagos')
    return (
      <View style={{ gap: t.esp.lg }}>
        {informal}
        <Seccion titulo="Tus pagos" sinCaja>
          <Tarjeta estilo={{ gap: t.esp.lg }}>
            <Reparto>
              <Kpi
                etiqueta="Cuota"
                valor={<Monto valor={cuota} moneda={c.moneda} rol="cifraGrande" />}
                nota="Cada mes"
              />
              <Kpi
                etiqueta="Cuotas pagadas"
                valor={`${Math.min(pagadas, filas.length)} de ${filas.length}`}
                nota={ultima ? `Terminas en ${fechas.nombreMes(ultima.fecha)}` : undefined}
              />
              {completa ? (
                <Kpi
                  etiqueta="Intereses en total"
                  valor={<Monto valor={intereses} moneda={c.moneda} />}
                />
              ) : null}
            </Reparto>
            <Barra
              valor={filas.length ? Math.min(pagadas, filas.length) / filas.length : 0}
              tono="entrada"
              etiqueta={`Pagaste ${Math.min(pagadas, filas.length)} de ${filas.length} cuotas`}
            />
            <Texto rol="nota" tono="tenue">
              {estimado
                ? 'Agrega la fecha de la primera cuota para un calendario exacto.'
                : 'Las contamos por su fecha.'}
            </Texto>
          </Tarjeta>
        </Seccion>
      </View>
    );
  return (
    <Seccion titulo="Tus cuotas, una por una" guia={GUIAS.amortizacion}>
      <View onLayout={(e) => setAnchoTabla(e.nativeEvent.layout.width)}>
        {enTabla ? (
          <View>
            <FilaTabla
              celdas={[
                'Cuota',
                'Fecha',
                `Pago (${simbolo(c.moneda)})`,
                'Interés',
                'Baja la deuda',
                'Queda',
              ]}
              cabecera
            />
            <ListaPaginas
              que="cuotas"
              tabla
              items={filas}
              porPagina={porPagina}
              inicial={proxima}
              pintar={(f) => (
                <View key={f.numero}>
                  <Divisor />
                  <FilaTabla
                    pagada={f.numero <= pagadas}
                    celdas={[
                      `${f.numero}${f.numero <= pagadas ? ' · pagada' : f.numero === pagadas + 1 ? ' · próxima' : ''}`,
                      fechas.corta(f.fecha, hoy),
                      // La moneda va en la cabecera para que las cifras quepan enteras.
                      ...(oculto
                        ? ['••••', '••••', '••••', '••••']
                        : [
                            formatear(f.cuota),
                            formatear(f.interes),
                            formatear(f.capital),
                            formatear(f.saldo, { decimales: false }),
                          ]),
                    ]}
                  />
                </View>
              )}
            />
          </View>
        ) : (
          <ListaPaginas
            que="cuotas"
            tabla
            items={filas}
            porPagina={porPagina}
            inicial={proxima}
            pintar={(f, primero) => (
              <View key={f.numero}>
                {primero ? null : <Divisor />}
                <FilaCuota
                  f={f}
                  moneda={c.moneda}
                  hoy={hoy}
                  pagada={f.numero <= pagadas}
                  proxima={f.numero === pagadas + 1}
                  oculto={oculto}
                />
              </View>
            )}
          />
        )}
      </View>
    </Seccion>
  );
}

/** Una cuota en el teléfono: fecha y pago arriba; debajo, en tres columnas, a dónde va. */
function FilaCuota({
  f,
  moneda,
  hoy,
  pagada,
  proxima,
  oculto,
}: {
  f: {
    numero: number;
    fecha: string;
    cuota: string;
    interes: string;
    capital: string;
    saldo: string;
  };
  moneda: string;
  hoy: string;
  pagada: boolean;
  proxima: boolean;
  oculto: boolean;
}) {
  const t = useTema();
  const partes = [
    ['Interés', f.interes],
    ['Baja la deuda', f.capital],
    ['Queda', f.saldo],
  ] as const;
  return (
    <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: t.esp.md, gap: t.esp.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.esp.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpo">{fechas.corta(f.fecha, hoy)}</Texto>
          <Texto rol="nota" tono={proxima ? 'primario' : 'tenue'}>
            {`Cuota ${f.numero}${pagada ? ' · pagada' : proxima ? ' · próxima' : ''}`}
          </Texto>
        </View>
        <Monto valor={f.cuota} moneda={moneda} />
      </View>
      <View style={{ flexDirection: 'row', gap: t.esp.sm }}>
        {partes.map(([nombre, valor], i) => (
          <View key={nombre} style={{ flex: 1, alignItems: i === 2 ? 'flex-end' : 'flex-start' }}>
            <Texto rol="nota" tono="tenue">
              {nombre}
            </Texto>
            {/* La moneda ya va arriba: sin ella caben enteras hasta en millones. */}
            <Texto rol="etiqueta">{oculto ? '••••' : formatear(valor, { decimales: i < 2 })}</Texto>
          </View>
        ))}
      </View>
    </View>
  );
}

function FilaTabla({
  celdas,
  cabecera,
  pagada,
}: {
  celdas: string[];
  cabecera?: boolean;
  pagada?: boolean;
}) {
  const t = useTema();
  return (
    <View
      style={{
        flexDirection: 'row',
        paddingHorizontal: t.esp.lg,
        paddingVertical: t.esp.sm,
        gap: t.esp.sm,
        minHeight: 44,
        alignItems: 'center',
      }}
    >
      {celdas.map((x, i) => (
        <View
          key={i}
          style={{
            flex: i <= 1 ? 1.3 : 1.15,
            alignItems: i >= 2 ? 'flex-end' : 'flex-start',
          }}
        >
          <Texto
            rol={cabecera ? 'rotulo' : i >= 2 ? 'cifra' : 'apoyo'}
            tono={cabecera ? 'suave' : pagada ? 'tenue' : 'normal'}
            lineas={1}
          >
            {x}
          </Texto>
        </View>
      ))}
    </View>
  );
}

function BloqueRedito({ c }: { c: CuentaConSaldo }) {
  const pct = numero(c.redito_pct);
  const deuda = abs(monto(c.saldo));
  if (pct === null || esCero(deuda)) return null;
  const pago = montoONulo(c.cuota) ?? '0.00';
  const r = redito(deuda, pct, pago);
  return (
    <Aviso tono={r.capitalNoBaja ? 'peligro' : 'info'} titulo={`Rédito de ${pct} % al mes`}>
      {r.capitalNoBaja
        ? `Solo pagas el rédito, ${textoMonto(r.redito, c.moneda)} al mes. Abona también a lo prestado.`
        : `${textoMonto(r.redito, c.moneda)} de rédito y ${textoMonto(r.abonoCapital, c.moneda)} para bajar la deuda al mes.`}
    </Aviso>
  );
}

// ------------------------------------------------------------------ certificado

function BloqueCertificado({ c, alEditar }: { c: CuentaConSaldo; alEditar: () => void }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const r = rendimientoCertificado(
    c.saldo,
    c.tasa_anual,
    c.retencion_pct,
    hoy,
    c.fecha_vencimiento,
  );
  if (!r) {
    return (
      <Aviso
        tono="info"
        titulo="Agrega el interés del certificado"
        accion={{ etiqueta: 'Editar certificado', alPresionar: alEditar }}
      >
        Verás cuánto te paga cada mes.
      </Aviso>
    );
  }
  return (
    <Seccion titulo="Lo que te paga" guia={GUIAS.rendimiento} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        <Reparto>
          <Kpi
            etiqueta="Te queda cada mes"
            valor={<Monto valor={r.neto} moneda={c.moneda} tipo="entrada" rol="cifraGrande" />}
            nota={`Ya sin el ${r.retencionPct} % de retención.`}
          />
          {r.totalNeto && r.meses ? (
            <Kpi
              etiqueta="Hasta el vencimiento"
              valor={
                <Monto valor={r.totalNeto} moneda={c.moneda} tipo="entrada" rol="cifraGrande" />
              }
              nota={`En ${textoMeses(r.meses)}, si no retiras los intereses.`}
            />
          ) : null}
        </Reparto>
        {c.fecha_vencimiento ? (
          <Fila
            icono="hourglass"
            titulo={
              r.vencido
                ? `Venció el ${fechas.corta(c.fecha_vencimiento, hoy)}`
                : `Vence el ${fechas.corta(c.fecha_vencimiento, hoy)}`
            }
            subtitulo={
              r.vencido ? 'Renueva o pasa el dinero.' : fechas.plazo(c.fecha_vencimiento, hoy)
            }
          />
        ) : (
          <Enlace etiqueta="Agregar la fecha de vencimiento" alPresionar={alEditar} />
        )}
        <Texto rol="nota" tono="tenue">
          Cálculo aproximado.
        </Texto>
      </Tarjeta>
    </Seccion>
  );
}

// ------------------------------------------------------------------ valoraciones

function BloqueValoraciones({ c }: { c: CuentaConSaldo }) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, completa } = useEspacio();
  const q = useValoraciones(c.id);
  const guardar = useGuardarValoracion(c.id);
  const borrar = useBorrarValoracion(c.id);
  const [valor, setValor] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errores = validarValoracion(valor, fecha, hoy);

  const agregar = async () => {
    setMostrarErrores(true);
    if (Object.keys(errores).length) return hapticos.aviso();
    setError(null);
    try {
      await guardar.mutateAsync({ fecha: fecha.trim(), valor: leerEntrada(valor)! });
      hapticos.exito();
      emergente('Guardamos cuánto vale');
      setValor('');
      setFecha(hoy);
      setMostrarErrores(false);
    } catch (e) {
      setError(aMensaje(e));
    }
  };

  const quitar = async (v: { fecha: string; valor: string }) => {
    try {
      await borrar.mutateAsync(v.fecha);
      emergente(`Lo del ${fechas.corta(v.fecha, hoy)} borrada`, {
        deshacer: async () => {
          try {
            await guardar.mutateAsync(v);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  };

  const lista = q.data ?? [];
  const visibles = completa ? lista : lista.slice(0, 5);
  return (
    <Seccion titulo="Cuánto ha valido" guia={GUIAS.valoraciones} pie="Cuenta la más reciente.">
      {q.isPending ? (
        <View style={{ padding: t.esp.lg }}>
          <Esqueleto alto={48} />
        </View>
      ) : q.isError ? (
        <View style={{ padding: t.esp.md }}>
          <EstadoError error={q.error} alReintentar={() => void q.refetch()} enLinea />
        </View>
      ) : lista.length === 0 ? (
        <Fila
          icono="chart-line-up"
          titulo="Todavía no has dicho cuánto vale"
          subtitulo={c.tipo === 'bien' ? 'Anota cuánto vale hoy.' : 'Anota cuánto vale hoy.'}
        />
      ) : (
        visibles.map((x, i) => {
          const previa = lista[i + 1];
          const cambio = previa ? restar(x.valor, previa.valor) : null;
          return (
            <View key={x.fecha}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                icono={cambio && cambio.startsWith('-') ? 'trend-down' : 'trend-up'}
                titulo={fechas.corta(x.fecha, hoy)}
                subtitulo={
                  cambio && !esCero(cambio)
                    ? `${cambio.startsWith('-') ? 'Bajó' : 'Subió'} ${textoMonto(abs(cambio), c.moneda)}`
                    : i === 0
                      ? 'La más reciente'
                      : undefined
                }
                valor={<Monto valor={x.valor} moneda={c.moneda} />}
                fin={
                  <BotonIcono
                    icono="trash"
                    tono="suave"
                    etiqueta={`Borrar lo del ${fechas.corta(x.fecha, hoy)}`}
                    alPresionar={() => void quitar(x)}
                  />
                }
              />
            </View>
          );
        })
      )}
      <Divisor />
      <View style={{ padding: t.esp.lg, gap: t.esp.md }}>
        <Texto rol="cuerpoFuerte">Anotar cuánto vale hoy</Texto>
        <Campo
          etiqueta="Cuánto vale"
          moneda={c.moneda}
          obligatorio
          value={valor}
          onChangeText={setValor}
          placeholder="0.00"
          error={mostrarErrores ? errores.valor : undefined}
        />
        <CampoFecha
          etiqueta="Fecha"
          value={fecha}
          onChangeText={setFecha}
          error={mostrarErrores ? errores.fecha : undefined}
        />
        <MensajeError>{error}</MensajeError>
        <Boton
          etiqueta="Guardar"
          variante="secundario"
          icono="check"
          cargando={guardar.isPending}
          alPresionar={() => void agregar()}
        />
      </View>
    </Seccion>
  );
}

// ------------------------------------------------------------------ SAN

function BloqueSan({ cuentaId }: { cuentaId: string }) {
  const s = useSanes();
  const san = s.data?.find((x) => x.cuenta_id === cuentaId);
  if (!san) return null;
  return (
    <Seccion>
      <Fila
        icono="users-three"
        titulo={san.nombre}
        subtitulo="Cuotas y turnos"
        alPresionar={() => router.push(`/san/${san.id}`)}
      />
    </Seccion>
  );
}

// ------------------------------------------------------------------ movimientos

const NOMBRE_MOV: Record<MovimientoFila['tipo'], string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Transferencia',
  pago_deuda: 'Pago de deuda',
  ajuste: 'Ajuste',
  apertura: 'Saldo inicial',
};

function UltimosMovimientos({ c }: { c: CuentaConSaldo }) {
  const t = useTema();
  const v = useVentana();
  const { hoy, completa } = useEspacio();
  const q = useMovimientos({ cuenta_id: c.id }, completa ? 20 : 10);
  const cats = useCategorias();
  const cuentas = useCuentas(true);
  const filas = q.data?.pages.flatMap((p) => p.filas) ?? [];
  const nombreCuenta = (id: string) => cuentas.data?.find((x) => x.id === id)?.nombre;

  return (
    <Seccion
      titulo="Últimos movimientos"
      accion={
        filas.length > 0
          ? {
              etiqueta: 'Ver todos',
              alPresionar: () =>
                router.push({ pathname: '/movimientos', params: { cuenta: c.id } }),
            }
          : undefined
      }
    >
      {q.isPending ? (
        <View style={{ padding: t.esp.lg, gap: t.esp.md }}>
          <Esqueleto alto={40} />
          <Esqueleto alto={40} />
          <Esqueleto alto={40} />
        </View>
      ) : q.isError ? (
        <View style={{ padding: t.esp.md }}>
          <EstadoError error={q.error} alReintentar={() => void q.refetch()} enLinea />
        </View>
      ) : filas.length === 0 ? (
        <EstadoVacio
          compacto
          icono="list"
          titulo="Todavía no hay movimientos"
          texto={c.archivada_en ? undefined : esCero(monto(c.saldo)) ? undefined : undefined}
          accion={
            !c.archivada_en && OPERABLES.has(c.tipo)
              ? {
                  etiqueta: 'Registrar movimiento',
                  icono: 'plus',
                  alPresionar: () =>
                    router.push({ pathname: '/registrar', params: { cuenta: c.id } }),
                }
              : undefined
          }
        />
      ) : (
        filas.map((m, i) => {
          const partida = m.partidas.find((p) => p.cuenta_id === c.id);
          const importe = monto(partida?.importe);
          const otra = m.partidas.find((p) => p.cuenta_id !== c.id);
          const cat = m.categorias[0]
            ? cats.data?.find((k) => k.id === m.categorias[0]!.categoria_id)
            : undefined;
          const titulo = m.descripcion || m.comercio || cat?.nombre || NOMBRE_MOV[m.tipo];
          const detalle = [
            fechas.relativa(m.fecha, hoy),
            m.tipo === 'transferencia' || m.tipo === 'pago_deuda'
              ? otra
                ? `${importe.startsWith('-') ? 'a' : 'de'} ${corto(nombreCuenta(otra.cuenta_id) ?? 'otra cuenta')}`
                : NOMBRE_MOV[m.tipo]
              : v.amplia && cat && titulo !== cat.nombre
                ? cat.nombre
                : null,
            m.estado === 'por_confirmar' ? 'por confirmar' : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <View key={m.id}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                unaLinea
                icono={
                  cat?.icono ??
                  (m.tipo === 'transferencia'
                    ? 'transfer'
                    : m.tipo === 'pago_deuda'
                      ? 'hand-coins'
                      : m.tipo === 'ajuste'
                        ? 'sliders'
                        : 'receipt')
                }
                titulo={titulo}
                subtitulo={detalle}
                valor={
                  <Monto
                    valor={importe}
                    moneda={c.moneda}
                    tipo={importe.startsWith('-') ? 'salida' : 'entrada'}
                  />
                }
                alPresionar={() => router.push(`/movimiento/${m.id}` as never)}
              />
            </View>
          );
        })
      )}
      {q.hasNextPage && completa ? (
        <View style={{ padding: t.esp.md }}>
          <Boton
            variante="fantasma"
            etiqueta="Cargar más"
            cargando={q.isFetchingNextPage}
            alPresionar={() => void q.fetchNextPage()}
          />
        </View>
      ) : null}
    </Seccion>
  );
}

// ------------------------------------------------------------------ editar

function HojaEditar({ c, alCerrar }: { c: CuentaConSaldo; alCerrar: () => void }) {
  const emergente = useEmergente();
  const { moneda } = useEspacio();
  const editar = useEditarCuenta(c.id);
  const [f, setF] = useState<FormCuenta>(() => formDeCuenta(c));
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errores = validarCuenta(f, { creando: false, monedaBase: moneda });

  const guardar = async () => {
    setMostrarErrores(true);
    if (Object.keys(errores).length) return hapticos.aviso();
    setError(null);
    try {
      await editar.mutateAsync(aCambiosCuenta(f));
      hapticos.exito();
      emergente('Cambios guardados');
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={`Editar ${corto(c.nombre)}`}
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar cambios"
            ancho
            cargando={editar.isPending}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      <CamposCuenta
        f={f}
        cambiar={(x) => setF((y) => ({ ...y, ...x }))}
        errores={mostrarErrores ? errores : {}}
        monedaBase={moneda}
        creando={false}
        completa
      />
    </Hoja>
  );
}

// ------------------------------------------------------------------ archivar

function HojaArchivar({ c, alCerrar }: { c: CuentaConSaldo; alCerrar: () => void }) {
  const t = useTema();
  const emergente = useEmergente();
  const cuentas = useCuentas();
  const archivar = useArchivarCuenta();
  // Archivar mueve también lo que ya está programado: se muestra lo que quedaría de verdad.
  const saldo = sumar([monto(c.saldo), monto(c.programado ?? '0')]);
  const conSaldo = !esCero(saldo);
  const debe = saldo.startsWith('-');
  const destinos = (cuentas.data ?? []).filter(
    (x) =>
      x.id !== c.id && x.moneda === c.moneda && ['efectivo', 'banco', 'ahorro'].includes(x.tipo),
  );
  const [eleccion, setEleccion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    if (conSaldo && !eleccion) {
      setError(
        debe
          ? 'Elige desde qué cuenta se paga o déjala en cero.'
          : 'Elige a dónde pasa el saldo o déjala en cero.',
      );
      return;
    }
    setError(null);
    try {
      await archivar.mutateAsync({
        id: c.id,
        destino: eleccion && eleccion !== 'ajustar' ? eleccion : null,
        ajustar: eleccion === 'ajustar',
      });
      hapticos.exito();
      emergente(`${corto(c.nombre)} quedó archivada`);
      alCerrar();
      router.replace('/patrimonio');
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={`Archivar ${corto(c.nombre)}`}
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Archivar cuenta"
            variante="peligro"
            icono="archive"
            ancho
            cargando={archivar.isPending}
            alPresionar={() => void confirmar()}
          />
          <Boton etiqueta="Cancelar" variante="fantasma" ancho alPresionar={alCerrar} />
        </View>
      }
    >
      <Texto>
        Sale de tus listas. Su historial se conserva y no se puede deshacer desde la app.
      </Texto>
      {conSaldo ? (
        <View style={{ gap: t.esp.md }}>
          <Aviso
            tono="aviso"
            titulo={
              debe
                ? `Todavía debes ${textoMonto(abs(saldo), c.moneda)}`
                : `Tiene ${textoMonto(saldo, c.moneda)}`
            }
          >
            {debe
              ? 'Elige con qué cuenta la pagas, o déjala en cero.'
              : 'Elige a dónde pasa, o déjala en cero.'}
          </Aviso>
          <Desplegable
            etiqueta={debe ? 'Pagar desde' : 'Pasar el saldo a'}
            vacio="Elige una opción"
            icono="wallet"
            opciones={[
              ...listaCuentas(destinos),
              {
                valor: 'ajustar',
                titulo: 'Dejarla en cero con un ajuste',
                icono: 'sliders' as const,
              },
            ]}
            valor={eleccion}
            alElegir={(x) => setEleccion(x)}
          />
          {destinos.length === 0 ? (
            <Texto rol="nota" tono="tenue">
              {`No tienes otra cuenta en ${c.moneda} para pasar el saldo.`}
            </Texto>
          ) : null}
        </View>
      ) : null}
    </Hoja>
  );
}
