// Importar estados de cuenta: elegir los archivos, ver qué dice cada estado y si cuadra con el
// banco, escoger la cuenta, revisar línea por línea y guardar. Nada se guarda hasta el final.
// La lectura del archivo vive en features/importar/lectura y corre en el equipo de la persona.
import { aMensaje, fechas, restar } from '@koontar/core';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { recoger } from '@/features/anotar/compartido';
import { marcarDuplicados } from '@/features/movimientos/csv';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { montoEnCuenta } from '@/features/movimientos/logica';
import { useCrearCuenta } from '@/features/patrimonio/datos';
import { useSoltar } from '@/features/importar/archivos';
import {
  useDeshacer,
  useHistorial,
  useImportaciones,
  guardarCorte,
  useImportar,
  useMovimientosDe,
  type Importacion,
  type Resultado,
} from '@/features/importar/datos';
import {
  Anteriores,
  BancosQueLee,
  ListaArchivos,
  PegarTexto,
  ZonaArchivos,
} from '@/features/importar/Entrada';
import { bancoPorId } from '@/features/importar/lectura/bancos';
import type { Estado } from '@/features/importar/lectura/tipos';
import { ListaLineas, type FilaRevision } from '@/features/importar/ListaLineas';
import {
  abs,
  buscarPases,
  cuentasPosibles,
  esDeuda,
  filaParaEnviar,
  invertir,
  solicitudes,
  sugerir,
  vieneAlReves,
  type Contexto,
} from '@/features/importar/preparar';
import {
  ElegirCuenta,
  nombreCorto,
  ResumenEstado,
  type CuentaNueva,
} from '@/features/importar/ResumenEstado';
import { useImportador, type Pieza } from '@/features/importar/usarImportador';
import { registrar } from '@/lib/cola';
import { useInstituciones } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Aviso, Boton, Chips, Esqueleto, Tarjeta, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const SIN_IMPORTACIONES: Importacion[] = [];

const volver = () => (router.canGoBack() ? router.back() : router.replace('/movimientos' as never));

export default function Importar() {
  const t = useTema();
  const v = useVentana();
  const cat = useCatalogos();
  const imp = useImportador();
  const anteriores = useImportaciones();
  const encima = useSoltar(imp.agregar);
  const [llegado] = useState(() => recoger('importar'));
  const [pegando, setPegando] = useState<{ inicial: string | null } | null>(null);
  const { agregar, pegar: pegarTexto } = imp;
  const entrada = useRef(false);
  useEffect(() => {
    // Lo que se eligió en "Anótalo por mí" o se compartió desde otra app.
    if (entrada.current || !llegado) return;
    entrada.current = true;
    const { texto, archivos } = llegado;
    void Promise.resolve().then(() => {
      if (archivos.length > 0) agregar(archivos);
      if (texto && pegarTexto(texto) !== null) setPegando({ inicial: texto });
    });
  }, [llegado, agregar, pegarTexto]);

  const vacio = imp.archivos.length === 0;
  const { hoy } = useEspacio();

  const pegar = pegando ? (
    <PegarTexto
      visible
      inicial={pegando.inicial}
      alCerrar={() => setPegando(null)}
      alLeer={imp.pegar}
      alLeido={(e: Estado) => imp.agregarEstados('Texto pegado', [e])}
    />
  ) : null;

  const cabecera = (
    <Cabecera
      titulo="Importar del banco"
      subtitulo="Lee tu estado de cuenta o de tarjeta"
      volver={volver}
    />
  );

  if (vacio) {
    const lado = (
      <View style={{ gap: t.esp.xl }}>
        <BancosQueLee />
        <Anteriores importaciones={anteriores.data ?? []} cuentas={cat.cuentas} />
      </View>
    );
    const zona = (
      <ZonaArchivos
        encima={encima}
        alElegir={imp.agregar}
        alPegar={() => setPegando({ inicial: null })}
      />
    );
    return (
      <Pantalla>
        {cabecera}
        {v.grande ? (
          <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
            <View style={{ flex: 3, minWidth: 0 }}>{zona}</View>
            <View style={{ flex: 2, minWidth: 0 }}>{lado}</View>
          </View>
        ) : (
          <>
            {zona}
            {lado}
          </>
        )}
        {pegar}
      </Pantalla>
    );
  }

  const antes = (
    <View style={{ gap: t.esp.xl }}>
      {encima ? (
        <Aviso tono="info" titulo="Suéltalos aquí">
          Se agregan a los que ya tienes.
        </Aviso>
      ) : null}
      <ListaArchivos
        archivos={imp.archivos}
        alAgregar={imp.agregar}
        alQuitar={imp.quitar}
        alAbrir={imp.abrirConClave}
        alElegirColumnas={(id) => {
          const texto = imp.textoDe(id);
          if (texto !== null) setPegando({ inicial: texto });
        }}
      />
      {imp.piezas.length > 1 ? (
        <Chips
          etiqueta="Estado que estás revisando"
          opciones={imp.piezas.map((p) => ({
            valor: p.id,
            etiqueta: nombreCorto(p.estado, hoy),
            icono: p.resultado ? ('check-circle' as const) : undefined,
          }))}
          activos={imp.activa ? [imp.activa.id] : []}
          alCambiar={imp.activar}
        />
      ) : null}
    </View>
  );

  if (!imp.activa) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        {antes}
        {pegar}
      </Pantalla>
    );
  }
  return (
    <Revision
      key={imp.activa.id}
      cabecera={cabecera}
      antes={antes}
      despues={pegar}
      pieza={imp.activa}
      piezas={imp.piezas}
      cambiar={(c) => imp.cambiar(imp.activa!.id, c)}
      activar={imp.activar}
      reiniciar={imp.reiniciar}
      conocidas={anteriores.data ?? SIN_IMPORTACIONES}
      sinLote={anteriores.data === null}
    />
  );
}

