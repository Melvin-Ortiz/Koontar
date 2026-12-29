// Detalle de una cuenta: saldo, lo propio de su tipo (tarjeta: corte y pagos; préstamo:
// tabla de amortización; certificado: rendimiento; bien e inversión: valoraciones) y sus
// últimos movimientos. Acciones: registrar, pagar, editar, hacer principal y archivar.
import {
  aMensaje,
  comparar,
  costoDelMinimo,
  esCero,
  fechas,
  formatear,
  leerEntrada,
  proporcion,
  redito,
  restar,
  sumar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { HojaCobrar } from '@/features/me-deben/HojaCobrar';
import { CamposCuenta } from '@/features/patrimonio/CamposCuenta';
import { LadosTarjeta } from '@/features/patrimonio/LadosTarjeta';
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
  aCambiosCuenta,
  amortizacion,
  esPasivo,
  formDeCuenta,
  monto,
  montoONulo,
  NOMBRE_TIPO,
  numero,
  rendimientoCertificado,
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
import type { CuentaConSaldo, MovimientoFila } from '@/lib/tipos';
import {
  Aviso,
  Barra,
  Boton,
  BotonIcono,
  Campo,
  Chips,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  Insignia,
  Kpi,
  MensajeError,
  Seccion,
  Tarjeta,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { usePreferencias } from '@/ui/preferencias';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const OPERABLES = new Set(['efectivo', 'banco', 'ahorro', 'tarjeta', 'inversion', 'otra_deuda']);
const PUEDE_PRINCIPAL = new Set(['efectivo', 'banco', 'ahorro', 'tarjeta']);

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);

export default function DetalleCuenta() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { moneda: monedaBase, completa } = useEspacio();
  const q = useCuenta(id);
  const inst = useInstituciones('DO');
  const principal = useElegirPrincipal();
  const [editando, setEditando] = useState(false);
  const [archivando, setArchivando] = useState(false);
  const [cobrando, setCobrando] = useState(false);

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
          accion={{ etiqueta: 'Ir a Patrimonio', alPresionar: () => router.replace('/patrimonio') }}
        />
      </Pantalla>
    );
  }

  const archivada = !!c.archivada_en;
  const institucion = inst.data?.find((i) => i.id === c.institucion_id)?.nombre;
  const subtitulo = [NOMBRE_TIPO[c.tipo], institucion, c.moneda !== monedaBase ? c.moneda : null]
    .filter(Boolean)
    .join(' · ');

  const hacerPrincipal = async () => {
    try {
      await principal.mutateAsync(c.id);
      hapticos.exito();
      emergente(`${c.nombre} es ahora tu cuenta principal`);
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  };

  const acciones = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
      {c.tipo === 'por_cobrar' && comparar(c.saldo, '0') > 0 ? (
        <Boton etiqueta="Me pagó" icono="hand-coins" alPresionar={() => setCobrando(true)} />
      ) : null}
      {c.tipo === 'por_cobrar' ? (
        <Boton
          variante="secundario"
          etiqueta="Le presté más"
          icono="plus"
          alPresionar={() => router.push('/me-deben/nuevo' as never)}
        />
      ) : null}
      {c.tipo === 'tarjeta' ? (
        <Boton
          etiqueta="Pagar tarjeta"
          icono="hand-coins"
          alPresionar={() =>
            router.push({ pathname: '/registrar', params: { tipo: 'pago_deuda', destino: c.id } })
          }
        />
      ) : null}
      {c.tipo === 'prestamo' || c.tipo === 'otra_deuda' ? (
        <Boton
          etiqueta={c.tipo === 'prestamo' ? 'Pagar cuota' : 'Registrar un pago'}
          icono="hand-coins"
          alPresionar={() =>
            router.push({ pathname: '/registrar', params: { tipo: 'pago_deuda', destino: c.id } })
          }
        />
      ) : null}
      {OPERABLES.has(c.tipo) && c.tipo !== 'otra_deuda' ? (
        <Boton
          variante={c.tipo === 'tarjeta' ? 'secundario' : 'primario'}
          etiqueta="Registrar movimiento"
          icono="plus"
          alPresionar={() => router.push({ pathname: '/registrar', params: { cuenta: c.id } })}
        />
      ) : null}
      {PUEDE_PRINCIPAL.has(c.tipo) && !c.principal ? (
        <Boton
          variante="secundario"
          etiqueta="Hacer principal"
          icono="star"
          cargando={principal.isPending}
          alPresionar={() => void hacerPrincipal()}
        />
      ) : null}
    </View>
  );

  const propio =
    c.tipo === 'tarjeta' ? (
      <BloqueTarjeta c={c} alEditar={() => setEditando(true)} />
    ) : c.tipo === 'prestamo' ? (
      <BloquePrestamo c={c} alEditar={() => setEditando(true)} />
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
    <View style={{ gap: t.esp.xl, flex: v.grande ? 6 : undefined, minWidth: 0 }}>
      {archivada ? (
        <Aviso tono="aviso" titulo="Esta cuenta está archivada">
          No aparece en tus listas ni en lo disponible. Su historial se conserva.
        </Aviso>
      ) : null}
      {c.tipo === 'tarjeta' && !archivada ? <LadosTarjeta c={c} /> : null}
      <Heroe c={c} monedaBase={monedaBase} />
      {!archivada ? acciones : null}
      {propio}
      {completa && c.nota ? (
        <Seccion titulo="Nota">
          <Fila icono="note" titulo={c.nota} />
        </Seccion>
      ) : null}
    </View>
  );

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      <Cabecera
        titulo={c.nombre}
        subtitulo={subtitulo}
        volver
        encima={c.principal ? <Insignia etiqueta="Cuenta principal" tono="primario" /> : undefined}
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
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          {izquierda}
          <View style={{ flex: 5, minWidth: 320 }}>
            <UltimosMovimientos c={c} />
          </View>
        </View>
      ) : (
        <>
          {izquierda}
          <UltimosMovimientos c={c} />
        </>
      )}
      {editando ? <HojaEditar c={c} alCerrar={() => setEditando(false)} /> : null}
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
        ? 'Capital'
        : c.tipo === 'por_cobrar'
          ? saldo.startsWith('-')
            ? 'Te pagó de más'
            : 'Te debe'
          : 'Saldo';
  const mostrado = pasivo || c.tipo === 'por_cobrar' ? abs(saldo) : valorado ? valor : saldo;
  const ganancia =
    c.tipo === 'inversion' && comparar(valor, saldo) !== 0 ? restar(valor, saldo) : null;
  return (
    <Tarjeta tono="tinta" estilo={{ padding: t.esp.xl, gap: t.esp.sm }}>
      <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
        {etiqueta}
      </Texto>
      <Monto
        valor={mostrado}
        moneda={c.moneda}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: t.c.sobreTinta }}
      />
      {c.moneda !== monedaBase ? (
        <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.85 }}>
          {base
            ? `Equivale a ${textoMonto(abs(base), monedaBase)} con la tasa de hoy.`
            : `Falta la tasa de ${c.moneda} para verlo en ${monedaBase}. Agrégala en Ajustes.`}
        </Texto>
      ) : null}
      {ganancia ? (
        <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.85 }}>
          {`Invertiste ${textoMonto(saldo, c.moneda)}. ${ganancia.startsWith('-') ? 'Pierdes' : 'Ganas'} ${textoMonto(abs(ganancia), c.moneda)} según tu última valoración.`}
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
  const minimo = !esCero(deuda) && tasa !== null ? costoDelMinimo(deuda, tasa) : null;

  if (!e.configurada) {
    return (
      <Aviso
        tono="info"
        titulo="Agrega el día de corte y el de pago"
        accion={{ etiqueta: 'Completar datos de la tarjeta', alPresionar: alEditar }}
      >
        Con esos dos días te decimos cuánto pagar y hasta cuándo, para que no te cobren intereses.
      </Aviso>
    );
  }
  const sinIntereses = monto(e.pago_sin_intereses);
  return (
    <Seccion titulo="Tu tarjeta este mes" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        {e.sin_corte ? (
          <View style={{ gap: t.esp.xs }}>
            <Texto rol="subtitulo">Tu primer corte aquí llega pronto</Texto>
            <Texto rol="cuerpo" tono="suave">
              {`Koontar empieza a contar desde hoy. Para el pago de este mes, mira en tu estado de cuenta cuánto pagar${e.fecha_limite ? ` antes del ${fechas.corta(e.fecha_limite, hoy)}` : ''}. Desde el corte del ${e.proximo_corte ? fechas.corta(e.proximo_corte, hoy) : 'próximo mes'} te lo decimos nosotros.`}
            </Texto>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
            <Kpi
              etiqueta="Para no pagar intereses"
              valor={<Monto valor={sinIntereses} moneda={c.moneda} rol="cifraGrande" />}
              nota={
                e.fecha_limite
                  ? esCero(sinIntereses)
                    ? 'Ya pagaste lo del último corte.'
                    : `Paga a más tardar el ${fechas.corta(e.fecha_limite, hoy)} (${fechas.plazo(e.fecha_limite, hoy)}).`
                  : 'Agrega el día de pago para saber hasta cuándo.'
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
              valor={<Monto valor={monto(e.pago_minimo)} moneda={c.moneda} rol="cifraGrande" />}
              nota={
                esCero(monto(e.pago_minimo)) && !esCero(sinIntereses)
                  ? 'Ya lo cubriste. Lo que falta genera intereses.'
                  : 'Pagar solo esto genera intereses.'
              }
            />
          </View>
        )}
        {e.del_banco && e.ultimo_corte ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
            <Icono nombre="seal-check" tamano={18} color={t.c.exito} />
            <View style={{ flex: 1 }}>
              <Texto rol="nota" tono="suave">
                {`Son las cifras de tu estado del ${fechas.corta(e.ultimo_corte, hoy)}, menos lo que has pagado.`}
              </Texto>
            </View>
          </View>
        ) : !e.sin_corte ? (
          <Texto rol="nota" tono="tenue">
            Es un cálculo de Koontar. Importa tu estado de tarjeta y verás las cifras de tu banco.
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
              <Texto rol="etiqueta" tono="suave">
                {`Disponible: ${textoMonto(monto(e.disponible), c.moneda)} de ${textoMonto(limite, c.moneda)}`}
              </Texto>
              {uso !== null ? (
                <Texto rol="etiqueta" tono={uso > 0.7 ? 'aviso' : 'suave'}>
                  {`Usas ${Math.round(uso * 100)} %`}
                </Texto>
              ) : null}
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
                Usar menos del 30 % de tu límite ayuda a tu historial de crédito.
              </Texto>
            ) : null}
          </View>
        ) : null}
        {completa && !e.sin_corte ? (
          <>
            <Divisor />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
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
            </View>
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
            ? 'Con el mínimo no terminarías de pagar nunca: los intereses crecen más rápido que lo que abonas.'
            : `Tardarías ${textoMeses(minimo.meses)} en saldarla y pagarías ${textoMonto(minimo.intereses, c.moneda, { decimales: false })} solo en intereses.`}
        </Aviso>
      ) : !esCero(deuda) && tasa === null ? (
        <Aviso
          tono="info"
          titulo="Agrega la tasa de tu tarjeta"
          accion={{ etiqueta: 'Editar tarjeta', alPresionar: alEditar }}
        >
          Con la tasa te decimos cuánto te cuesta pagar solo el mínimo.
        </Aviso>
      ) : null}
    </Seccion>
  );
}

