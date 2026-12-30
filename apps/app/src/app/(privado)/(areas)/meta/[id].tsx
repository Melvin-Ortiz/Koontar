// Detalle de una meta: progreso, aportes, apartar o retirar dinero, mover entre metas,
// editar y archivar (con Deshacer).
import {
  aMensaje,
  comparar,
  esCero,
  estadoMeta,
  fechas,
  leerEntrada,
  negar,
  proporcion,
  restar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { descartarPendiente, mandar, siEspera } from '@/lib/cola';
import { useAccion, useCuentas, useMetas } from '@/lib/datos';
import { releerTodo } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { rpc, supabase } from '@/lib/supabase';
import type { Meta } from '@/lib/tipos';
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
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
  Etiqueta,
  Acciones,
  Reparto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { Ilustracion } from '@/ui/ilustraciones';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { useMeta, type Aporte } from '@/features/plan/datos';
import { aporteMensual, ESTADO_META, fechaLimite, validarMeta } from '@/features/plan/logica';
import { fechaLarga, iconoCuenta, SelectorIcono } from '@/features/plan/ui';
import { AlcanceMeta } from '@/features/ruta/AlcanceMeta';

type FilaMeta = Omit<Meta, 'apartado'>;

export default function DetalleMeta() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { completa, hoy, moneda } = useEspacio();
  const q = useMeta(id);
  const cuentas = useCuentas(true);
  const [hoja, setHoja] = useState<null | 'apartar' | 'retirar' | 'mover' | 'editar'>(null);
  const [todos, setTodos] = useState(false);

  const archivar = useAccion(async (x: { archivada: boolean }) => {
    const { error } = await supabase
      .from('metas')
      .update({ archivada_en: x.archivada ? new Date().toISOString() : null })
      .eq('id', id);
    if (error) throw error;
  });

  const cambiarFecha = useAccion(async (fecha: string | null) => {
    const { error } = await supabase.from('metas').update({ fecha_objetivo: fecha }).eq('id', id);
    if (error) throw error;
  });

  if (q.isPending) {
    return (
      <Pantalla>
        <Cabecera titulo="Meta" volver />
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={240} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla>
        <Cabecera titulo="Meta" volver />
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }
  const { meta, apartado, aportes } = q.data;
  if (!meta) {
    return (
      <Pantalla>
        <Cabecera titulo="Meta" volver />
        <EstadoVacio
          icono="target"
          titulo="Esta meta ya no existe"
          texto="Puede que la hayan borrado desde otro dispositivo."
          accion={{ etiqueta: 'Ir a Plan', alPresionar: () => router.replace('/plan') }}
        />
      </Pantalla>
    );
  }

  const archivada = !!meta.archivada_en;
  const e = estadoMeta({
    objetivo: meta.objetivo,
    apartado,
    creada: meta.creado_en.slice(0, 10),
    fechaObjetivo: meta.fecha_objetivo,
    hoy,
  });
  const info = ESTADO_META[e.estado];
  const p = proporcion(apartado, meta.objetivo);
  const cuenta = cuentas.data?.find((c) => c.id === meta.cuenta_id);
  const visibles = todos || completa ? aportes : aportes.slice(0, 5);

  async function cambiarArchivo(archivada: boolean) {
    try {
      await archivar.mutateAsync({ archivada });
      hapticos.exito();
      if (archivada) {
        emergente(
          esCero(apartado)
            ? `Meta "${meta!.nombre}" archivada`
            : `Meta archivada. Lo apartado vuelve a contar como disponible.`,
          {
            deshacer: async () => {
              try {
                const { error } = await supabase
                  .from('metas')
                  .update({ archivada_en: null })
                  .eq('id', id);
                if (error) throw error;
                releerTodo();
              } catch (err) {
                emergente(aMensaje(err), { error: true });
              }
            },
          },
        );
        if (router.canGoBack()) router.back();
        else router.replace('/plan');
      } else {
        emergente('Meta restaurada');
      }
    } catch (err) {
      emergente(aMensaje(err), { error: true });
    }
  }

  async function moverFecha(fecha: string) {
    const antes = meta!.fecha_objetivo;
    try {
      await cambiarFecha.mutateAsync(fecha);
      hapticos.exito();
      emergente(`Nueva fecha: ${fechas.nombreMes(fecha)}`, {
        deshacer: async () => {
          try {
            await cambiarFecha.mutateAsync(antes);
          } catch (err) {
            emergente(aMensaje(err), { error: true });
          }
        },
      });
    } catch (err) {
      emergente(aMensaje(err), { error: true });
    }
  }

  const heroe = (
    <Tarjeta>
      <View style={{ gap: t.esp.md }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
            flexWrap: 'wrap',
          }}
        >
          <Texto rol="etiqueta" tono="suave">
            Llevas apartado
          </Texto>
          <Insignia etiqueta={info.texto} tono={info.tono} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <Monto valor={apartado} moneda={moneda} rol="cifraHeroe" decimales={false} />
          <Texto rol="cuerpo" tono="suave">
            de {textoMonto(meta.objetivo, moneda, { decimales: false })}
          </Texto>
        </View>
        <Barra
          valor={p}
          tono={e.estado === 'en_riesgo' ? 'aviso' : 'entrada'}
          alto={12}
          motiva
          etiqueta={`Progreso: ${Math.round(p * 100)} %`}
        />
        <Reparto>
          <Kpi
            etiqueta="Te falta"
            valor={<Monto valor={e.falta} moneda={moneda} decimales={false} />}
            nota={`${Math.round(p * 100)} % logrado`}
          />
          {e.aportePorPeriodo ? (
            <Kpi
              etiqueta="Aparta cada mes"
              valor={<Monto valor={e.aportePorPeriodo} moneda={moneda} decimales={false} />}
              nota={
                e.periodos
                  ? `Durante ${e.periodos} ${e.periodos === 1 ? 'mes' : 'meses'}`
                  : undefined
              }
            />
          ) : null}
        </Reparto>
        {e.estado === 'en_riesgo' ? (
          <Texto rol="etiqueta" tono="aviso">
            Aparta un poco más o mueve la fecha.
          </Texto>
        ) : e.estado === 'completada' ? (
          <View style={{ alignItems: 'center', gap: t.esp.sm }}>
            <Ilustracion nombre="meta-lograda" tamano={200} />
            <Texto rol="etiqueta" tono="exito" alinear="center">
              Lograste esta meta.
            </Texto>
          </View>
        ) : null}
        {!archivada ? (
          <Acciones
            enTarjeta
            opciones={[
              {
                etiqueta: 'Apartar',
                icono: 'plus',
                alPresionar: () => setHoja('apartar'),
              },
              !esCero(apartado) && {
                etiqueta: 'Retirar',
                icono: 'arrow-up',
                alPresionar: () => setHoja('retirar'),
              },
              !esCero(apartado) && {
                etiqueta: 'Mover',
                icono: 'transfer',
                alPresionar: () => setHoja('mover'),
              },
            ]}
          />
        ) : null}
      </View>
    </Tarjeta>
  );

  const detalles = (
    <Seccion titulo="Detalles">
      <Fila
        icono="calendar"
        titulo="Fecha límite"
        subtitulo={meta.fecha_objetivo ? `${fechaLarga(meta.fecha_objetivo)}` : 'Sin fecha límite'}
      />
      <Divisor sangria={70} />
      <Fila
        icono={cuenta ? iconoCuenta(cuenta) : 'wallet'}
        titulo="Dónde se guarda"
        subtitulo={cuenta ? cuenta.nombre : 'En tus cuentas, reservado'}
        alPresionar={cuenta ? () => router.push(`/cuenta/${cuenta.id}`) : undefined}
      />
      {completa ? (
        <>
          <Divisor sangria={70} />
          <Fila icono="clock" titulo="Creada" subtitulo={fechaLarga(meta.creado_en.slice(0, 10))} />
        </>
      ) : null}
    </Seccion>
  );

  const alcanza =
    !archivada && e.aportePorPeriodo ? (
      <AlcanceMeta
        meta={meta.id}
        aporte={e.aportePorPeriodo}
        falta={e.falta}
        alCambiarFecha={(f) => void moverFecha(f)}
      />
    ) : null;

  const historial =
    aportes.length === 0 ? (
      <Seccion titulo="Aportes" sinCaja>
        <Tarjeta>
          <EstadoVacio
            compacto
            icono="piggy-bank"
            titulo="Aún no has apartado nada"

            accion={
              !archivada
                ? {
                    etiqueta: 'Apartar dinero',
                    icono: 'plus-circle',
                    alPresionar: () => setHoja('apartar'),
                  }
                : undefined
            }
          />
        </Tarjeta>
      </Seccion>
    ) : (
      <Seccion
        titulo="Aportes"
        pie={
          !completa && !todos && aportes.length > 5
            ? undefined
            : `${aportes.length} ${aportes.length === 1 ? 'movimiento' : 'movimientos'}`
        }
      >
        {visibles.map((a, i) => (
          <View key={a.id}>
            {i > 0 ? <Divisor sangria={70} /> : null}
            <FilaAporte a={a} moneda={moneda} hoy={hoy} />
          </View>
        ))}
        {!completa && !todos && aportes.length > 5 ? (
          <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: t.esp.sm }}>
            <Enlace
              etiqueta={`Ver los ${aportes.length} aportes`}
              alPresionar={() => setTodos(true)}
            />
          </View>
        ) : null}
      </Seccion>
    );

  return (
    <Pantalla alRefrescar={() => void q.refetch()} refrescando={q.isRefetching}>
      <Cabecera
        titulo={meta.nombre}
        volver
        acciones={
          archivada ? undefined : (
            <>
              <BotonIcono
                icono="pencil"
                etiqueta="Editar meta"
                alPresionar={() => setHoja('editar')}
              />
              <BotonIcono
                icono="archive"
                etiqueta="Archivar meta"
                alPresionar={() => void cambiarArchivo(true)}
              />
            </>
          )
        }
      />
      {archivada ? (
        <Aviso
          tono="aviso"
          titulo="Esta meta está archivada"
          accion={{ etiqueta: 'Restaurar la meta', alPresionar: () => void cambiarArchivo(false) }}
        >
          Lo apartado cuenta como disponible.
        </Aviso>
      ) : null}
      {v.doble ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 3, gap: t.esp.xl, minWidth: 0 }}>
            {heroe}
            {alcanza}
            {historial}
          </View>
          <View style={{ flex: 2, gap: t.esp.xl, minWidth: 280 }}>{detalles}</View>
        </View>
      ) : (
        <>
          {heroe}
          {alcanza}
          {detalles}
          {historial}
        </>
      )}

      {hoja === 'apartar' || hoja === 'retirar' ? (
        <HojaMover
          meta={meta}
          apartado={apartado}
          modoInicial={hoja}
          alCerrar={() => setHoja(null)}
        />
      ) : null}
      {hoja === 'mover' ? (
        <HojaEntreMetas meta={meta} apartado={apartado} alCerrar={() => setHoja(null)} />
      ) : null}
      {hoja === 'editar' ? (
        <HojaEditar meta={meta} apartado={apartado} alCerrar={() => setHoja(null)} />
      ) : null}
    </Pantalla>
  );
}