// ------------------------------------------------------------------ revisar un estado

function Revision({
  cabecera,
  antes,
  despues,
  pieza,
  piezas,
  cambiar,
  activar,
  reiniciar,
  conocidas,
  sinLote,
}: {
  cabecera: ReactNode;
  antes: ReactNode;
  despues: ReactNode;
  pieza: Pieza;
  piezas: Pieza[];
  cambiar: (c: (p: Pieza) => Partial<Pieza>) => void;
  activar: (id: string) => void;
  reiniciar: () => void;
  /** Lo ya importado, para reconocer la cuenta por sus últimos cuatro. */
  conocidas: Importacion[];
  /** El servidor todavía no importa en lote: se registra uno por uno. */
  sinLote: boolean;
}) {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, moneda: monedaBase } = useEspacio();
  const cat = useCatalogos();
  const instituciones = useInstituciones(espacio.pais);
  const crearCuenta = useCrearCuenta();
  const importar = useImportar();
  const [guardando, setGuardando] = useState(false);

  const original = pieza.estado;
  const banco = bancoPorId(original.banco);
  const cuentas = useMemo(() => [...cat.cuentas.values()], [cat.cuentas]);
  const posibles = useMemo(
    () => cuentasPosibles(original, cuentas, conocidas),
    [original, cuentas, conocidas],
  );
  const elegida = pieza.cuenta ?? posibles.sugerida?.id ?? (posibles.esNueva ? 'nueva' : null);
  const cuenta = elegida && elegida !== 'nueva' ? cat.cuentas.get(elegida) : undefined;

  const [nueva, setNueva] = useState<CuentaNueva>(() => ({
    nombre:
      `${original.producto === 'tarjeta' ? 'Tarjeta ' : ''}${banco?.nombre.replace(/^Banco /, '') ?? 'Mi cuenta'}${original.ultimos4 ? ` ${original.ultimos4}` : ''}${original.producto === 'tarjeta' && original.moneda === 'USD' ? ' US$' : ''}`.slice(
        0,
        40,
      ),
    tipo: original.producto === 'tarjeta' ? 'tarjeta' : 'ahorro',
  }));

  const tipo =
    cuenta?.tipo ??
    (elegida === 'nueva' ? nueva.tipo : original.producto === 'tarjeta' ? 'tarjeta' : 'banco');
  const alReves = pieza.alReves ?? vieneAlReves(original, tipo);
  const estado = useMemo(() => (alReves ? invertir(original) : original), [alReves, original]);
  const moneda = cuenta?.moneda ?? original.moneda ?? monedaBase;

  const sinCategoria = [...cat.categorias.values()].find((c) => c.sistema === 'sin_categoria')?.id;
  const historial = useHistorial(sinCategoria ?? null);

  const dias = estado.lineas.map((l) => l.fecha).sort();
  const cercanos = useMovimientosDe(
    dias[0] ? fechas.sumarDias(dias[0], -3) : null,
    dias.length ? fechas.sumarDias(dias.at(-1)!, 3) : null,
  );

  const otrasCuentas = useMemo(
    () => cuentas.filter((c) => c.id !== cuenta?.id && !c.archivada_en && c.moneda === moneda),
    [cuentas, cuenta?.id, moneda],
  );

  const filas = useMemo((): FilaRevision[] => {
    const ctx: Contexto = {
      cuenta: {
        id: cuenta?.id ?? 'nueva',
        tipo,
        moneda,
        institucion_id: cuenta?.institucion_id ?? original.banco,
      },
      cuentas,
      categorias: [...cat.categorias.values()],
      historial,
    };
    const movimientos = cercanos.data ?? [];
    const duplicadas = cuenta
      ? marcarDuplicados(
          estado.lineas,
          movimientos.flatMap((m) => {
            const monto = m.tipo === 'apertura' ? null : montoEnCuenta(m, cuenta.id);
            return monto ? [{ fecha: m.fecha, monto, descripcion: m.descripcion }] : [];
          }),
        )
      : new Set<number>();
    // Sin la importación en lote no se pueden unir: el pase se queda como lo diga su texto.
    const pases = sinLote
      ? null
      : buscarPases(estado.lineas, duplicadas, movimientos, ctx.cuenta, cat.cuentas);
    return estado.lineas.map((linea, i) => {
      const n = linea.numero;
      const duplicada = duplicadas.has(i);
      return {
        linea,
        eleccion: pieza.cambios[n] ?? pases?.get(n) ?? sugerir(linea, ctx),
        duplicada,
        marcada: pieza.marcas[n] ?? !duplicada,
        error: null,
      };
    });
  }, [
    estado,
    cuenta,
    tipo,
    moneda,
    cuentas,
    cat.categorias,
    cat.cuentas,
    sinLote,
    historial,
    cercanos.data,
    original.banco,
    pieza.cambios,
    pieza.marcas,
  ]);

  const marcadas = filas.filter((f) => f.marcada);
  const incompletas = marcadas.filter(
    (f) =>
      (f.eleccion.trato === 'transferencia' || f.eleccion.trato === 'pago_deuda') &&
      !f.eleccion.otraCuentaId,
  ).length;

  async function guardar() {
    if (!elegida || marcadas.length === 0) return;
    setGuardando(true);
    try {
      let id = cuenta?.id;
      if (!id) {
        const deuda = esDeuda(nueva.tipo);
        const dia = (f: string | null | undefined) => (f ? Number(f.slice(8, 10)) : null);
        id = await crearCuenta.mutateAsync({
          espacio_id: espacio.id,
          nombre: nueva.nombre.trim(),
          tipo: nueva.tipo,
          moneda,
          institucion_id: (instituciones.data ?? []).some((x) => x.id === original.banco)
            ? original.banco
            : null,
          ...(deuda
            ? {
                limite_credito: original.tarjeta?.limite ?? null,
                dia_corte: dia(original.hasta),
                dia_pago: dia(original.tarjeta?.fechaLimite),
              }
            : {}),
          // Con la importación en lote, el saldo inicial lo pone el servidor.
          ...(sinLote && estado.saldoInicial && dias[0]
            ? { saldo: estado.saldoInicial, fecha_saldo: fechas.sumarDias(dias[0], -1) }
            : {}),
        });
        const creada = id;
        cambiar(() => ({ cuenta: creada }));
      }
      const ids = solicitudes(id, estado.lineas);
      const posicion = new Map(estado.lineas.map((l, i) => [l.numero, i]));
      const cual = id;
      const resultado = await importar.mutateAsync({
        cuentaId: id,
        institucionId: original.banco,
        ultimos4: original.ultimos4,
        formato: pieza.formato,
        desde: estado.desde,
        hasta: estado.hasta,
        // El servidor lo usa solo si la cuenta está vacía.
        saldoInicial: estado.saldoInicial,
        saldoFinal: estado.saldoFinal,
        filas: marcadas.map((f) =>
          filaParaEnviar(f.linea, f.eleccion, cual, ids[posicion.get(f.linea.numero)!]!),
        ),
      });
      // El corte de una tarjeta: hasta cuándo pagar y cuánto, como lo dice el banco.
      if (tipo === 'tarjeta' && original.producto === 'tarjeta') {
        await guardarCorte(id, estado).catch(() => {});
      }
      cambiar(() => ({ resultado }));
      if (resultado.errores.length === 0) hapticos.exito();
      else hapticos.aviso();
    } catch (e) {
      hapticos.aviso();
      emergente(aMensaje(e), { error: true });
    } finally {
      setGuardando(false);
    }
  }

  const siguiente = piezas.find((p) => p.id !== pieza.id && !p.resultado);

  if (pieza.resultado) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        {antes}
        <Terminado
          r={pieza.resultado}
          estado={estado}
          cuenta={cuenta}
          filas={marcadas}
          siguiente={siguiente ? () => activar(siguiente.id) : undefined}
          alReintentar={() => cambiar(() => ({ resultado: null }))}
          alEmpezar={reiniciar}
        />
        {despues}
      </Pantalla>
    );
  }

  const cargando = cat.cargando || cercanos.isPending;
  const izquierda = (
    <View style={{ gap: t.esp.xl }}>
      {antes}
      <ResumenEstado estado={estado} moneda={moneda} />
      <ElegirCuenta
        estado={estado}
        cuentas={posibles.cuentas}
        elegida={elegida}
        nueva={nueva}
        alElegir={(cuentaElegida) => cambiar(() => ({ cuenta: cuentaElegida }))}
        alCambiarNueva={(c) => setNueva((x) => ({ ...x, ...c }))}
        alReves={alReves}
        alCambiarReves={(x) => cambiar(() => ({ alReves: x }))}
      />
    </View>
  );
  const duplicadas = filas.filter((f) => f.duplicada).length;
  const pases = filas.filter((f) => f.marcada && f.eleccion.unirA).length;
  const derecha = cargando ? (
    <View style={{ gap: t.esp.sm }}>
      <Esqueleto alto={32} ancho="50%" />
      <Esqueleto alto={64} />
      <Esqueleto alto={64} />
      <Esqueleto alto={64} />
    </View>
  ) : (
    <View style={{ gap: t.esp.lg }}>
      {duplicadas > 0 ? (
        <Aviso
          tono="info"
          titulo={
            duplicadas === filas.length
              ? 'Este estado parece que ya está guardado'
              : duplicadas === 1
                ? '1 parece que ya está'
                : `${duplicadas} parece que ya están`
          }
        >
          Esta cuenta tiene movimientos con el mismo monto y casi la misma fecha. Los dejamos sin
          marcar.
        </Aviso>
      ) : null}
      {pases > 0 ? (
        <Aviso
          tono="info"
          titulo={
            pases === 1 ? '1 es un pase entre tus cuentas' : `${pases} son pases entre tus cuentas`
          }
        >
          Ya estaban en la otra cuenta. Los unimos para que no cuenten como gasto ni como ingreso.
        </Aviso>
      ) : null}
      {cercanos.isError ? (
        <Aviso tono="aviso" titulo="No pudimos buscar repetidos">
          {aMensaje(cercanos.error)}
        </Aviso>
      ) : null}
      <ListaLineas
        filas={filas}
        moneda={moneda}
        cuentaTipo={tipo}
        categorias={cat.categorias}
        cuentas={cat.cuentas}
        otrasCuentas={otrasCuentas}
        alMarcar={(n, x) => cambiar((p) => ({ marcas: { ...p.marcas, [n]: x } }))}
        alMarcarTodas={(x) =>
          cambiar(() => ({ marcas: Object.fromEntries(filas.map((f) => [f.linea.numero, x])) }))
        }
        alElegir={(numeros, e) =>
          cambiar((p) => ({
            cambios: { ...p.cambios, ...Object.fromEntries(numeros.map((n) => [n, e])) },
          }))
        }
      />
    </View>
  );

  const cuantas = marcadas.length === 1 ? '1 movimiento' : `${marcadas.length} movimientos`;
  const falta = !elegida
    ? 'Elige a qué cuenta van'
    : marcadas.length === 0
      ? 'No hay nada marcado'
      : elegida === 'nueva' && !nueva.nombre.trim()
        ? 'Ponle nombre a la cuenta'
        : incompletas > 0
          ? incompletas === 1
            ? 'A 1 movimiento le falta la otra cuenta'
            : `A ${incompletas} movimientos les falta la otra cuenta`
          : null;

  return (
    <Pantalla
      pie={
        <View
          style={
            v.amplia
              ? {
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: t.esp.lg,
                }
              : { gap: t.esp.sm }
          }
        >
          {!falta && !guardando ? (
            <Texto rol="nota" tono="suave" alinear={v.amplia ? 'right' : 'center'}>
              {cuenta
                ? `Van a ${cuenta.nombre}. Puedes deshacerlo después.`
                : `Creamos “${nueva.nombre.trim()}” y los guardamos ahí.`}
            </Texto>
          ) : null}
          <Boton
            etiqueta={guardando ? 'Guardando' : (falta ?? `Guardar ${cuantas}`)}
            icono={falta ? undefined : 'check'}
            ancho={!v.amplia}
            tamano="lg"
            cargando={guardando}
            deshabilitado={!!falta || guardando || cargando}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 2, minWidth: 0 }}>{izquierda}</View>
          <View style={{ flex: 3, minWidth: 0 }}>{derecha}</View>
        </View>
      ) : (
        <>
          {izquierda}
          {derecha}
        </>
      )}
      {despues}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ al terminar