// ------------------------------------------------------------------ préstamo

function BloquePrestamo({ c, alEditar }: { c: CuentaConSaldo; alEditar: () => void }) {
  const oculto = usePreferencias().ocultarMontos;
  const t = useTema();
  const v = useVentana();
  const { hoy, completa } = useEspacio();
  const [todas, setTodas] = useState(false);
  const r = useMemo(() => amortizacion(c, hoy, esCero(c.saldo) ? null : abs(c.saldo)), [c, hoy]);
  const informal = c.informal ? <BloqueRedito c={c} /> : null;
  if ('falta' in r) {
    return (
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
  const desde = todas ? 0 : Math.max(0, pagadas - 1);
  const visibles = todas ? filas : filas.slice(desde, desde + (completa ? 8 : 5));
  const cuota = montoONulo(c.cuota) ?? filas[0]?.cuota ?? '0';
  return (
    <View style={{ gap: t.esp.lg }}>
      {informal}
      <Seccion titulo="Tus pagos" sinCaja>
        <Tarjeta estilo={{ gap: t.esp.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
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
                nota="Lo que pagas de más por el préstamo."
              />
            ) : null}
          </View>
          <Barra
            valor={filas.length ? Math.min(pagadas, filas.length) / filas.length : 0}
            tono="entrada"
            etiqueta={`Pagaste ${Math.min(pagadas, filas.length)} de ${filas.length} cuotas`}
          />
          <Texto rol="nota" tono="tenue">
            {estimado
              ? 'Las cuotas pagadas salen de lo que debes hoy. Agrega la fecha de la primera cuota para que el calendario sea exacto.'
              : 'Las cuotas pagadas se cuentan por fecha, según el plan. Tu saldo real sale de los pagos que registras.'}
          </Texto>
        </Tarjeta>
      </Seccion>
      <Seccion
        titulo="Tabla de amortización"
        accion={
          filas.length > visibles.length || todas
            ? {
                etiqueta: todas ? 'Ver menos' : 'Ver toda la tabla',
                alPresionar: () => setTodas((x) => !x),
              }
            : undefined
        }
      >
        {v.amplia ? (
          <View>
            <FilaTabla
              celdas={[
                'Cuota',
                'Fecha',
                `Pago (${simbolo(c.moneda)})`,
                'Interés',
                'Capital',
                'Queda',
              ]}
              cabecera
            />
            {visibles.map((f) => (
              <View key={f.numero}>
                <Divisor />
                <FilaTabla
                  pagada={f.numero <= pagadas}
                  celdas={[
                    f.numero <= pagadas ? `${f.numero} · pagada` : String(f.numero),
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
            ))}
          </View>
        ) : (
          visibles.map((f, i) => (
            <View key={f.numero}>
              {i > 0 ? <Divisor sangria={16} /> : null}
              <Fila
                icono={f.numero <= pagadas ? 'check-circle' : 'calendar'}
                titulo={`Cuota ${f.numero} · ${fechas.corta(f.fecha, hoy)}${f.numero <= pagadas ? ' · pagada' : ''}`}
                subtitulo={`Interés ${textoMonto(f.interes, c.moneda)} · Capital ${textoMonto(f.capital, c.moneda)}`}
                valor={<Monto valor={f.cuota} moneda={c.moneda} />}
                valorSub={`Queda ${textoMonto(f.saldo, c.moneda, { decimales: false })}`}
              />
            </View>
          ))
        )}
      </Seccion>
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
            flex: i === 0 ? 1 : i === 1 ? 1.1 : 1.15,
            alignItems: i >= 2 ? 'flex-end' : 'flex-start',
          }}
        >
          <Texto
            rol={cabecera ? 'rotulo' : i >= 2 ? 'cifra' : 'etiqueta'}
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
        ? `Cada mes el rédito es ${textoMonto(r.redito, c.moneda)}. Con lo que pagas, lo que debes no baja nunca: abona algo al capital además del rédito.`
        : `Cada mes ${textoMonto(r.redito, c.moneda)} se van en rédito y ${textoMonto(r.abonoCapital, c.moneda)} bajan lo que debes.`}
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
        titulo="Agrega la tasa del certificado"
        accion={{ etiqueta: 'Editar certificado', alPresionar: alEditar }}
      >
        Con la tasa te decimos cuánto te paga cada mes.
      </Aviso>
    );
  }
  return (
    <Seccion titulo="Rendimiento" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
          <Kpi
            etiqueta="Te queda cada mes"
            valor={<Monto valor={r.neto} moneda={c.moneda} tipo="entrada" rol="cifraGrande" />}
            nota={`Interés de ${textoMonto(r.bruto, c.moneda)} menos ${r.retencionPct} % de retención (${textoMonto(r.retencion, c.moneda)}).`}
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
        </View>
        {c.fecha_vencimiento ? (
          <Fila
            icono="hourglass"
            titulo={
              r.vencido
                ? `Venció el ${fechas.corta(c.fecha_vencimiento, hoy)}`
                : `Vence el ${fechas.corta(c.fecha_vencimiento, hoy)}`
            }
            subtitulo={
              r.vencido
                ? 'Decide si lo renuevas o pasas el dinero a otra cuenta.'
                : fechas.plazo(c.fecha_vencimiento, hoy)
            }
          />
        ) : (
          <Enlace etiqueta="Agregar la fecha de vencimiento" alPresionar={alEditar} />
        )}
        <Texto rol="nota" tono="tenue">
          Es un cálculo aproximado con interés simple mensual. Tu banco puede capitalizar distinto.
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
      emergente('Valoración guardada');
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
      emergente(`Valoración del ${fechas.corta(v.fecha, hoy)} borrada`, {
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
    <Seccion
      titulo="Valoraciones"
      pie="Tu patrimonio usa la valoración más reciente. Sin valoraciones, cuenta lo que pusiste."
    >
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
          titulo="Todavía no hay valoraciones"
          subtitulo={
            c.tipo === 'bien'
              ? 'Anota cuánto vale cuando lo tases o veas su precio.'
              : 'Anota cuánto vale tu inversión según tu estado de cuenta.'
          }
        />
      ) : (
        visibles.map((x, i) => {
          const previa = lista[i + 1];
          const cambio = previa ? restar(x.valor, previa.valor) : null;
          return (
            <View key={x.fecha}>
              {i > 0 ? <Divisor sangria={16} /> : null}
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
                    etiqueta={`Borrar la valoración del ${fechas.corta(x.fecha, hoy)}`}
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
        <Texto rol="cuerpoFuerte">Agregar valoración</Texto>
        <Campo
          etiqueta="Cuánto vale"
          value={valor}
          onChangeText={setValor}
          keyboardType="decimal-pad"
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
          etiqueta="Guardar valoración"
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
        subtitulo="Cuotas, turnos y participantes se manejan en el SAN."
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
          titulo="Todavía no hay movimientos aquí"
          texto={
            c.archivada_en
              ? 'Esta cuenta no tuvo movimientos además de su saldo inicial.'
              : esCero(monto(c.saldo))
                ? 'Cuando registres un gasto, un ingreso o un pago en esta cuenta, aparecerá aquí.'
                : 'El saldo de arriba es con el que la agregaste. Lo que registres desde hoy aparecerá aquí.'
          }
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
                ? `${importe.startsWith('-') ? 'a' : 'de'} ${nombreCuenta(otra.cuenta_id) ?? 'otra cuenta'}`
                : NOMBRE_MOV[m.tipo]
              : cat && titulo !== cat.nombre
                ? cat.nombre
                : null,
            m.estado === 'por_confirmar' ? 'por confirmar' : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <View key={m.id}>
              {i > 0 ? <Divisor sangria={16} /> : null}
              <Fila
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
      visible
      alCerrar={alCerrar}
      titulo={`Editar ${c.nombre}`}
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
      <Texto rol="nota" tono="tenue">
        El tipo y la moneda no se cambian. Para corregir el saldo, registra un ajuste.
      </Texto>
    </Hoja>
  );
}

// ------------------------------------------------------------------ archivar

function HojaArchivar({ c, alCerrar }: { c: CuentaConSaldo; alCerrar: () => void }) {
  const t = useTema();
  const emergente = useEmergente();
  const cuentas = useCuentas();
  const archivar = useArchivarCuenta();
  const saldo = monto(c.saldo);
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
      emergente(`${c.nombre} quedó archivada`);
      alCerrar();
      router.replace('/patrimonio');
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo={`Archivar ${c.nombre}`}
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
        Deja de aparecer en tus listas y en lo disponible para gastar. Su historial se conserva.
        Esto no se puede deshacer desde la app.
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
              ? 'Elige desde qué cuenta se paga, o déjala en cero con un ajuste si ya no la debes.'
              : 'Elige a qué cuenta pasa ese dinero, o déjala en cero con un ajuste si ya no lo tienes.'}
          </Aviso>
          <Texto rol="etiqueta" tono="suave">
            {debe ? 'Pagar desde' : 'Pasar el saldo a'}
          </Texto>
          <Chips
            etiqueta={debe ? 'Cuenta desde la que se paga' : 'Cuenta a la que pasa el saldo'}
            opciones={[
              ...destinos.map((x) => ({ valor: x.id, etiqueta: x.nombre })),
              {
                valor: 'ajustar',
                etiqueta: 'Dejarla en cero con un ajuste',
                icono: 'sliders' as const,
              },
            ]}
            activos={eleccion ? [eleccion] : []}
            alCambiar={(x) => setEleccion(x)}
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