function FilaAporte({ a, moneda, hoy }: { a: Aporte; moneda: string; hoy: string }) {
  const entra = comparar(a.monto, '0') > 0;
  return (
    <Fila
      icono={entra ? 'arrow-down' : 'arrow-up'}
      titulo={a.nota ?? (entra ? 'Apartaste' : 'Retiraste')}
      subtitulo={fechas.relativa(a.fecha, hoy)}
      valor={
        <Monto
          valor={entra ? a.monto : negar(a.monto)}
          moneda={moneda}
          tipo={entra ? 'entrada' : 'salida'}
        />
      }
      etiquetaAccesible={`${entra ? 'Apartaste' : 'Retiraste'} ${textoMonto(entra ? a.monto : negar(a.monto), moneda)}, ${fechas.relativa(a.fecha, hoy)}${a.nota ? `, ${a.nota}` : ''}`}
    />
  );
}

/** Apartar (monto positivo) o retirar (negativo) con mover_meta. */
function HojaMover({
  meta,
  apartado,
  modoInicial,
  alCerrar,
}: {
  meta: FilaMeta;
  apartado: string;
  modoInicial: 'apartar' | 'retirar';
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const [modo, setModo] = useState(modoInicial);
  const [monto, setMonto] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const solicitud = useRef(nuevaSolicitud());
  const mover = useAccion((x: { monto: string; solicitud: string; nota: string | null }) =>
    mandar({
      solicitud_id: x.solicitud,
      espacio_id: meta.espacio_id,
      fn: 'mover_meta',
      args: {
        p_meta: meta.id,
        p_monto: x.monto,
        p_solicitud: x.solicitud,
        p_fecha: hoy,
        p_nota: x.nota,
      },
      cuerpo: { tipo: 'transferencia', descripcion: meta.nombre, monto: x.monto, fecha: hoy },
    }),
  );

  const m = leerEntrada(monto);
  const falta = restar(meta.objetivo, apartado);
  const errMonto =
    !m || comparar(m, '0') <= 0
      ? 'Escribe un monto.'
      : modo === 'retirar' && comparar(m, apartado) > 0
        ? `Solo tienes ${textoMonto(apartado, moneda)} apartados.`
        : undefined;

  async function enviar() {
    setIntento(true);
    if (errMonto || !m) return;
    setError(null);
    const valor = modo === 'retirar' ? negar(m) : m;
    try {
      const r = await mover.mutateAsync({
        monto: valor,
        solicitud: solicitud.current,
        nota: nota.trim() || null,
      });
      hapticos.exito();
      alCerrar();
      emergente(
        modo === 'apartar'
          ? `Apartaste ${textoMonto(m, moneda)} para ${meta.nombre}${siEspera(r)}`
          : `Retiraste ${textoMonto(m, moneda)} de ${meta.nombre}${siEspera(r)}`,
        {
          deshacer: async () => {
            if (r.estado === 'en_cola') return descartarPendiente(solicitud.current);
            try {
              await rpc('mover_meta', {
                p_meta: meta.id,
                p_monto: negar(valor),
                p_solicitud: nuevaSolicitud(),
                p_nota: 'Deshecho',
              });
              releerTodo();
            } catch (err) {
              emergente(aMensaje(err), { error: true });
            }
          },
        },
      );
    } catch (err) {
      setError(aMensaje(err));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={meta.nombre}
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={modo === 'apartar' ? 'Apartar' : 'Retirar'}
            ancho
            tamano="lg"
            cargando={mover.isPending}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      <Segmentado
        etiqueta="Qué quieres hacer"
        ancho
        valor={modo}
        alCambiar={(x) => {
          setModo(x);
          solicitud.current = nuevaSolicitud();
        }}
        opciones={[
          { valor: 'apartar', etiqueta: 'Apartar', icono: 'arrow-down' },
          { valor: 'retirar', etiqueta: 'Retirar', icono: 'arrow-up' },
        ]}
      />
      <Campo
        etiqueta="Monto"
        moneda={moneda}
        obligatorio
        value={monto}
        onChangeText={(x) => {
          setMonto(x);
          solicitud.current = nuevaSolicitud();
        }}
        placeholder="0.00"
        autoFocus
        error={intento ? errMonto : undefined}
        ayuda={
          modo === 'apartar'
            ? comparar(falta, '0') > 0
              ? `Te faltan ${textoMonto(falta, moneda)} para la meta.`
              : 'Ya llegaste a la meta; lo que apartes queda de más.'
            : `Tienes ${textoMonto(apartado, moneda)} apartados.`
        }
        onSubmitEditing={() => void enviar()}
      />
      <Campo
        etiqueta="Nota (opcional)"
        value={nota}
        onChangeText={setNota}
        maxLength={200}
        placeholder={modo === 'apartar' ? 'Parte de la quincena' : 'Para una emergencia'}
      />
      <Texto rol="nota" tono="tenue">
        Tu dinero sigue en tu cuenta, reservado para esto.
      </Texto>
    </Hoja>
  );
}

/** Mover lo apartado de esta meta a otra en una sola operación, sin duplicar si se reintenta. */
function HojaEntreMetas({
  meta,
  apartado,
  alCerrar,
}: {
  meta: FilaMeta;
  apartado: string;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const metas = useMetas();
  const [destino, setDestino] = useState<string | null>(null);
  const [monto, setMonto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const solicitud = useRef(nuevaSolicitud());
  const mover = useAccion((x: { hacia: string; monto: string }) =>
    mandar({
      solicitud_id: solicitud.current,
      espacio_id: meta.espacio_id,
      fn: 'mover_entre_metas',
      args: {
        p_desde: meta.id,
        p_hacia: x.hacia,
        p_monto: x.monto,
        p_solicitud: solicitud.current,
        p_fecha: hoy,
      },
      cuerpo: {
        tipo: 'transferencia',
        descripcion: `De ${meta.nombre} a otra meta`,
        monto: x.monto,
        fecha: hoy,
      },
    }),
  );
  const otras = (metas.data ?? []).filter((x) => x.id !== meta.id);
  const dest = otras.find((x) => x.id === destino);
  const m = leerEntrada(monto);
  const errMonto =
    !m || comparar(m, '0') <= 0
      ? 'Escribe un monto.'
      : comparar(m, apartado) > 0
        ? `Solo tienes ${textoMonto(apartado, moneda)} apartados.`
        : undefined;

  async function enviar() {
    setIntento(true);
    if (!dest) {
      setError('Elige a qué meta lo mueves.');
      return;
    }
    if (errMonto || !m) return;
    setError(null);
    try {
      // Una sola operación en el servidor: o se mueve todo o nada.
      const r = await mover.mutateAsync({ hacia: dest.id, monto: m });
      hapticos.exito();
      emergente(`Moviste ${textoMonto(m, moneda)} a ${dest.nombre}${siEspera(r)}`);
      alCerrar();
    } catch (err) {
      setError(aMensaje(err));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo="Mover a otra meta"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Mover"
            ancho
            tamano="lg"
            cargando={mover.isPending}
            deshabilitado={otras.length === 0}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      {metas.isPending ? (
        <Esqueleto alto={40} />
      ) : otras.length === 0 ? (
        <Aviso
          titulo="No tienes otra meta"
          accion={{
            etiqueta: 'Crear una meta',
            alPresionar: () => {
              alCerrar();
              router.push('/meta/nueva');
            },
          }}
        >
          Para mover dinero necesitas al menos otra meta activa.
        </Aviso>
      ) : (
        <View style={{ gap: 8 }}>
          <Etiqueta>¿A qué meta?</Etiqueta>
          <Chips
            etiqueta="Meta de destino"
            opciones={otras.map((x) => ({
              valor: x.id,
              etiqueta: x.nombre,
              icono: x.icono as NombreIcono,
            }))}
            activos={destino ? [destino] : []}
            alCambiar={(id) => {
              setDestino(id);
              solicitud.current = nuevaSolicitud();
            }}
          />
        </View>
      )}
      <Campo
        etiqueta="Monto"
        moneda={moneda}
        obligatorio
        value={monto}
        onChangeText={(x) => {
          setMonto(x);
          solicitud.current = nuevaSolicitud();
        }}
        placeholder="0.00"
        error={intento ? errMonto : undefined}
        ayuda={`Tienes ${textoMonto(apartado, moneda)} apartados en ${meta.nombre}.`}
      />
      <Enlace
        etiqueta="Mover todo lo apartado"
        alPresionar={() => {
          setMonto(apartado);
          solicitud.current = nuevaSolicitud();
        }}
      />
    </Hoja>
  );
}

type Atajo = 'ninguna' | 'otra';

function HojaEditar({
  meta,
  apartado,
  alCerrar,
}: {
  meta: FilaMeta;
  apartado: string;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const [nombre, setNombre] = useState(meta.nombre);
  const [objetivo, setObjetivo] = useState(meta.objetivo);
  const [atajo, setAtajo] = useState<Atajo>(meta.fecha_objetivo ? 'otra' : 'ninguna');
  const [fechaEscrita, setFechaEscrita] = useState(meta.fecha_objetivo ?? '');
  const [cuentaId, setCuentaId] = useState<string | null>(meta.cuenta_id);
  const [icono, setIcono] = useState(meta.icono);
  const [intento, setIntento] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fecha = fechaLimite(atajo, fechaEscrita, hoy);
  const errores = validarMeta({ nombre, objetivo, fecha, atajoFecha: atajo }, hoy);
  const err = intento ? errores : {};
  const aporte = aporteMensual(objetivo, apartado, fecha, meta.creado_en.slice(0, 10), hoy);
  const guardables = (cuentas.data ?? []).filter(
    (c) =>
      ['efectivo', 'banco', 'ahorro', 'certificado', 'inversion'].includes(c.tipo) &&
      c.moneda === moneda,
  );

  const guardar = useAccion(async () => {
    const o = leerEntrada(objetivo)!;
    const lograda = comparar(apartado, o) >= 0;
    const { error: e } = await supabase
      .from('metas')
      .update({
        nombre: nombre.trim(),
        objetivo: o,
        fecha_objetivo: fecha,
        cuenta_id: cuentaId,
        icono,
        completada_en: lograda ? (meta.completada_en ?? new Date().toISOString()) : null,
      })
      .eq('id', meta.id);
    if (e) throw e;
  });

  async function enviar() {
    setIntento(true);
    if (Object.keys(errores).length > 0) return;
    setError(null);
    try {
      await guardar.mutateAsync(undefined);
      hapticos.exito();
      emergente('Meta actualizada');
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo="Editar meta"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar cambios"
            ancho
            tamano="lg"
            cargando={guardar.isPending}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      <Campo
        etiqueta="Nombre"
        tipo="titulo"
        obligatorio
        value={nombre}
        onChangeText={setNombre}
        maxLength={40}
        error={err.nombre}
      />
      <Campo
        etiqueta="Cuánto quieres juntar"
        moneda={moneda}
        obligatorio
        guia={GUIAS.objetivo}
        value={objetivo}
        onChangeText={setObjetivo}
        error={err.objetivo}
      />
      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.paraCuando}>Fecha límite</Etiqueta>
        <Segmentado
          etiqueta="Fecha límite"
          valor={atajo}
          alCambiar={setAtajo}
          opciones={[
            { valor: 'ninguna', etiqueta: 'Sin fecha' },
            { valor: 'otra', etiqueta: 'Con fecha', icono: 'calendar' },
          ]}
        />
        {atajo === 'otra' ? (
          <CampoFecha
            etiqueta="Fecha"
            value={fechaEscrita}
            onChangeText={setFechaEscrita}
            placeholder={fechas.sumarMeses(hoy, 6)}
            error={err.fecha}
          />
        ) : null}
      </View>
      {aporte ? (
        <Aviso tono="exito" titulo="Aporte sugerido">
          Con estos datos, aparta unos {textoMonto(aporte, moneda, { decimales: false })} cada mes.
        </Aviso>
      ) : null}
      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.dondeGuardas}>Dónde se guarda</Etiqueta>
        <Chips
          etiqueta="Cuenta donde se guarda"
          opciones={[
            {
              valor: 'ninguna',
              etiqueta: 'Lo aparto de lo disponible',
              icono: 'wallet' as NombreIcono,
            },
            ...guardables.map((c) => ({ valor: c.id, etiqueta: c.nombre, icono: iconoCuenta(c) })),
          ]}
          activos={[cuentaId ?? 'ninguna']}
          alCambiar={(x) => setCuentaId(x === 'ninguna' ? null : x)}
        />
      </View>
      <SelectorIcono valor={icono} alCambiar={setIcono} />
    </Hoja>
  );
}