function Terminado({
  r,
  estado,
  cuenta,
  filas,
  siguiente,
  alReintentar,
  alEmpezar,
}: {
  r: Resultado;
  estado: Estado;
  cuenta: CuentaConSaldo | undefined;
  filas: FilaRevision[];
  siguiente?: () => void;
  alReintentar: () => void;
  alEmpezar: () => void;
}) {
  const t = useTema();
  const v = useVentana();
  const { espacio, hoy, moneda: base } = useEspacio();
  const emergente = useEmergente();
  const deshacer = useDeshacer();
  const [ajustado, setAjustado] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  const moneda = cuenta?.moneda ?? base;
  const guardados = r.creados + r.unidos;
  const nada = guardados === 0;
  const dia = estado.hasta ? fechas.corta(estado.hasta, hoy) : '';
  const diferencia =
    r.saldoBanco !== null && r.saldoKoontar !== null && !r.historia && !ajustado
      ? restar(r.saldoBanco, r.saldoKoontar)
      : null;
  const deuda = cuenta ? esDeuda(cuenta.tipo) : false;
  const dicho = (m: string) =>
    deuda
      ? `${m.startsWith('-') || m === '0.00' ? 'debes' : 'tienes a favor'} ${textoMonto(abs(m), moneda)}`
      : `hay ${textoMonto(m, moneda)}`;

  const ajustar = async () => {
    if (!cuenta || !diferencia || !estado.hasta) return;
    setAjustando(true);
    try {
      await registrar({
        espacio_id: espacio.id,
        solicitud_id: nuevaSolicitud(),
        tipo: 'ajuste',
        fecha: estado.hasta,
        cuenta_id: cuenta.id,
        monto: diferencia,
        descripcion: 'Ajuste al saldo del banco',
      });
      setAjustado(true);
      emergente('Listo. El saldo es el del banco.');
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    } finally {
      setAjustando(false);
    }
  };

  return (
    <View style={{ gap: t.esp.xl }}>
      <Tarjeta estilo={{ gap: t.esp.lg, alignItems: 'flex-start' }}>
        <Icono
          nombre={nada ? 'info' : 'check-circle'}
          tamano={40}
          color={nada ? t.c.aviso : t.c.exito}
        />
        <View style={{ gap: t.esp.xs }}>
          <Texto rol="titulo" rolAccesible="header">
            {nada
              ? 'No se guardó nada nuevo'
              : guardados === 1
                ? 'Guardamos 1 movimiento'
                : `Guardamos ${guardados} movimientos`}
          </Texto>
          <Texto tono="suave">
            {[
              cuenta ? `En ${cuenta.nombre}.` : null,
              r.unidos > 0
                ? r.unidos === 1
                  ? '1 es un pase entre tus cuentas.'
                  : `${r.unidos} son pases entre tus cuentas.`
                : null,
              r.yaEstaban > 0
                ? r.yaEstaban === 1
                  ? '1 ya estaba guardado.'
                  : `${r.yaEstaban} ya estaban guardados.`
                : null,
              r.historia
                ? 'Es un periodo anterior al saldo que ya tenías, así que tu saldo de hoy no cambia.'
                : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </Texto>
        </View>
        {diferencia === '0.00' ? (
          <Aviso tono="exito" titulo="Tu saldo coincide con el del banco">
            {`Al ${dia} ${dicho(r.saldoBanco!)}.`}
          </Aviso>
        ) : null}
        {ajustado ? <Aviso tono="exito" titulo="Saldo ajustado al del banco" /> : null}
        <View
          style={{
            flexDirection: v.amplia ? 'row' : 'column',
            flexWrap: v.amplia ? 'wrap' : 'nowrap',
            alignSelf: 'stretch',
            gap: t.esp.sm,
          }}
        >
          {siguiente ? (
            <Boton
              etiqueta="Seguir con el próximo"
              icono="arrow-right"
              ancho={!v.amplia}
              alPresionar={siguiente}
            />
          ) : null}
          <Boton
            etiqueta="Ver los movimientos"
            variante={siguiente ? 'secundario' : 'primario'}
            ancho={!v.amplia}
            alPresionar={() =>
              router.push({
                pathname: '/movimientos',
                params: cuenta ? { cuenta: cuenta.id } : {},
              } as never)
            }
          />
          {!siguiente ? (
            <Boton
              etiqueta="Importar otro"
              variante="secundario"
              ancho={!v.amplia}
              alPresionar={alEmpezar}
            />
          ) : null}
          {r.importaciones.length > 0 && !nada ? (
            <Boton
              etiqueta="Deshacer"
              icono="undo"
              variante="fantasma"
              ancho={!v.amplia}
              cargando={deshacer.isPending}
              alPresionar={() => {
                void (async () => {
                  try {
                    for (const id of r.importaciones) await deshacer.mutateAsync(id);
                    emergente('Importación deshecha.');
                    alReintentar();
                  } catch (e) {
                    emergente(aMensaje(e), { error: true });
                  }
                })();
              }}
            />
          ) : null}
        </View>
      </Tarjeta>

      {diferencia !== null && diferencia !== '0.00' ? (
        <Aviso
          tono="aviso"
          titulo={`El saldo no coincide con el del banco por ${textoMonto(abs(diferencia), moneda)}`}
          accion={
            ajustando
              ? undefined
              : { etiqueta: 'Usar el saldo del banco', alPresionar: () => void ajustar() }
          }
        >
          {`Al ${dia}, en el banco ${dicho(r.saldoBanco!)} y en Koontar ${dicho(r.saldoKoontar!)}. Puede faltar un movimiento, o el saldo con que empezó la cuenta no era exacto.`}
        </Aviso>
      ) : null}

      {r.errores.length > 0 ? (
        <Aviso
          tono="peligro"
          titulo={
            r.errores.length === 1
              ? '1 movimiento no se pudo guardar'
              : `${r.errores.length} movimientos no se pudieron guardar`
          }
          accion={{ etiqueta: 'Volver a revisarlos', alPresionar: alReintentar }}
        >
          {[...new Set(r.errores.map((e) => aMensaje({ message: e.error })))].join(' ')}
          {r.errores.length <= 3
            ? ` ${r.errores
                .map((e) => filas[e.fila]?.linea.descripcion)
                .filter(Boolean)
                .join(', ')}.`
            : ''}
        </Aviso>
      ) : null}
    </View>
  );
}
