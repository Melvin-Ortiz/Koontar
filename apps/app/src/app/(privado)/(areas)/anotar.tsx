// Anótalo por mí: el lugar único para meter dinero en Koontar sin llenar formularios. Se
// escribe, se dicta, se pega un aviso del banco o se elige la foto de una factura; la app
// entiende qué fue y la persona solo confirma.
//
// Parámetros: con=voz empieza a escuchar; con=foto abre la cámara; de=correo muestra los
// avisos del banco que llegaron; de=compartido recoge lo que llegó de otra app; texto trae algo ya escrito.
import { aMensaje, fechas } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import {
  aEnvio,
  deFactura,
  deLista,
  entrePersonas,
  falta,
  viajeDe,
  type Borrador,
  type ContextoAnotar,
} from '@/features/anotar/borrador';
import { entregar, recoger, recogerCompartido } from '@/features/anotar/compartido';
import { Compositor } from '@/features/anotar/Compositor';
import {
  descartarCorreos,
  guardarBorrador,
  useContextoAnotar,
  useCorreos,
} from '@/features/anotar/datos';
import { borradoresDeAvisos, entender, type LecturaFoto } from '@/features/anotar/entender';
import { leerFoto } from '@/features/anotar/foto';
import { sumarFrase } from '@/features/anotar/frecuentes';
import { GuiaAnotar } from '@/features/anotar/Guia';
import {
  LoQueMasAnotas,
  NotaPrivacidad,
  ParaEmpezar,
  useFrecuentes,
} from '@/features/anotar/Inicio';
import { ListaBorradores, type EnLista } from '@/features/anotar/ListaBorradores';
import { recordarUso } from '@/features/anotar/voz';
import { elegirArchivos, useSoltar, type ArchivoElegido } from '@/features/importar/archivos';
import type { Avance } from '@/features/importar/lectura/leer';
import { FalloLectura, type MotivoFallo } from '@/features/importar/lectura/tipos';
import { solicitudDe } from '@/features/importar/preparar';
import { FALLOS } from '@/features/importar/textos';
import { releerTodo } from '@/lib/consultas';
import { useEspacio } from '@/lib/espacio';
import { equipo } from '@/lib/equipo';
import { nuevaSolicitud } from '@/lib/ids';
import { rpc } from '@/lib/supabase';
import { Aviso, Barra, Boton, Esqueleto, Tarjeta, Texto } from '@/ui/componentes';
import { Cabecera, EstadoVacio, Pantalla, useEmergente } from '@/ui/estructura';
import { Apartado, Apartados, DosColumnas, PieFormulario } from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Foto = {
  id: number;
  nombre: string;
  situacion:
    | { tipo: 'leyendo'; avance: Avance }
    | { tipo: 'lista'; leida: Exclude<LecturaFoto, { tipo: 'otro' }> }
    | { tipo: 'otro'; archivo: ArchivoElegido }
    | { tipo: 'fallo'; motivo: MotivoFallo };
};

const IGNORADO = {
  codigo: ['Eso es un código de seguridad', 'No se lo des a nadie. No lo guardamos.'],
  en_proceso: [
    'Esa transacción todavía está en proceso',
    'Pega el aviso que llegue al completarse.',
  ],
  no_paso: ['Eso no pasó, así que no lo anotamos', 'Escribe lo que sí gastaste o recibiste.'],
  rechazada: ['Esa transacción no pasó', 'Tu banco la rechazó.'],
} as const;

function deFoto(
  leida: Exclude<LecturaFoto, { tipo: 'otro' }>,
  ctx: ContextoAnotar,
  clave: string,
): Borrador[] {
  if (leida.tipo === 'factura') return [deFactura(leida.factura, ctx, () => solicitudDe(clave))];
  if (leida.tipo === 'avisos') return borradoresDeAvisos(leida.avisos, ctx);
  return deLista(leida.lista, ctx, (n, monto) => solicitudDe(`${clave}|${n}|${monto}`));
}

