// Detalle de un SAN: calendario de turnos, quién debe, pagar mi cuota, recibir mi turno y
// marcar los pagos de los demás participantes.
import {
  aMensaje,
  calendarioSan,
  ORGANIZADOR,
  fechas,
  multiplicar,
  quienDebe,
  restar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { nombreConMoneda } from '@/features/patrimonio/logica';
import { mandar, siEspera } from '@/lib/cola';
import { useAccion, useCuentas, useSan } from '@/lib/datos';
import { releerTodo } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { rpc, supabase } from '@/lib/supabase';
import type { San } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  Chips,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  FilaInterruptor,
  Insignia,
  Kpi,
  MensajeError,
  Seccion,
  Tarjeta,
  Texto,
  Barra,
  Reparto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  misRondas,
  montoOrganizador,
  montoTurno,
  rondaPorPagar,
  type EstadoRonda,
} from '@/features/plan/logica';
import { cuentasOperables, fechaLarga, iconoCuenta } from '@/features/plan/ui';

const FRECUENCIA: Record<San['frecuencia'], string> = {
  semanal: 'cada semana',
  quincenal: 'cada quincena',
  mensual: 'cada mes',
};
const ESTADO: Record<EstadoRonda, { texto: string; tono: 'exito' | 'aviso' | 'neutro' }> = {
  pagada: { texto: 'Pagaste', tono: 'exito' },
  vencida: { texto: 'Te falta pagar', tono: 'aviso' },
  pendiente: { texto: 'Por pagar', tono: 'neutro' },
  sin_turno: { texto: '', tono: 'neutro' },
  mia: { texto: 'Para ti', tono: 'exito' },
};

/** "SAN Vecinos", sin repetir la palabra si el nombre ya la trae. */
const conSan = (n: string) => (/^san\b/i.test(n) ? n : `SAN ${n}`);

type Pago = { ronda: number; turno: number; pagado_en: string };

