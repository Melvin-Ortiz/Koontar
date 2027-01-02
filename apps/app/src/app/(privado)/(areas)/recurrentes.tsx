// Pagos programados: lo que se paga o se cobra siempre (luz, alquiler, quincena). Cada uno
// tiene frecuencia y próxima fecha; en esa fecha llega a Movimientos "por confirmar" y no
// cuenta hasta que la persona lo confirma. Aquí se crean, se editan, se pausan y se borran.
//
// Parámetros de la ruta: nuevo=1 abre el formulario (con descripcion, monto, cuenta, categoria,
// frecuencia y proxima, ya lleno); id abre uno para editar.
import {
  aMensaje,
  comparar,
  convertir,
  fechas,
  leerEntrada,
  proporcion,
  restar,
  sumar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import { useRecientes } from '@/features/historia/recientes';
import { saldoDe } from '@/features/patrimonio/ElegirCuenta';
import { nombreConMoneda } from '@/features/patrimonio/logica';
import { GUIAS } from '@/features/ayuda/guias';
import { useGuardarRecurrente } from '@/features/movimientos/datos';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import {
  aFilaRecurrente,
  alMes,
  loQueViene,
  proximaReal,
  FRECUENCIA_CORTA,
  NOMBRE_FRECUENCIA,
  proximaDesde,
  terminado,
  validarRecurrente,
  type FormRecurrente,
} from '@/features/movimientos/logica';
import { useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { porPaginaDe } from '@/lib/paginas';
import type { CuentaConSaldo, Recurrente } from '@/lib/tipos';
import {
  Boton,
  BotonIcono,
  Campo,
  Chips,
  Divisor,
  Esqueleto,
  Fila,
  MensajeError,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
  Etiqueta,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import {
  Apartado,
  Apartados,
  BotonLista,
  DosColumnas,
  FilaElegir,
  PanelMonto,
} from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const NO_OPERABLES = ['prestamo', 'bien', 'san', 'certificado', 'por_cobrar'];
const DEUDAS = ['tarjeta', 'prestamo', 'otra_deuda'];

const NOMBRE_TIPO: Record<Recurrente['tipo'], string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Transferencia',
  pago_deuda: 'Pago de deuda',
};

function iconoCuenta(c: CuentaConSaldo): NombreIcono {
  return (
    {
      efectivo: 'money',
      banco: 'bank',
      ahorro: 'piggy-bank',
      tarjeta: 'credit-card',
      prestamo: 'bank',
      certificado: 'vault',
      inversion: 'chart-line-up',
      bien: 'house',
      otra_deuda: 'handshake',
      san: 'users-three',
      por_cobrar: 'hand-coins',
    } as const
  )[c.tipo];
}

type ParamsRecurrentes = {
  nuevo?: string;
  id?: string;
  descripcion?: string;
  monto?: string;
  cuenta?: string;
  categoria?: string;
  frecuencia?: string;
  proxima?: string;
};

export default function Recurrentes() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { completa, hoy, moneda } = useEspacio();
  const params = useLocalSearchParams<ParamsRecurrentes>();
  const q = useRecurrentes();
  const cat = useCatalogos();
  const guardar = useGuardarRecurrente();
  const { tasaDe } = useCambio();
  // null: cerrado; 'nuevo': crear; un id: editar.
  const [abierto, setAbierto] = useState<string | null>(
    params.nuevo === '1' ? 'nuevo' : (params.id ?? null),
  );

  const firma = `${params.nuevo ?? ''}|${params.id ?? ''}`;
  const [firmaVista, setFirmaVista] = useState(firma);
  if (firma !== firmaVista) {
    setFirmaVista(firma);
    if (params.nuevo === '1') setAbierto('nuevo');
    else if (params.id) setAbierto(params.id);
  }

  const cerrar = () => {
    setAbierto(null);
    if (params.nuevo || params.id)
      router.setParams({
        nuevo: undefined,
        id: undefined,
        descripcion: undefined,
        monto: undefined,
        cuenta: undefined,
        categoria: undefined,
        frecuencia: undefined,
        proxima: undefined,
      } as never);
  };

  const grupos = useMemo(() => {
    const todos = q.data ?? [];
    return {
      activos: todos.filter((r) => r.activo),
      pausados: todos.filter((r) => !r.activo && !terminado(r)),
      terminados: todos.filter((r) => terminado(r)),
    };
  }, [q.data]);

  async function pausar(r: Recurrente, activo: boolean) {
    try {
      const proxima = activo
        ? proximaDesde(r.proxima_fecha, r.frecuencia, hoy, r.dia)
        : r.proxima_fecha;
      await guardar.mutateAsync({ id: r.id, fila: { activo, proxima_fecha: proxima } });
      emergente(
        activo
          ? `${corto(r.descripcion)} vuelve a llegar. Próxima fecha: ${fechas.corta(proxima, hoy)}.`
          : `${corto(r.descripcion)} quedó en pausa`,
        {
          deshacer: async () => {
            try {
              await guardar.mutateAsync({
                id: r.id,
                fila: { activo: r.activo, proxima_fecha: r.proxima_fecha },
              });
            } catch (e) {
              emergente(aMensaje(e), { error: true });
            }
          },
        },
      );
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  // La app no puede borrar filas de esta tabla: borrar lo termina (deja de llegar) y se
  // puede deshacer. Los movimientos que ya llegaron no se tocan.
  async function borrar(r: Recurrente) {
    try {
      await guardar.mutateAsync({
        id: r.id,
        // Termina hoy (o el día antes de uno que ya debía llegar), nunca en una fecha futura.
        fila: {
          activo: false,
          hasta: [hoy, fechas.sumarDias(r.proxima_fecha, -1)].sort()[0] ?? hoy,
        },
      });
      cerrar();
      emergente(`${corto(r.descripcion)} ya no llegará`, {
        deshacer: async () => {
          try {
            await guardar.mutateAsync({ id: r.id, fila: { activo: r.activo, hasta: r.hasta } });
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  const cabecera = (
    <Cabecera
      titulo="Pagos programados"

      volver={() => (router.canGoBack() ? router.back() : router.replace('/movimientos' as never))}
      acciones={
        q.data && q.data.length > 0 ? (
          v.amplia ? (
            <Boton etiqueta="Agregar" icono="plus" alPresionar={() => setAbierto('nuevo')} />
          ) : (
            <BotonIcono
              etiqueta="Agregar un pago programado"
              icono="plus"
              alPresionar={() => setAbierto('nuevo')}
            />
          )
        ) : undefined
      }
    />
  );

  const editando =
    abierto && abierto !== 'nuevo' ? (q.data?.find((r) => r.id === abierto) ?? null) : null;
  const hoja = (
    <Editor
      visible={abierto === 'nuevo' || !!editando}
      key={`${abierto ?? 'cerrado'}-${editando ? 'listo' : 'vacio'}`}
      recurrente={editando}
      alCerrar={cerrar}
      alPausar={editando ? () => void pausar(editando, !editando.activo) : undefined}
      alBorrar={editando && !terminado(editando) ? () => void borrar(editando) : undefined}
    />
  );

  if (q.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <View style={{ gap: t.esp.md }} accessibilityLabel="Cargando pagos programados">
          <Esqueleto alto={72} radio={t.radio.lg} />
          <Esqueleto alto={224} radio={t.radio.lg} />
        </View>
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

  const fila = (r: Recurrente, primera: boolean) => {
    const c = cat.cuentas.get(r.cuenta_id);
    const categoria = r.categoria_id ? cat.categorias.get(r.categoria_id) : undefined;
    const fin = terminado(r)
      ? r.hasta
        ? `Terminó el ${fechas.corta(r.hasta, hoy)}`
        : 'Terminado'
      : r.activo
        ? fechas
            .corta(r.proxima_fecha, hoy)
            .replace(/ (\d{4})$/, (x) =>
              r.proxima_fecha.slice(0, 4) > String(Number(hoy.slice(0, 4)) + 1) ? x : '',
            )
        : 'En pausa';
    const partes = [
      v.amplia ? NOMBRE_FRECUENCIA[r.frecuencia] : FRECUENCIA_CORTA[r.frecuencia],
      fin,
      completa && v.amplia ? c?.nombre : null,
      completa && v.amplia && r.activo ? 'Llega por confirmar' : null,
    ].filter(Boolean);
    return (
      <View key={r.id}>
        {primera ? null : <Divisor sangria={70} />}
        <Fila
          icono={
            categoria?.icono ??
            (r.tipo === 'transferencia'
              ? 'transfer'
              : r.tipo === 'pago_deuda'
                ? 'credit-card'
                : 'repeat')
          }
          titulo={r.descripcion}
          subtitulo={partes.join(' · ')}
          valor={
            <Monto
              valor={r.monto}
              moneda={c?.moneda ?? moneda}
              tipo={r.tipo === 'ingreso' ? 'entrada' : r.tipo === 'gasto' ? 'salida' : 'neutro'}
            />
          }
          valorSub={!r.activo && !terminado(r) ? 'En pausa' : undefined}
          alPresionar={() => setAbierto(r.id)}
          etiquetaAccesible={`${corto(r.descripcion)}, ${NOMBRE_TIPO[r.tipo]}, ${partes.join(', ')}`}
        />
      </View>
    );
  };

  const paginado = (lista: readonly Recurrente[]) => (
    <ListaPaginas items={lista} porPagina={porPaginaDe(lista.length)} que="pagos" pintar={fila} />
  );

  if (
    grupos.activos.length === 0 &&
    grupos.pausados.length === 0 &&
    (grupos.terminados.length === 0 || !completa)
  ) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoVacio
          ilustracion="vacio-movimientos"
          icono="repeat"
          titulo="No tienes pagos programados"
          texto="La luz, el alquiler, tu quincena. Llegan listos para confirmar."
          accion={{
            etiqueta: 'Agregar un pago programado',
            icono: 'plus',
            alPresionar: () => setAbierto('nuevo'),
          }}
        />
        {hoja}
      </Pantalla>
    );
  }

  const activos = [...grupos.activos].sort((a, b) => (a.proxima_fecha < b.proxima_fecha ? -1 : 1));
  const enBase = (r: Recurrente) => {
    const m = cat.cuentas.get(r.cuenta_id)?.moneda ?? moneda;
    const tasa = m === moneda ? '1' : tasaDe(m);
    return tasa ? convertir(alMes(r.monto, r.frecuencia), tasa, '1') : '0';
  };
  const entra = sumar(activos.filter((r) => r.tipo === 'ingreso').map(enBase));
  const sale = sumar(
    activos.filter((r) => r.tipo === 'gasto' || r.tipo === 'pago_deuda').map(enBase),
  );
  const resumen = <CadaMes entra={entra} sale={sale} moneda={moneda} />;
  const viene = loQueViene(activos, hoy);
  const confirmar = (
    <BotonLista
      icono="check-circle"
      etiqueta="Los que ya llegaron"
      valor="Ver los que están por confirmar"
      caja={v.grande}
      alPresionar={() =>
        router.push({ pathname: '/movimientos', params: { por_confirmar: '1' } } as never)
      }
    />
  );
  const listas = (
    <>
      {activos.length > 0 ? <Seccion titulo="Activos">{paginado(activos)}</Seccion> : null}
      {grupos.pausados.length > 0 ? (
        <Seccion titulo="En pausa">{paginado(grupos.pausados)}</Seccion>
      ) : null}
      {completa && grupos.terminados.length > 0 ? (
        <Seccion titulo="Terminados">{paginado(grupos.terminados)}</Seccion>
      ) : null}
    </>
  );

  if (v.grande)
    return (
      <Pantalla>
        {cabecera}
        <DosColumnas
          partes={[7, 5]}
          izquierda={<View style={{ gap: t.esp.xl }}>{listas}</View>}
          derecha={
            <Seccion titulo="Cada mes">
              <Apartados>
                {resumen}
                {viene.length > 0 ? (
                  <Apartado titulo="Los próximos 30 días">
                    <View>
                      {viene.slice(0, 7).map((x, k) => {
                        const c = cat.cuentas.get(x.r.cuenta_id);
                        return (
                          <View
                            key={`${x.r.id}-${x.fecha}-${k}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 12,
                              minHeight: 40,
                            }}
                          >
                            <View style={{ width: 64 }}>
                              <Texto rol="etiqueta" tono="suave" lineas={1}>
                                {x.fecha === hoy ? 'Hoy' : fechas.corta(x.fecha, x.fecha)}
                              </Texto>
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Texto rol="cuerpo" lineas={1}>
                                {x.r.descripcion}
                              </Texto>
                            </View>
                            <Monto
                              valor={x.r.monto}
                              moneda={c?.moneda ?? moneda}
                              tipo={
                                x.r.tipo === 'ingreso'
                                  ? 'entrada'
                                  : x.r.tipo === 'transferencia'
                                    ? 'neutro'
                                    : 'salida'
                              }
                              decimales={false}
                            />
                          </View>
                        );
                      })}
                    </View>
                  </Apartado>
                ) : null}
                {confirmar}
              </Apartados>
            </Seccion>
          }
        />
        {hoja}
      </Pantalla>
    );

  return (
    <Pantalla ancho="lectura">
      {cabecera}
      {activos.length > 0 ? <Tarjeta>{resumen}</Tarjeta> : null}
      {listas}
      <Seccion>{confirmar}</Seccion>
      {hoja}
    </Pantalla>
  );
}

/** Lo fijo de un mes: lo que entra, lo que sale y lo que queda para lo demás. */
function CadaMes({ entra, sale, moneda }: { entra: string; sale: string; moneda: string }) {
  const t = useTema();
  const queda = restar(entra, sale);
  const negativo = queda.startsWith('-');
  const parte = comparar(entra, '0') > 0 ? Math.min(1, proporcion(sale, entra)) : 1;
  const d = (m: string) => textoMonto(m, moneda, { decimales: false });
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Texto rol="apoyo" tono="suave">
          {comparar(entra, '0') === 0
            ? 'Sale fijo cada mes'
            : negativo
              ? 'Te falta cada mes para lo fijo'
              : 'Te queda cada mes después de lo fijo'}
        </Texto>
        <Texto rol="cifraGrande" tono={negativo && comparar(entra, '0') > 0 ? 'peligro' : 'normal'}>
          {d(negativo ? queda.slice(1) : queda)}
        </Texto>
      </View>
      <View
        accessible={false}
        style={{
          height: 8,
          borderRadius: 4,
          overflow: 'hidden',
          flexDirection: 'row',
          backgroundColor: t.c.exito,
        }}
      >
        <View style={{ width: `${Math.round(parte * 100)}%`, backgroundColor: t.c.primario }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <View>
          <Texto rol="nota" tono="suave">
            Sale
          </Texto>
          <Texto rol="cifra">{d(sale)}</Texto>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Texto rol="nota" tono="suave">
            Entra
          </Texto>
          <Texto rol="cifra" tono="exito">
            {d(entra)}
          </Texto>
        </View>
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ formulario

function Editor({
  visible,
  recurrente,
  alCerrar,
  alPausar,
  alBorrar,
}: {
  visible: boolean;
  recurrente: Recurrente | null;
  alCerrar: () => void;
  alPausar?: () => void;
  alBorrar?: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const llega = useLocalSearchParams<ParamsRecurrentes>();
  const cat = useCatalogos();
  const guardar = useGuardarRecurrente();
  const [error, setError] = useState<string | null>(null);
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [reactivar, setReactivar] = useState(false);
  const [f, setF] = useState<FormRecurrente>(() =>
    recurrente
      ? {
          tipo: recurrente.tipo,
          descripcion: recurrente.descripcion,
          monto: recurrente.monto,
          cuentaId: recurrente.cuenta_id,
          destinoId: recurrente.cuenta_destino_id,
          categoriaId: recurrente.categoria_id,
          frecuencia: recurrente.frecuencia,
          proxima: recurrente.proxima_fecha,
          hasta: recurrente.hasta ?? '',
        }
      : {
          tipo: 'gasto',
          descripcion: llega.descripcion ?? '',
          monto: llega.monto ?? '',
          cuentaId: llega.cuenta ?? null,
          destinoId: null,
          categoriaId: llega.categoria ?? null,
          frecuencia:
            llega.frecuencia && llega.frecuencia in NOMBRE_FRECUENCIA
              ? (llega.frecuencia as Recurrente['frecuencia'])
              : 'mensual',
          proxima: llega.proxima && fechas.esFecha(llega.proxima) ? llega.proxima : hoy,
          hasta: '',
        },
  );
  const cambiar = (c: Partial<FormRecurrente>) => setF((x) => ({ ...x, ...c }));

  const { ordenar } = useRecientes();
  const cuentas = [...cat.cuentas.values()].filter((c) => !c.archivada_en);
  const origenes = cuentas.filter((c) => !NO_OPERABLES.includes(c.tipo));
  const categorias = [...cat.categorias.values()].filter(
    (c) =>
      c.tipo === (f.tipo === 'ingreso' ? 'ingreso' : 'gasto') &&
      !c.archivada_en &&
      (c.sistema === null || c.sistema === 'sin_categoria'),
  );

  // Cuenta por defecto: la principal, hasta que la persona elija otra.
  const porDefecto = origenes.find((c) => c.principal) ?? origenes[0];
  const fe: FormRecurrente = f.cuentaId ? f : { ...f, cuentaId: porDefecto?.id ?? null };
  const destinos = ordenar(
    f.tipo === 'pago_deuda'
      ? cuentas.filter((c) => DEUDAS.includes(c.tipo))
      : cuentas.filter((c) => c.id !== fe.cuentaId && c.tipo !== 'bien'),
    'entra',
  );

  const cuenta = fe.cuentaId ? cat.cuentas.get(fe.cuentaId) : undefined;
  const errores = validarRecurrente(fe);
  const err = mostrarErrores ? errores : {};
  const primeroProximo = fechas.sumarMeses(fechas.inicioDeMes(hoy), 1);
  const opcionesFecha = [
    { valor: hoy, etiqueta: 'Hoy' },
    { valor: fechas.sumarDias(hoy, 1), etiqueta: 'Mañana' },
    { valor: primeroProximo, etiqueta: fechas.corta(primeroProximo, hoy) },
  ];
  if (fechas.esFecha(f.proxima) && !opcionesFecha.some((o) => o.valor === f.proxima))
    opcionesFecha.push({ valor: f.proxima, etiqueta: fechas.corta(f.proxima, hoy) });

  async function alGuardar() {
    setMostrarErrores(true);
    if (Object.keys(errores).length > 0) {
      hapticos.aviso();
      return;
    }
    setError(null);
    try {
      const fila = { ...aFilaRecurrente(fe), ...(reactivar ? { activo: true } : null) };
      await guardar.mutateAsync({ id: recurrente?.id, fila: fila as never });
      hapticos.exito();
      emergente(
        recurrente ? 'Pago programado actualizado' : `${corto(fila.descripcion)} quedó programado`,
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  return (
    <Hoja
      visible={visible}
      alCerrar={alCerrar}
      titulo={recurrente ? 'Editar pago programado' : 'Nuevo pago programado'}
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={recurrente ? 'Guardar cambios' : 'Programar'}
            ancho
            tamano="lg"
            cargando={guardar.isPending}
            alPresionar={() => void alGuardar()}
          />
        </View>
      }
    >
      <Segmentado
        etiqueta="Tipo"
        valor={f.tipo}
        ancho
        alCambiar={(tipo) => cambiar({ tipo, categoriaId: null, destinoId: null })}
        opciones={[
          { valor: 'gasto', etiqueta: 'Gasto' },
          { valor: 'ingreso', etiqueta: 'Ingreso' },
          { valor: 'transferencia', etiqueta: 'Transferir' },
          { valor: 'pago_deuda', etiqueta: 'Pagar deuda' },
        ]}
      />
      <PanelMonto
        suelto
        enfocar={false}
        giro={-7}
        titulo="Cuánto es"
        valor={f.monto}
        alEscribir={(x) => cambiar({ monto: x })}
        alEnviar={() => void alGuardar()}
        moneda={cuenta?.moneda ?? moneda}
        entrada={f.tipo === 'ingreso'}
        error={err.monto}
        efecto={{
          texto:
            leerEntrada(f.monto) && fechas.esFecha(f.proxima)
              ? `${NOMBRE_FRECUENCIA[f.frecuencia]}, desde el ${fechas.larga(proximaReal(f))}.`
              : 'Si un mes cambia, lo ajustas al confirmar.',
        }}
      />
      <Campo
        etiqueta="Nombre"
        tipo="titulo"
        obligatorio
        guia={GUIAS.nombrePago}
        value={f.descripcion}
        onChangeText={(x) => cambiar({ descripcion: x })}
        placeholder={
          f.tipo === 'ingreso'
            ? 'Quincena'
            : f.tipo === 'pago_deuda'
              ? 'Pago de la tarjeta'
              : 'Luz, alquiler, internet'
        }
        maxLength={80}
        error={err.descripcion}
      />
      <Bloque error={err.cuenta}>
        <FilaElegir
          caja="hoja"
          etiqueta={f.tipo === 'ingreso' ? 'Cuenta donde entra' : 'Cuenta de donde sale'}
          vacio="Elige una cuenta"
          icono="wallet"
          opciones={ordenar(origenes, f.tipo === 'ingreso' ? 'entra' : 'sale').map((c) => ({
            valor: c.id,
            titulo: nombreConMoneda(c, moneda),
            detalle: saldoDe(c),
            icono: iconoCuenta(c),
          }))}
          valor={fe.cuentaId}
          alElegir={(id) => cambiar({ cuentaId: id })}
        />
      </Bloque>
      {f.tipo === 'transferencia' || f.tipo === 'pago_deuda' ? (
        <Bloque error={err.destino}>
          {destinos.length === 0 ? (
            <Texto rol="nota" tono="suave">
              {f.tipo === 'pago_deuda'
                ? 'Aún no tienes tarjetas ni préstamos. Agrégalos en Cuentas.'
                : 'Necesitas otra cuenta para transferir.'}
            </Texto>
          ) : (
            <FilaElegir
              caja="hoja"
              etiqueta={f.tipo === 'pago_deuda' ? 'Deuda que pagas' : 'Cuenta donde llega'}
              vacio={f.tipo === 'pago_deuda' ? 'Elige qué pagas' : 'Elige a dónde va'}
              icono={f.tipo === 'pago_deuda' ? 'credit-card' : 'wallet'}
              opciones={destinos.map((c) => ({
                valor: c.id,
                titulo: c.nombre,
                detalle: saldoDe(c),
                icono: iconoCuenta(c),
              }))}
              valor={f.destinoId}
              alElegir={(id) => cambiar({ destinoId: id })}
            />
          )}
          {cuenta && f.destinoId && cat.cuentas.get(f.destinoId)?.moneda !== cuenta.moneda ? (
            <Texto rol="nota" tono="aviso">
              Al confirmar pones cuánto llegó.
            </Texto>
          ) : null}
        </Bloque>
      ) : (
        <Bloque>
          <FilaElegir
            caja="hoja"
            etiqueta="En qué va"
            vacio="Sin categoría"
            icono="tag"
            opciones={[
              { valor: 'ninguna', titulo: 'Sin categoría' },
              ...ordenar(categorias)
                .filter((c) => c.sistema === null)
                .map((c) => ({ valor: c.id, titulo: c.nombre, icono: c.icono as NombreIcono })),
            ]}
            valor={f.categoriaId}
            alElegir={(id) => cambiar({ categoriaId: id === 'ninguna' ? null : id })}
          />
        </Bloque>
      )}
      <Bloque titulo="Cada cuánto">
        <Segmentado
          etiqueta="Frecuencia"
          valor={f.frecuencia}
          ancho
          alCambiar={(frecuencia) => cambiar({ frecuencia })}
          opciones={[
            { valor: 'semanal', etiqueta: 'Semanal' },
            { valor: 'quincenal', etiqueta: 'Quincenal' },
            { valor: 'mensual', etiqueta: 'Mensual' },
            { valor: 'anual', etiqueta: 'Anual' },
          ]}
        />
        {f.frecuencia === 'quincenal' ? (
          <Texto rol="nota" tono="suave">
            El 15 y el 30 de cada mes.
          </Texto>
        ) : null}
      </Bloque>
      <Bloque titulo="Próxima fecha" error={err.proxima}>
        <Chips
          etiqueta="Próxima fecha"
          opciones={opcionesFecha}
          activos={[f.proxima]}
          alCambiar={(x) => cambiar({ proxima: x })}
        />
        <CampoFecha
          etiqueta="Otra fecha"
          value={f.proxima}
          onChangeText={(x) => cambiar({ proxima: x })}
          ayuda={
            fechas.esFecha(f.proxima) && proximaReal(f) !== f.proxima
              ? `Lo quincenal cae el 15 y el 30: el primero llega el ${fechas.larga(proximaReal(f))}.`
              : fechas.esFecha(f.proxima) && f.proxima < hoy
                ? 'Llegarán los que faltan desde esa fecha.'
                : undefined
          }
        />
      </Bloque>
      <CampoFecha
        etiqueta="Hasta (opcional)"
        guia={GUIAS.hasta}
        value={f.hasta}
        onChangeText={(x) => cambiar({ hasta: x })}
        placeholder="Sin fecha final"
        error={err.hasta}
        ayuda="Para cuotas que terminan."
      />
      {recurrente && (alPausar || alBorrar) ? (
        <View style={{ gap: t.esp.sm }}>
          <Divisor />
          {alPausar && !terminado(recurrente) ? (
            <Boton
              variante="secundario"
              etiqueta={recurrente.activo ? 'Pausar' : 'Reanudar'}
              icono={recurrente.activo ? 'clock' : 'repeat'}
              alPresionar={() => {
                alPausar();
                alCerrar();
              }}
            />
          ) : null}
          {alPausar && terminado(recurrente) ? (
            reactivar ? (
              <Texto rol="nota" tono="suave">
                Se activa al guardar.
              </Texto>
            ) : (
              <Boton
                variante="secundario"
                etiqueta="Volver a activar"
                icono="repeat"
                alPresionar={() => {
                  setReactivar(true);
                  cambiar({
                    hasta: '',
                    proxima: proximaDesde(
                      recurrente.proxima_fecha,
                      recurrente.frecuencia,
                      hoy,
                      recurrente.dia,
                    ),
                  });
                }}
              />
            )
          ) : null}
          {alBorrar ? (
            confirmarBorrar ? (
              <View style={{ gap: t.esp.sm }}>
                <Texto rol="apoyo" tono="suave">
                  Los que ya llegaron se quedan.
                </Texto>
                <View style={{ flexDirection: 'row', gap: t.esp.sm, flexWrap: 'wrap' }}>
                  <Boton
                    variante="fantasma"
                    etiqueta="Cancelar"
                    alPresionar={() => setConfirmarBorrar(false)}
                  />
                  <Boton
                    variante="peligro"
                    etiqueta="Sí, borrar"
                    icono="trash"
                    alPresionar={alBorrar}
                  />
                </View>
              </View>
            ) : (
              <Boton
                variante="borrar"
                etiqueta="Borrar pago programado"
                icono="trash"
                alPresionar={() => setConfirmarBorrar(true)}
              />
            )
          ) : null}
        </View>
      ) : null}
    </Hoja>
  );
}

function Bloque({
  titulo,
  error,
  children,
}: {
  titulo?: string;
  error?: string;
  children: ReactNode;
}) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.sm }}>
      {titulo ? <Etiqueta>{titulo}</Etiqueta> : null}
      {children}
      {error ? (
        <Texto rol="nota" tono="peligro">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}
