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
import { listaCuentas, listaCategorias } from '@/features/patrimonio/ElegirCuenta';
import { descartarPendiente, mandar, siEspera } from '@/lib/cola';
import { useAccion, useCuentas, useMetas } from '@/lib/datos';
import { releerTodo } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import { rpc, supabase } from '@/lib/supabase';
import type { Meta } from '@/lib/tipos';
import {
  Aviso,
  Barra,
  Boton,
  BotonIcono,
  Campo,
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
  Acciones,
  Reparto,
} from '@/ui/componentes';
import { Desplegable, DosCampos } from '@/ui/desplegable';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Ilustracion } from '@/ui/ilustraciones';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { useMeta, type Aporte } from '@/features/plan/datos';
import { ApartarSolo } from '@/features/plan/ApartarSolo';
import { hitosMeta, sugerencia } from '@/features/plan/camino';
import { Hitos } from '@/features/plan/Hitos';
import {
  aporteMensual,
  ESTADO_META,
  fechaLimite,
  TIPOS_META,
  validarMeta,
} from '@/features/plan/logica';
import { TuCamino } from '@/features/plan/TuCamino';
import { SelectorIcono } from '@/features/plan/ui';
import { AlcanceMeta } from '@/features/ruta/AlcanceMeta';

type DatosMeta = Omit<Meta, 'apartado'>;