export default function DetalleSan() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { completa, hoy, moneda } = useEspacio();
  const q = useSan(id);
  const [hoja, setHoja] = useState<
    | null
    | { tipo: 'pagar'; ronda: number | null }
    | { tipo: 'recibir' }
    | { tipo: 'cobrar' }
    | { tipo: 'ronda'; ronda: number }
  >(null);
  const [todas, setTodas] = useState(false);

  const terminar = useAccion(async (terminado: boolean) => {
    const { error } = await supabase
      .from('sanes')
      .update({ terminado_en: terminado ? new Date().toISOString() : null })
      .eq('id', id);
    if (error) throw error;
  });

  if (q.isPending) {
    return (
      <Pantalla>
        <Cabecera titulo="SAN" volver />
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={300} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla>
        <Cabecera titulo="SAN" volver />
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }
  const { san, participantes, pagos, cobrada } = q.data;
  if (!san) {
    return (
      <Pantalla>
        <Cabecera titulo="SAN" volver />
        <EstadoVacio
          icono="users-three"
          titulo="Este SAN ya no existe"
          texto="Puede que lo hayan borrado desde otro dispositivo."
          accion={{ etiqueta: 'Ir a Plan', alPresionar: () => router.replace('/plan') }}
        />
      </Pantalla>
    );
  }

  const nombre = (turno: number) =>
    turno === ORGANIZADOR
      ? san.organizo
        ? 'tú, por organizar'
        : 'quien organiza'
      : turno === san.mi_turno
        ? 'Tú'
        : (participantes.find((p) => p.turno === turno)?.nombre ?? `Turno ${turno}`);
  const extra = san.ronda_extra ?? null;
  const calendario = calendarioSan(san.fecha_inicio, san.frecuencia, san.participantes, extra);
  const rondas = misRondas(
    san.fecha_inicio,
    san.frecuencia,
    san.participantes,
    san.mi_turno,
    pagos,
    hoy,
    extra,
    san.organizo,
  );
  const debe = quienDebe(
    calendario,
    san.participantes,
    pagos,
    hoy,
    san.organizo ? san.mi_turno : null,
  );
  // La ronda que me quedo por organizar, si la hay.
  const rondaMia =
    extra && san.organizo ? calendario.find((r) => r.recibe === ORGANIZADOR) : undefined;
  const misCuotas = calendario.length - (rondaMia ? 1 : 0);
  const porOrganizar = montoOrganizador(san.cuota, san.participantes, san.mi_turno);
  const porPagar = rondaPorPagar(rondas);
  const recibe = montoTurno(san.cuota, san.participantes);
  const miRonda = san.mi_turno ? calendario.find((r) => r.recibe === san.mi_turno) : undefined;
  const pagadas = rondas.filter((r) => r.estado === 'pagada').length;
  const pagado = multiplicar(san.cuota, String(pagadas));
  const faltaPagar = restar(multiplicar(san.cuota, String(misCuotas)), pagado);
  const ultima = calendario[calendario.length - 1];
  const termino = !!ultima && ultima.fecha <= hoy;

  async function cambiarTerminado(terminado: boolean) {
    try {
      await terminar.mutateAsync(terminado);
      emergente(terminado ? 'SAN marcado como terminado' : 'SAN abierto de nuevo', {
        deshacer: async () => {
          try {
            const { error } = await supabase
              .from('sanes')
              .update({ terminado_en: terminado ? null : new Date().toISOString() })
              .eq('id', id);
            if (error) throw error;
            releerTodo();
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  const resumen = (
    <Tarjeta>
      <View style={{ gap: t.esp.md }}>
        {san.mi_turno && miRonda ? (
          <>
            <Texto rol="etiqueta" tono="suave">
              {san.recibido_en
                ? `Recibiste el SAN el ${fechaLarga(san.recibido_en)}`
                : `Recibes el ${fechaLarga(miRonda.fecha)}`}
            </Texto>
            <Monto valor={recibe} moneda={moneda} rol="cifraHeroe" ajustar decimales={false} />
          </>
        ) : (
          <Texto rol="cuerpo" tono="suave">
            Organizas, sin turno.
          </Texto>
        )}
        {san.mi_turno ? (
          <View style={{ gap: t.esp.md }}>
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Texto rol="etiqueta" tono="suave">
                  Cuotas pagadas
                </Texto>
                <Texto rol="cifra">{`${pagadas} de ${misCuotas}`}</Texto>
              </View>
              <Barra
                valor={pagadas / misCuotas}
                tono="entrada"
                alto={12}
                motiva
                etiqueta={`Pagaste ${pagadas} de ${misCuotas} cuotas`}
              />
            </View>
            <Reparto>
              <Kpi
                etiqueta="Llevas pagado"
                valor={<Monto valor={pagado} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta={san.recibido_en ? 'Debes todavía' : 'Te falta pagar'}
                valor={<Monto valor={faltaPagar} moneda={moneda} decimales={false} />}
              />
            </Reparto>
            <Texto rol="nota" tono="tenue">
              {san.recibido_en
                ? 'Ya recibiste: lo que falta es deuda.'
                : 'Antes de tu turno, lo pagado es ahorro.'}
              {extra && !san.organizo
                ? ` Entrar te cuesta ${textoMonto(san.cuota, moneda, { decimales: false })}, la cuota de quien organiza.`
                : ''}
            </Texto>
          </View>
        ) : null}
        {rondaMia ? (
          <>
            <Divisor />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Texto rol="etiqueta" tono="suave">
                  {cobrada
                    ? `Por organizar, cobraste el ${fechas.corta(cobrada, hoy)}`
                    : `Por organizar, el ${fechas.corta(rondaMia.fecha, hoy)}`}
                </Texto>
                <Monto valor={porOrganizar} moneda={moneda} decimales={false} />
              </View>
              {cobrada || san.terminado_en ? null : (
                <Boton
                  tamano="sm"
                  variante={rondaMia.fecha <= hoy ? 'primario' : 'secundario'}
                  etiqueta="Cobrar"
                  etiquetaAccesible="Cobrar mi ronda de organizar"
                  alPresionar={() => setHoja({ tipo: 'cobrar' })}
                />
              )}
            </View>
          </>
        ) : null}
        {!san.terminado_en && san.mi_turno ? (
          <View
            style={{
              flexDirection: v.amplia ? 'row' : 'column',
              flexWrap: v.amplia ? 'wrap' : 'nowrap',
              gap: t.esp.sm,
            }}
          >
            {porPagar ? (
              <Boton
                ancho={!v.amplia}
                icono="hand-coins"
                etiqueta={`Pagar la cuota ${porPagar}`}
                alPresionar={() => setHoja({ tipo: 'pagar', ronda: porPagar })}
              />
            ) : null}
            {/* Antes de tu turno es la excepción: no compite con pagar la cuota ni se confunde con
                recibirlo a tiempo. */}
            {san.recibido_en ? null : miRonda && miRonda.fecha <= hoy ? (
              <Boton
                ancho={!v.amplia}
                icono="arrow-down"
                etiqueta="Recibir el SAN"
                alPresionar={() => setHoja({ tipo: 'recibir' })}
              />
            ) : (
              <Boton
                ancho={!v.amplia}
                variante="fantasma"
                etiqueta="Me lo adelantaron"
                alPresionar={() => setHoja({ tipo: 'recibir' })}
              />
            )}
          </View>
        ) : null}
      </View>
    </Tarjeta>
  );

  const deudores = (
    <Seccion
      titulo="Quién debe"
      pie={san.organizo ? 'Toca a alguien para marcar su pago.' : undefined}
    >
      {debe.length === 0 ? (
        <Fila
          icono="check-circle"
          titulo="Todos están al día"
          subtitulo="Nadie tiene cuotas vencidas sin pagar."
        />
      ) : (
        debe.map((d, i) => (
          <View key={d.turno}>
            {i > 0 ? <Divisor sangria={70} /> : null}
            <Fila
              icono="warning"
              titulo={nombre(d.turno)}
              subtitulo={`${d.rondas.length === 1 ? 'Ronda' : 'Rondas'} ${d.rondas.join(', ')}`}
              valor={
                <Monto
                  valor={multiplicar(san.cuota, String(d.rondas.length))}
                  moneda={moneda}
                  decimales={false}
                />
              }
              alPresionar={() =>
                d.turno === san.mi_turno
                  ? setHoja({ tipo: 'pagar', ronda: d.rondas[0] ?? null })
                  : setHoja({ tipo: 'ronda', ronda: d.rondas[0]! })
              }
            />
          </View>
        ))
      )}
    </Seccion>
  );

  const visibles =
    todas || completa
      ? rondas
      : rondas.filter((r) => r.estado !== 'pagada' || r.fecha >= hoy).slice(0, 6);
  const turnos = (
    <Seccion titulo="Calendario de turnos" pie="Toca una ronda para marcar quién pagó.">
      {visibles.map((r, i) => {
        const est = ESTADO[r.estado];
        return (
          <View key={r.ronda}>
            {i > 0 ? <Divisor sangria={70} /> : null}
            <Fila
              icono={
                r.recibe === san.mi_turno || r.estado === 'mia'
                  ? 'hand-coins'
                  : r.fecha <= hoy
                    ? 'check'
                    : 'calendar'
              }
              titulo={`${r.ronda}. ${fechas.corta(r.fecha, hoy)}`}
              subtitulo={`${r.recibe === san.mi_turno ? 'Recibes tú' : r.estado === 'mia' ? 'Recibes tú, por organizar' : `Recibe ${nombre(r.recibe)}`}${r.pagadosRonda ? ` · ${r.pagadosRonda} pagos` : ''}`}
              seleccionada={r.recibe === san.mi_turno}
              fin={est.texto ? <Insignia etiqueta={est.texto} tono={est.tono} /> : undefined}
              alPresionar={() => setHoja({ tipo: 'ronda', ronda: r.ronda })}
            />
          </View>
        );
      })}
      {!todas && !completa && visibles.length < rondas.length ? (
        <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: t.esp.sm }}>
          <Enlace etiqueta={`Ver las ${rondas.length} rondas`} alPresionar={() => setTodas(true)} />
        </View>
      ) : null}
    </Seccion>
  );

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      <Cabecera
        titulo={san.nombre}
        subtitulo={`${textoMonto(san.cuota, moneda, { decimales: false })} ${FRECUENCIA[san.frecuencia]}, ${san.participantes} personas`}
        volver
      />
      {san.terminado_en ? (
        <Aviso
          tono="exito"
          titulo="Este SAN terminó"
          accion={{ etiqueta: 'Abrirlo de nuevo', alPresionar: () => void cambiarTerminado(false) }}
        >
          Ya no aparece entre tus SAN activos.
        </Aviso>
      ) : null}
      {v.doble ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {resumen}
            {deudores}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>{turnos}</View>
        </View>
      ) : (
        <>
          {resumen}
          {deudores}
          {turnos}
        </>
      )}
      {!san.terminado_en && (termino || completa) ? (
        <Boton
          variante="fantasma"
          icono="seal-check"
          etiqueta="Marcar el SAN como terminado"
          cargando={terminar.isPending}
          alPresionar={() => void cambiarTerminado(true)}
        />
      ) : null}

      {hoja?.tipo === 'pagar' ? (
        <HojaPagar san={san} rondas={rondas} inicial={hoja.ronda} alCerrar={() => setHoja(null)} />
      ) : null}
      {hoja?.tipo === 'recibir' ? (
        <HojaRecibir san={san} fechaTurno={miRonda?.fecha ?? null} alCerrar={() => setHoja(null)} />
      ) : null}
      {hoja?.tipo === 'cobrar' ? (
        <HojaRecibir
          san={san}
          porOrganizar={porOrganizar}
          fechaTurno={rondaMia?.fecha ?? null}
          alCerrar={() => setHoja(null)}
        />
      ) : null}
      {hoja?.tipo === 'ronda' ? (
        <HojaRonda
          san={san}
          ronda={hoja.ronda}
          fecha={calendario[hoja.ronda - 1]?.fecha ?? san.fecha_inicio}
          recibe={calendario[hoja.ronda - 1]?.recibe ?? hoja.ronda}
          pagos={pagos}
          nombre={nombre}
          alPagarMia={() => setHoja({ tipo: 'pagar', ronda: hoja.ronda })}
          alCerrar={() => setHoja(null)}
        />
      ) : null}
    </Pantalla>
  );
}

function useCuentaPorDefecto(): [
  string | null,
  (id: string) => void,
  ReturnType<typeof cuentasOperables>,
] {
  const cuentas = useCuentas();
  const operables = cuentasOperables(cuentas.data);
  const [elegida, setElegida] = useState<string | null>(null);
  const cuentaId = elegida ?? (operables.find((c) => c.principal) ?? operables[0])?.id ?? null;
  return [cuentaId, setElegida, operables];
}

function HojaPagar({
  san,
  rondas,
  inicial,
  alCerrar,
}: {
  san: San;
  rondas: ReturnType<typeof misRondas>;
  inicial: number | null;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { moneda, hoy } = useEspacio();
  const pendientes = rondas.filter((r) => r.estado === 'vencida' || r.estado === 'pendiente');
  const [ronda, setRonda] = useState<number | null>(inicial ?? pendientes[0]?.ronda ?? null);
  const [cuentaId, setCuentaId, operables] = useCuentaPorDefecto();
  const [error, setError] = useState<string | null>(null);
  const solicitud = useRef(nuevaSolicitud());
  const pagar = useAccion((x: { ronda: number; cuenta: string }) =>
    mandar<string>({
      solicitud_id: solicitud.current,
      espacio_id: san.espacio_id,
      fn: 'pagar_cuota_san',
      args: {
        p_san: san.id,
        p_ronda: x.ronda,
        p_cuenta: x.cuenta,
        p_fecha: hoy,
        p_solicitud: solicitud.current,
      },
      hechoSi: 'cuota_ya_pagada',
      cuerpo: {
        tipo: 'transferencia',
        descripcion: `Cuota ${x.ronda} de ${san.nombre}`,
        monto: san.cuota,
        cuenta_id: x.cuenta,
        fecha: hoy,
      },
    }),
  );
  const cuenta = operables.find((c) => c.id === cuentaId);

  async function enviar() {
    if (!ronda) return setError('Elige qué cuota pagas.');
    if (!cuentaId) return setError('Elige de qué cuenta sale.');
    setError(null);
    try {
      const r = await pagar.mutateAsync({ ronda, cuenta: cuentaId });
      hapticos.exito();
      emergente(
        `Pagaste la cuota ${ronda} de ${san.nombre}: ${textoMonto(san.cuota, moneda)}${siEspera(r)}`,
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo="Pagar cuota"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={ronda ? `Pagar ${textoMonto(san.cuota, moneda)}` : 'Pagar'}
            ancho
            tamano="lg"
            cargando={pagar.isPending}
            deshabilitado={pendientes.length === 0}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      {pendientes.length === 0 ? (
        <Aviso tono="exito" titulo="Estás al día">
          Ya pagaste todas tus cuotas de este SAN.
        </Aviso>
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <Texto rol="etiqueta" tono="suave">
              ¿Qué cuota pagas?
            </Texto>
            <Chips
              etiqueta="Cuota a pagar"
              opciones={pendientes.map((r) => ({
                valor: String(r.ronda),
                etiqueta: `Ronda ${r.ronda} · ${r.fecha <= hoy ? 'vencida' : fechas.corta(r.fecha, hoy)}`,
              }))}
              activos={ronda ? [String(ronda)] : []}
              alCambiar={(x) => {
                setRonda(Number(x));
                solicitud.current = nuevaSolicitud();
              }}
            />
          </View>
          <View style={{ gap: 8 }}>
            <Texto rol="etiqueta" tono="suave">
              Sale de
            </Texto>
            {operables.length === 0 ? (
              <Enlace
                etiqueta="Agregar una cuenta"
                alPresionar={() => router.push('/cuenta/nueva')}
              />
            ) : (
              <Chips
                etiqueta="Cuenta de donde sale"
                opciones={operables.map((c) => ({
                  valor: c.id,
                  etiqueta: nombreConMoneda(c, moneda),
                  icono: iconoCuenta(c),
                }))}
                activos={cuentaId ? [cuentaId] : []}
                alCambiar={(x) => {
                  setCuentaId(x);
                  solicitud.current = nuevaSolicitud();
                }}
              />
            )}
            {cuenta ? (
              <Texto rol="nota" tono="tenue">
                Saldo en {cuenta.nombre}: {textoMonto(cuenta.saldo, cuenta.moneda)}
              </Texto>
            ) : null}
          </View>
          <Texto rol="nota" tono="tenue">
            {rondas.find((r) => r.ronda === ronda)?.recibe === ORGANIZADOR
              ? 'Esta es para quien organiza: cuenta como gasto.'
              : 'No cuenta como gasto: te lo devuelven en tu turno.'}
          </Texto>
        </>
      )}
    </Hoja>
  );
}

function HojaRecibir({
  san,
  porOrganizar,
  fechaTurno,
  alCerrar,
}: {
  san: San;
  /** La ronda del organizador: lo que cobra, que es un ingreso y no un ahorro que vuelve. */
  porOrganizar?: string;
  fechaTurno: string | null;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { moneda, hoy } = useEspacio();
  const [cuentaId, setCuentaId, operables] = useCuentaPorDefecto();
  const [error, setError] = useState<string | null>(null);
  const recibir = useAccion((cuenta: string) =>
    rpc<string>(porOrganizar ? 'cobrar_ronda_san' : 'recibir_san', {
      p_san: san.id,
      p_cuenta: cuenta,
    }),
  );
  const antes = !!fechaTurno && fechaTurno > hoy;
  const monto = porOrganizar ?? montoTurno(san.cuota, san.participantes);

  async function enviar() {
    if (!cuentaId) return setError('Elige a qué cuenta entra.');
    setError(null);
    try {
      const mov = await recibir.mutateAsync(cuentaId);
      hapticos.exito();
      emergente(`Recibiste ${textoMonto(monto, moneda)} de ${conSan(san.nombre)}`, {
        // Borrar ese movimiento deja el SAN como estaba.
        deshacer: async () => {
          try {
            await rpc('borrar_movimiento', { p_id: mov });
            releerTodo();
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={
        antes ? '¿Ya te dieron el dinero?' : porOrganizar ? 'Cobrar tu ronda' : 'Recibir el SAN'
      }
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={
              antes
                ? `Sí, recibí ${textoMonto(monto, moneda)}`
                : `Recibir ${textoMonto(monto, moneda)}`
            }
            ancho
            tamano="lg"
            cargando={recibir.isPending}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      <View style={{ gap: 4 }}>
        <Texto rol="etiqueta" tono="suave">
          Recibes
        </Texto>
        <Monto valor={monto} moneda={moneda} rol="cifraGrande" />
      </View>
      {antes ? (
        <Aviso tono="aviso" titulo={`Te toca el ${fechaLarga(fechaTurno)}`}>
          Sigue solo si te lo adelantaron o cambiaste el turno.{' '}
          {porOrganizar ? '' : 'Desde hoy, lo que falte pagar es deuda.'}
        </Aviso>
      ) : null}
      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          Entra a
        </Texto>
        {operables.length === 0 ? (
          <Enlace etiqueta="Agregar una cuenta" alPresionar={() => router.push('/cuenta/nueva')} />
        ) : (
          <Chips
            etiqueta="Cuenta donde entra"
            opciones={operables.map((c) => ({
              valor: c.id,
              etiqueta: c.nombre,
              icono: iconoCuenta(c),
            }))}
            activos={cuentaId ? [cuentaId] : []}
            alCambiar={setCuentaId}
          />
        )}
      </View>
      {porOrganizar || !antes ? (
        <Texto rol="nota" tono="tenue">
          {porOrganizar ? 'Cuenta como ingreso.' : 'Lo que falte pagar ya es deuda.'}
        </Texto>
      ) : null}
    </Hoja>
  );
}

function HojaRonda({
  san,
  ronda,
  fecha,
  recibe,
  pagos,
  nombre,
  alPagarMia,
  alCerrar,
}: {
  san: San;
  ronda: number;
  fecha: string;
  recibe: number;
  pagos: Pago[];
  nombre: (turno: number) => string;
  alPagarMia: () => void;
  alCerrar: () => void;
}) {
  const emergente = useEmergente();
  const { moneda } = useEspacio();
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState<number | null>(null);
  const marcar = useAccion((x: { turno: number; pagado: boolean }) =>
    rpc('marcar_pago_san', { p_san: san.id, p_ronda: ronda, p_turno: x.turno, p_pagado: x.pagado }),
  );
  const anular = useAccion(() => rpc('anular_cuota_san', { p_san: san.id, p_ronda: ronda }));
  const deLaRonda = pagos.filter((p) => p.ronda === ronda);
  // En la ronda que me quedo por organizar, yo no pago.
  const pagan = Array.from({ length: san.participantes }, (_, i) => i + 1).filter(
    (n) => !(recibe === ORGANIZADOR && san.organizo && n === san.mi_turno),
  );

  async function anularMia() {
    setError(null);
    setEnCurso(san.mi_turno ?? 0);
    try {
      await anular.mutateAsync(undefined);
      hapticos.toque();
      emergente('Cuota anulada. La transferencia está en la papelera de Movimientos.');
    } catch (e) {
      setError(aMensaje(e));
    } finally {
      setEnCurso(null);
    }
  }

  async function cambiar(turno: number, pagado: boolean) {
    setError(null);
    setEnCurso(turno);
    try {
      await marcar.mutateAsync({ turno, pagado });
      hapticos.toque();
      if (!pagado) {
        emergente(`Pago de ${nombre(turno)} desmarcado`, {
          deshacer: async () => {
            try {
              await rpc('marcar_pago_san', {
                p_san: san.id,
                p_ronda: ronda,
                p_turno: turno,
                p_pagado: true,
              });
              releerTodo();
            } catch (e) {
              emergente(aMensaje(e), { error: true });
            }
          },
        });
      }
    } catch (e) {
      setError(aMensaje(e));
    } finally {
      setEnCurso(null);
    }
  }

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo={`Ronda ${ronda}`}
      pie={<MensajeError>{error}</MensajeError>}
    >
      <View style={{ gap: 4 }}>
        <Texto rol="etiqueta" tono="suave">
          {fechaLarga(fecha)} ·{' '}
          {recibe === san.mi_turno
            ? 'recibes tú'
            : recibe === ORGANIZADOR && san.organizo
              ? 'recibes tú, por organizar'
              : `recibe ${nombre(recibe)}`}
        </Texto>
        <Texto rol="cuerpo">
          Pagaron {deLaRonda.length} de {pagan.length}:{' '}
          {textoMonto(multiplicar(san.cuota, String(deLaRonda.length)), moneda)} de{' '}
          {textoMonto(multiplicar(san.cuota, String(pagan.length)), moneda)}.
        </Texto>
      </View>
      <Seccion>
        {pagan.map((turno, i) => {
          const pago = deLaRonda.find((p) => p.turno === turno);
          return (
            <View key={turno}>
              {i > 0 ? <Divisor /> : null}
              {turno === san.mi_turno ? (
                <Fila
                  titulo={`Tú (turno ${turno})`}
                  subtitulo={
                    pago
                      ? `Pagaste el ${fechaLarga(pago.pagado_en)}`
                      : 'Tu cuota se paga desde tu cuenta.'
                  }
                  fin={
                    pago ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Insignia etiqueta="Pagaste" tono="exito" />
                        <Boton
                          etiqueta="Anular"
                          variante="fantasma"
                          cargando={enCurso === turno}
                          alPresionar={() => void anularMia()}
                        />
                      </View>
                    ) : (
                      <Boton etiqueta="Pagar" alPresionar={alPagarMia} />
                    )
                  }
                />
              ) : (
                <FilaInterruptor
                  titulo={`${nombre(turno)}${nombre(turno).startsWith('Turno') ? '' : ` (turno ${turno})`}`}
                  subtitulo={
                    pago
                      ? `Pagó el ${fechaLarga(pago.pagado_en)}`
                      : enCurso === turno
                        ? 'Guardando'
                        : 'Sin pagar'
                  }
                  valor={!!pago}
                  deshabilitado={enCurso !== null}
                  alCambiar={(x) => void cambiar(turno, x)}
                />
              )}
            </View>
          );
        })}
      </Seccion>
      <Texto rol="nota" tono="tenue">
        No mueve tu dinero.
      </Texto>
    </Hoja>
  );
}