const volver = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Anotar() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, hoy } = useEspacio();
  const params = useLocalSearchParams<{ con?: string; de?: string; texto?: string }>();
  const ctx = useContextoAnotar();
  const { tasaDe } = useCambio();
  const correos = useCorreos();

  const [llegado] = useState(() => recoger('anotar'));
  const [texto, setTexto] = useState(llegado?.texto || (params.texto ?? ''));
  const [sesion, setSesion] = useState(nuevaSolicitud);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [cambios, setCambios] = useState<Record<string, Partial<Borrador>>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [repetir, setRepetir] = useState<ReadonlySet<string>>(new Set());
  const [hechos, setHechos] = useState<ReadonlySet<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const verCorreos = params.de === 'correo';

  // ---------------------------------------------------------------- fotos y archivos

  const siguiente = useRef(1);
  // Una a la vez: reconocer una foto ocupa mucha memoria en un teléfono.
  const turno = useRef<Promise<void>>(Promise.resolve());
  const poner = (id: number, situacion: Foto['situacion']) =>
    setFotos((x) => x.map((f) => (f.id === id ? { ...f, situacion } : f)));

  function agregarFotos(archivos: ArchivoElegido[]) {
    const nuevas = archivos.map((archivo) => ({ id: siguiente.current++, archivo }));
    setFotos((x) => [
      ...x,
      ...nuevas.map(({ id, archivo }) => ({
        id,
        nombre: archivo.nombre,
        situacion: {
          tipo: 'leyendo' as const,
          avance: { paso: 'abriendo' as const, hecho: 0, total: 1 },
        },
      })),
    ]);
    for (const { id, archivo } of nuevas) {
      turno.current = turno.current.then(async () => {
        try {
          const r = await leerFoto(archivo.bytes, hoy, (avance) =>
            poner(id, { tipo: 'leyendo', avance }),
          );
          poner(id, r.tipo === 'otro' ? { tipo: 'otro', archivo } : { tipo: 'lista', leida: r });
        } catch (e) {
          const motivo = e instanceof FalloLectura ? e.motivo : 'danado';
          // Un PDF con clave casi siempre es un estado de cuenta: ahí se le pide.
          poner(
            id,
            motivo === 'pide_clave' ? { tipo: 'otro', archivo } : { tipo: 'fallo', motivo },
          );
        }
      });
    }
  }
  const elegirFoto = () =>
    void elegirArchivos('image/*,application/pdf').then((a) => a.length > 0 && agregarFotos(a));
  const encima = useSoltar(agregarFotos);

  const entrada = useRef(false);
  useEffect(() => {
    if (entrada.current) return;
    entrada.current = true;
    if (llegado?.archivos.length) agregarFotos(llegado.archivos);
    else if (params.con === 'foto') elegirFoto();
    else if (params.de === 'compartido') {
      void recogerCompartido().then((e) => {
        if (e?.texto) setTexto(e.texto);
        if (e?.archivos.length) agregarFotos(e.archivos);
      });
    }
    // Solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importar = (f: Foto) => {
    if (f.situacion.tipo !== 'otro') return;
    entregar('importar', { archivos: [f.situacion.archivo] });
    setFotos((x) => x.filter((y) => y.id !== f.id));
    router.push('/importar');
  };

  async function pegar() {
    try {
      const copiado = (await navigator.clipboard.readText()).trim();
      if (!copiado) emergente('No hay ningún texto copiado');
      else setTexto(copiado);
    } catch {
      const e = equipo();
      emergente(
        e?.sistema === 'mac' || e?.sistema === 'otro'
          ? `Haz clic en el cuadro y presiona ${e.sistema === 'mac' ? '⌘' : 'Ctrl'} + V`
          : 'Mantén presionado el cuadro y elige Pegar',
      );
    }
  }

  // ---------------------------------------------------------------- lo que se entendió

  const textoLento = useDeferredValue(texto);
  const leido = useMemo(
    () =>
      ctx
        ? entender(textoLento, ctx, (n, monto) => solicitudDe(`${sesion}|${n}|${monto}`))
        : { tipo: 'nada' as const },
    [ctx, textoLento, sesion],
  );
  const deFotos = useMemo(
    () =>
      ctx
        ? fotos.flatMap((f) =>
            f.situacion.tipo === 'lista'
              ? deFoto(f.situacion.leida, ctx, `${sesion}|foto|${f.id}`)
              : [],
          )
        : [],
    [ctx, fotos, sesion],
  );
  const deCorreos = useMemo(() => {
    if (!ctx || !verCorreos) return [];
    return (correos.data ?? []).map((c) => {
      const dia = c.creado_en.slice(0, 10);
      const r = entender(
        c.texto,
        { ...ctx, hoy: dia < ctx.hoy ? dia : ctx.hoy },
        (n, m) => solicitudDe(`${c.id}|${n}|${m}`),
        c.asunto || 'Aviso',
      );
      return { correo: c, borradores: r.tipo === 'borradores' ? r.borradores : [] };
    });
  }, [ctx, correos.data, verCorreos]);

  const conCambios = (lista: Borrador[]): EnLista[] => {
    const vistos = new Set<string>();
    return lista.flatMap((b) => {
      // El mismo aviso pegado y por correo es uno solo.
      if (hechos.has(b.solicitud) || vistos.has(b.solicitud)) return [];
      vistos.add(b.solicitud);
      return [{ ...b, ...cambios[b.solicitud], error: errores[b.solicitud] ?? null }];
    });
  };
  const lista = conCambios([
    ...deFotos,
    ...(leido.tipo === 'borradores' ? leido.borradores : []),
    ...deCorreos.flatMap((x) => x.borradores),
  ]);
  const marcados = lista.filter((b) => b.incluido);
  const incompletos = marcados.filter((b) => falta(b, ctx?.cuentas ?? [], tasaDe)).length;
  const leyendo = fotos.some((f) => f.situacion.tipo === 'leyendo');
  const sinLeer = deCorreos.filter((x) => x.borradores.length === 0);

  const cambiar = (solicitud: string, c: Partial<Borrador>) =>
    setCambios((x) => {
      const y = { ...x[solicitud], ...c };
      const b = lista.find((z) => z.solicitud === solicitud);
      // Al corregir el día o el tipo, el viaje es el de esa fecha, si la persona no eligió otro.
      if (ctx && b && !('viajeId' in c) && ('fecha' in c || 'tipo' in c))
        y.viajeId = viajeDe(c.tipo ?? b.tipo, c.fecha ?? b.fecha, ctx);
      return { ...x, [solicitud]: y };
    });

  // ---------------------------------------------------------------- guardar

  async function guardar() {
    if (marcados.length === 0 || incompletos > 0) return;
    setGuardando(true);
    const ids: string[] = [];
    const fallos: Record<string, string> = {};
    const listos = new Set(hechos);
    const insistir = new Set(repetir);
    let enCola = 0;
    for (const b of marcados) {
      try {
        const r = await guardarBorrador(
          b,
          espacio.id,
          repetir.has(b.solicitud),
          ctx?.cuentas ?? [],
          tasaDe,
        );
        listos.add(b.solicitud);
        if ('id' in r) ids.push(r.id);
        else enCola++;
      } catch (e) {
        const m = String((e as Error).message ?? '');
        if (m.startsWith('factura_repetida')) {
          insistir.add(b.solicitud);
          fallos[b.solicitud] =
            'Esta factura ya está guardada. Si es otra compra, toca Guardar una vez más.';
        } else fallos[b.solicitud] = aMensaje(e);
      }
    }
    releerTodo();
    setGuardando(false);
    setErrores(fallos);
    setRepetir(insistir);
    setHechos(listos);

    // Los correos que quedaron resueltos ya no hacen falta.
    const resueltos = deCorreos.filter(
      (x) => x.borradores.length > 0 && x.borradores.every((b) => !fallos[b.solicitud]),
    );
    await descartarCorreos(
      resueltos.map((x) => x.correo.id),
      espacio.id,
    ).catch(() => {});

    const n = ids.length + enCola;
    if (n > 0 && marcados.some((b) => b.origen === 'frase')) recordarUso();
    if (Object.keys(fallos).length > 0) {
      hapticos.aviso();
      return;
    }
    hapticos.exito();
    emergente(
      `${n === 1 ? 'Guardamos 1 movimiento' : `Guardamos ${n} movimientos`}${enCola > 0 ? `. Se ${enCola === 1 ? 'envía' : 'envían'} al volver el internet.` : ''}`,
      ids.length > 0
        ? {
            deshacer: async () => {
              try {
                for (const id of ids) await rpc('borrar_movimiento', { p_id: id });
              } catch (e) {
                emergente(aMensaje(e), { error: true });
              }
              releerTodo();
            },
          }
        : undefined,
    );
    setTexto('');
    setFotos([]);
    setCambios({});
    setSesion(nuevaSolicitud());
    volver();
  }

  const irAImportar = () => {
    entregar('importar', { texto });
    router.push('/importar');
  };
  const verFormulario = () => {
    const b = lista[0];
    const e = b && !entrePersonas(b.tipo) ? aEnvio(b, espacio.id) : null;
    router.replace({
      pathname: '/registrar',
      params: e
        ? {
            tipo: e.tipo,
            ...('devolucion' in e ? { devolucion: '1' } : {}),
            monto: e.monto,
            descripcion: e.descripcion ?? '',
            ...(e.cuenta_id ? { cuenta: e.cuenta_id } : {}),
          }
        : {},
    } as never);
  };

  // ---------------------------------------------------------------- pantalla

  const avisos = (
    <>
      {encima ? (
        <Aviso tono="info" titulo="Suéltala aquí">
          La foto no se guarda.
        </Aviso>
      ) : null}
      {leido.tipo === 'ignorado' ? (
        <Aviso tono="aviso" titulo={IGNORADO[leido.motivo][0]}>
          {IGNORADO[leido.motivo][1]}
        </Aviso>
      ) : null}
      {leido.tipo === 'estado' ? (
        <Aviso
          tono="info"
          titulo="Parece un estado de cuenta"
          accion={{ etiqueta: 'Traerlo completo', alPresionar: irAImportar }}
        >
          Lo leemos completo.
        </Aviso>
      ) : null}
      {leido.tipo === 'nada' && textoLento.trim().length > 3 && ctx ? (
        <Texto rol="nota" tono="suave">
          {/\d/.test(textoLento)
            ? 'Sigue: di cuánto fue y en qué.'
            : 'Falta el monto. Por ejemplo: 350 de almuerzo.'}
        </Texto>
      ) : null}
      {fotos.map((f) =>
        f.situacion.tipo === 'leyendo' ? (
          <Tarjeta key={f.id} estilo={{ gap: t.esp.sm }}>
            <Texto rol="etiqueta" lineas={1}>
              {f.situacion.avance.paso === 'abriendo' ? 'Abriendo la foto' : 'Leyendo la foto'}
            </Texto>
            <Barra
              valor={Math.max(0.05, f.situacion.avance.hecho / f.situacion.avance.total)}
              etiqueta="Avance de la lectura"
            />
          </Tarjeta>
        ) : f.situacion.tipo === 'fallo' ? (
          <Aviso
            key={f.id}
            tono="aviso"
            titulo={
              FALLOS[f.situacion.motivo as keyof typeof FALLOS]?.[0] ?? 'No pudimos leer la foto'
            }
            accion={{
              etiqueta: 'Probar con otra',
              alPresionar: () => {
                setFotos((x) => x.filter((y) => y.id !== f.id));
                elegirFoto();
              },
            }}
          >
            {FALLOS[f.situacion.motivo as keyof typeof FALLOS]?.[1] ?? ''}
          </Aviso>
        ) : f.situacion.tipo === 'otro' ? (
          <Aviso
            key={f.id}
            tono="info"
            titulo="No vemos gastos ahí"
            accion={{ etiqueta: 'Leerlo como estado de cuenta', alPresionar: () => importar(f) }}
          >
            Prueba más cerca y con buena luz.
          </Aviso>
        ) : null,
      )}
    </>
  );

  const pendientes = correos.data?.length ?? 0;
  const banda =
    !verCorreos && pendientes > 0 ? (
      <Aviso
        tono="info"
        titulo={
          pendientes === 1
            ? 'Llegó 1 aviso de tu banco'
            : `Llegaron ${pendientes} avisos de tu banco`
        }
        accion={{
          etiqueta: 'Revisar',
          alPresionar: () => router.setParams({ de: 'correo' } as never),
        }}
      />
    ) : null;

  const resultado =
    lista.length > 0 ? (
      <View style={{ gap: t.esp.md }}>
        <View style={{ gap: 2 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {lista.length === 1 ? 'Esto entendimos' : `Entendimos ${lista.length} movimientos`}
          </Texto>
          <Texto rol="nota" tono="suave">
            Toca uno para corregirlo.
          </Texto>
        </View>
        <ListaBorradores
          borradores={lista}
          cuentas={ctx?.cuentas ?? []}
          categorias={ctx?.categorias ?? []}
          alCambiar={cambiar}
        />
      </View>
    ) : null;

  const correosSinLeer =
    sinLeer.length > 0 ? (
      <Aviso
        tono="info"
        titulo={
          sinLeer.length === 1
            ? '1 correo no trae un movimiento'
            : `${sinLeer.length} correos no traen un movimiento`
        }
        accion={{
          etiqueta: sinLeer.length === 1 ? 'Quitarlo' : 'Quitarlos',
          alPresionar: () =>
            void descartarCorreos(
              sinLeer.map((x) => x.correo.id),
              espacio.id,
            ).catch((e) => emergente(aMensaje(e), { error: true })),
        }}
      >
        {sinLeer
          .slice(0, 3)
          .map(
            (x) =>
              `${x.correo.asunto || 'Sin asunto'} (${fechas.corta(x.correo.creado_en.slice(0, 10), hoy)})`,
          )
          .join('. ')}
      </Aviso>
    ) : null;

  const vacio = lista.length === 0 && !leyendo && !texto && !verCorreos;
  const frecuentes = useFrecuentes(ctx).length > 0;
  const sumar = (frase: string) => setTexto((x) => sumarFrase(x, frase));
  const cuadro = (
    <Compositor
      texto={texto}
      alCambiar={setTexto}
      alFoto={elegirFoto}
      alPegar={() => void pegar()}
      grande={v.grande}
      dictar={params.con === 'voz'}
      cabeza={v.grande}
    />
  );
  // Lo que se repite sigue a mano mientras se escribe: se van sumando con un toque.
  const masAnotas =
    ctx && frecuentes && !verCorreos ? (
      <Apartado titulo="Lo que más anotas">
        <LoQueMasAnotas ctx={ctx} alSumar={sumar} />
      </Apartado>
    ) : ctx && v.grande && !verCorreos && !texto ? (
      <Apartado titulo="Para empezar">
        <ParaEmpezar alUsar={setTexto} />
      </Apartado>
    ) : null;
  const guia = ctx ? <GuiaAnotar ctx={ctx} alUsar={setTexto} /> : null;
  const sinAvisos = verCorreos && lista.length === 0 && sinLeer.length === 0 && !correos.isPending;

  const hayAvisos =
    encima ||
    leido.tipo === 'ignorado' ||
    leido.tipo === 'estado' ||
    (leido.tipo === 'nada' && textoLento.trim().length > 3) ||
    fotos.some((f) => f.situacion.tipo !== 'lista');

  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'lectura'}
      pie={
        lista.length > 0 ? (
          <PieFormulario
            titular={
              marcados.length === 0
                ? 'Marca lo que quieres guardar'
                : incompletos > 0
                  ? 'Falta poco para guardar'
                  : marcados.length === 1
                    ? '1 movimiento listo'
                    : `${marcados.length} movimientos listos`
            }
            detalle={
              incompletos > 0
                ? 'Completa lo que falta tocando cada uno'
                : 'Revísalos y guárdalos: suman a tus cuentas'
            }
            deshabilitado={marcados.length === 0 || incompletos > 0 || leyendo}
            cargando={guardando}
            boton={
              marcados.length === 0
                ? 'No hay nada marcado'
                : incompletos > 0
                  ? marcados.length === 1
                    ? 'Falta un dato'
                    : incompletos === 1
                      ? 'A 1 le falta un dato'
                      : `A ${incompletos} les falta un dato`
                  : marcados.length === 1
                    ? 'Guardar'
                    : `Guardar los ${marcados.length}`
            }
            alGuardar={() => void guardar()}
          />
        ) : undefined
      }
    >
      <Cabecera
        titulo={v.amplia ? 'Anótalo por mí' : 'Anótalo'}
        subtitulo={
          v.amplia ? 'Dilo, escríbelo, pégalo o toma una foto, y lo registramos' : undefined
        }
        volver={volver}
        acciones={
          <Boton
            variante="fantasma"
            tamano="sm"
            etiqueta={v.amplia ? 'Usar el formulario' : 'Formulario'}
            alPresionar={verFormulario}
          />
        }
      />
      {!ctx ? (
        <View style={{ gap: t.esp.md }}>
          <Esqueleto alto={160} radio={t.radio.xl} />
          <Esqueleto alto={72} />
        </View>
      ) : v.grande ? (
        <>
          {banda}
          <DosColumnas
            izquierda={
              <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
                {cuadro}
                <Apartados>
                  {hayAvisos ? <View style={{ gap: t.esp.md }}>{avisos}</View> : null}
                  {masAnotas}
                  <NotaPrivacidad />
                </Apartados>
              </Tarjeta>
            }
            derecha={
              resultado || correosSinLeer || sinAvisos ? (
                <View style={{ gap: t.esp.lg, flexGrow: 1 }}>
                  {resultado}
                  {correosSinLeer}
                  {sinAvisos ? (
                    <Tarjeta estilo={{ flexGrow: 1, justifyContent: 'center' }}>
                      <EstadoVacio
                        compacto
                        icono="check-circle"
                        titulo="No queda ningún aviso por revisar"
                      />
                    </Tarjeta>
                  ) : null}
                </View>
              ) : (
                <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
                  <Apartados>{guia}</Apartados>
                </Tarjeta>
              )
            }
          />
        </>
      ) : (
        <>
          {banda}
          {cuadro}
          {avisos}
          {resultado}
          {correosSinLeer}
          {vacio && masAnotas ? <Tarjeta>{masAnotas}</Tarjeta> : null}
          {vacio ? (
            <>
              <Tarjeta>{guia}</Tarjeta>
              <NotaPrivacidad />
            </>
          ) : null}
          {sinAvisos ? (
            <EstadoVacio compacto icono="check-circle" titulo="No queda ningún aviso por revisar" />
          ) : null}
        </>
      )}
    </Pantalla>
  );
}