export default function DetalleMeta() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { id = '', apartar } = useLocalSearchParams<{ id: string; apartar?: string }>();
  const { completa, hoy, moneda } = useEspacio();
  const q = useMeta(id);
  const cuentas = useCuentas(true);
  const todas = useMetas();
  /** Lo que se está probando en "Tu camino"; nada se guarda hasta que se elige la fecha. */
  const [elegido, setElegido] = useState<string | null>(null);
  const [hoja, setHoja] = useState<null | 'apartar' | 'retirar' | 'mover' | 'editar'>(null);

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

  async function cambiarArchivo(archivada: boolean) {
    try {
      await archivar.mutateAsync({ archivada });
      hapticos.exito();
      if (archivada) {
        emergente(
          esCero(apartado)
            ? `Meta "${corto(meta!.nombre)}" archivada`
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

  // Sin fecha no hay un monto que pedir: se parte de llegar en un año.
  const partida = e.aportePorPeriodo ?? sugerencia(e.falta);
  const alMes = elegido ?? partida;
  const falta = comparar(e.falta, '0') > 0;

  const heroe = (
    <Tarjeta>
      <View style={{ gap: t.esp.md, flexGrow: 1, justifyContent: 'space-between' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
            flexWrap: 'wrap',
          }}
        >
          <Texto rol="apoyo" tono="suave">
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
        {e.estado === 'completada' ? null : (
          <Hitos
            hitos={hitosMeta({ aportes, apartado, objetivo: meta.objetivo, alMes, hoy })}
            moneda={moneda}
            hoy={hoy}
          />
        )}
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
          <Kpi
            etiqueta="Fecha límite"
            valor={meta.fecha_objetivo ? fechas.corta(meta.fecha_objetivo, hoy) : 'Sin fecha'}
            nota={meta.fecha_objetivo ? undefined : 'Ponla en Tu camino'}
          />
          <Kpi
            etiqueta="Dónde se guarda"
            valor={cuenta ? corto(cuenta.nombre) : 'En tus cuentas'}
            nota={cuenta ? undefined : 'Reservado'}
          />
        </Reparto>
        {e.estado === 'en_riesgo' ? (
          <Texto rol="apoyo" tono="aviso">
            Aparta un poco más o mueve la fecha.
          </Texto>
        ) : e.estado === 'completada' ? (
          <View style={{ alignItems: 'center', gap: t.esp.sm }}>
            <Ilustracion nombre="meta-lograda" tamano={200} />
            <Texto rol="apoyo" tono="exito" alinear="center">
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

  const camino =
    falta && !archivada ? (
      <TuCamino
        aportes={aportes}
        apartado={apartado}
        objetivo={meta.objetivo}
        falta={e.falta}
        partida={partida}
        alMes={alMes}
        alMover={setElegido}
        fecha={meta.fecha_objetivo}
        alPonerFecha={(f) => {
          void moverFecha(f);
          setElegido(null);
        }}
      />
    ) : null;
  const solo =
    falta && !archivada ? (
      <ApartarSolo abre={apartar === '1'} meta={meta} apartado={apartado} sugerido={alMes} />
    ) : null;
  const otras = (todas.data ?? []).filter((x) => x.id !== meta.id);
  const otrasMetas = !v.doble ? null : otras.length > 0 ? (
    <Seccion
      titulo={otras.length === 1 ? 'Tu otra meta' : 'Tus otras metas'}
      accion={{ etiqueta: 'Nueva meta', alPresionar: () => router.push('/meta/nueva') }}
    >
      <ListaPaginas
        que="metas"
        items={otras}
        porPagina={4}
        pintar={(x, primero) => (
          <View key={x.id}>
            {primero ? null : <Divisor sangria={70} />}
            <FilaMeta meta={x} moneda={moneda} />
          </View>
        )}
      />
    </Seccion>
  ) : (
    <Seccion titulo="¿Qué más quieres lograr?">
      {TIPOS_META.filter((x) => x.valor !== 'otro' && x.db !== meta.tipo)
        .slice(0, 3)
        .map((x, k) => (
          <View key={x.valor}>
            {k ? <Divisor sangria={70} /> : null}
            <Fila
              icono={x.icono}
              titulo={x.etiqueta}
              alPresionar={() => router.push(`/meta/nueva?tipo=${x.valor}`)}
            />
          </View>
        ))}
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

  const quedaba = new Map<string, string>();
  aportes.reduce((va, a) => {
    quedaba.set(a.id, va);
    return restar(va, a.monto);
  }, apartado);

  const historial =
    aportes.length === 0 ? (
      <Seccion titulo="Lo que has apartado" sinCaja>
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
      <Seccion titulo="Lo que has apartado" pie={aportes.length === 1 ? '1 movimiento' : undefined}>
        <ListaPaginas
          que="veces"
          items={aportes}
          porPagina={completa ? 8 : 5}
          pintar={(a, primero) => (
            <View key={a.id}>
              {primero ? null : <Divisor sangria={70} />}
              <FilaAporte a={a} queda={quedaba.get(a.id)} moneda={moneda} hoy={hoy} />
            </View>
          )}
        />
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
        <Parejas
          partes={[7, 5]}
          minimoDerecha={280}
          izquierda={[heroe, alcanza, historial]}
          derecha={[camino, solo, otrasMetas]}
        />
      ) : (
        <>
          {heroe}
          {camino}
          {alcanza}
          {solo}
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

function FilaMeta({ meta, moneda }: { meta: Meta; moneda: string }) {
  const t = useTema();
  const pct = Math.round(proporcion(meta.apartado, meta.objetivo) * 100);
  return (
    <View>
      <Fila
        icono={meta.icono}
        titulo={meta.nombre}
        subtitulo={`${textoMonto(meta.apartado, moneda, { decimales: false })} de ${textoMonto(meta.objetivo, moneda, { decimales: false })}`}
        valor={`${pct} %`}
        alPresionar={() => router.push(`/meta/${meta.id}`)}
      />
      <View style={{ paddingLeft: 70, paddingRight: t.esp.lg, paddingBottom: t.esp.md }}>
        <Barra
          valor={proporcion(meta.apartado, meta.objetivo)}
          tono="entrada"
          etiqueta={`Progreso de ${meta.nombre}: ${pct} %`}
        />
      </View>
    </View>
  );
}

function FilaAporte({
  a,
  queda,
  moneda,
  hoy,
}: {
  a: Aporte;
  /** Lo apartado justo después. */
  queda?: string;
  moneda: string;
  hoy: string;
}) {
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
      valorSub={queda ? `Quedó en ${textoMonto(queda, moneda, { decimales: false })}` : undefined}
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
  meta: DatosMeta;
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
          ? `Apartaste ${textoMonto(m, moneda)} para ${corto(meta.nombre)}${siEspera(r)}`
          : `Retiraste ${textoMonto(m, moneda)} de ${corto(meta.nombre)}${siEspera(r)}`,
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
  meta: DatosMeta;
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
      emergente(`Moviste ${textoMonto(m, moneda)} a ${corto(dest.nombre)}${siEspera(r)}`);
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
        <Desplegable
          etiqueta="¿A qué meta?"
          vacio="Elige una meta"
          icono="target"
          opciones={listaCategorias(otras)}
          valor={destino || null}
          alElegir={(id) => {
            setDestino(id);
            solicitud.current = nuevaSolicitud();
          }}
        />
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
        ayuda={`Tienes ${textoMonto(apartado, moneda)} apartados en ${corto(meta.nombre)}.`}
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

function HojaEditar({
  meta,
  apartado,
  alCerrar,
}: {
  meta: DatosMeta;
  apartado: string;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const [nombre, setNombre] = useState(meta.nombre);
  const [objetivo, setObjetivo] = useState(meta.objetivo);
  const [fechaEscrita, setFechaEscrita] = useState(meta.fecha_objetivo ?? '');
  const atajo = fechaEscrita ? 'otra' : 'ninguna';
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
        maxLength={LARGO_NOMBRE}
        error={err.nombre}
      />
      <DosCampos>
        <Campo
          etiqueta="Cuánto quieres juntar"
          moneda={moneda}
          obligatorio
          guia={GUIAS.objetivo}
          value={objetivo}
          onChangeText={setObjetivo}
          error={err.objetivo}
        />
        <CampoFecha
          etiqueta="Fecha límite (opcional)"
          guia={GUIAS.paraCuando}
          value={fechaEscrita}
          onChangeText={setFechaEscrita}
          placeholder="Sin fecha"
          error={err.fecha}
        />
      </DosCampos>
      {aporte ? (
        <Aviso tono="exito" titulo="Cuánto apartar">
          Con estos datos, aparta unos {textoMonto(aporte, moneda, { decimales: false })} cada mes.
        </Aviso>
      ) : null}
      <Desplegable
        etiqueta="Dónde se guarda"
        guia={GUIAS.dondeGuardas}
        vacio="Se queda en mis cuentas"
        icono="wallet"
        opciones={listaCuentas(guardables)}
        valor={cuentaId}
        alElegir={setCuentaId}
        quitar={{ titulo: 'Se queda en mis cuentas', alQuitar: () => setCuentaId(null) }}
      />
      <SelectorIcono valor={icono} alCambiar={setIcono} />
    </Hoja>
  );
}
