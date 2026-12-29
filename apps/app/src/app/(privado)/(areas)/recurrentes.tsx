// Pagos programados: lo que se paga o se cobra siempre (luz, alquiler, quincena). Cada uno
// tiene frecuencia y próxima fecha; en esa fecha llega a Movimientos "por confirmar" y no
// cuenta hasta que la persona lo confirma. Aquí se crean, se editan, se pausan y se borran.
//
// Parámetros de la ruta: nuevo=1 abre el formulario (con descripcion, monto, cuenta, categoria,
// frecuencia y proxima, ya lleno); id abre uno para editar.
import { aMensaje, fechas, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useGuardarRecurrente } from '@/features/movimientos/datos';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import {
  aFilaRecurrente,
  proximaReal,
  NOMBRE_FRECUENCIA,
  proximaDesde,
  terminado,
  validarRecurrente,
  type FormRecurrente,
} from '@/features/movimientos/logica';
import { useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { CuentaConSaldo, Recurrente } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  Campo,
  Chips,
  Divisor,
  Esqueleto,
  Fila,
  MensajeError,
  Seccion,
  Segmentado,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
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
      const proxima = activo ? proximaDesde(r.proxima_fecha, r.frecuencia, hoy) : r.proxima_fecha;
      await guardar.mutateAsync({ id: r.id, fila: { activo, proxima_fecha: proxima } });
      emergente(
        activo
          ? `${r.descripcion} vuelve a llegar. Próxima fecha: ${fechas.corta(proxima, hoy)}.`
          : `${r.descripcion} quedó en pausa`,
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
      emergente(`${r.descripcion} ya no llegará`, {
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
      subtitulo="Lo que pagas o cobras siempre"
      volver={() => (router.canGoBack() ? router.back() : router.replace('/movimientos' as never))}
      acciones={
        q.data && q.data.length > 0 ? (
          <Boton
            etiqueta={v.amplia ? 'Agregar' : 'Nuevo'}
            icono="plus"
            alPresionar={() => setAbierto('nuevo')}
          />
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

  const fila = (r: Recurrente, k: number) => {
    const c = cat.cuentas.get(r.cuenta_id);
    const categoria = r.categoria_id ? cat.categorias.get(r.categoria_id) : undefined;
    const fin = terminado(r)
      ? r.hasta
        ? `Terminó el ${fechas.corta(r.hasta, hoy)}`
        : 'Terminado'
      : r.activo
        ? `Próxima: ${fechas.relativa(r.proxima_fecha, hoy)}`
        : 'En pausa';
    const partes = [
      NOMBRE_FRECUENCIA[r.frecuencia],
      fin,
      completa ? c?.nombre : null,
      completa && r.activo ? 'Llega por confirmar' : null,
    ].filter(Boolean);
    return (
      <View key={r.id}>
        {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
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
          etiquetaAccesible={`${r.descripcion}, ${NOMBRE_TIPO[r.tipo]}, ${partes.join(', ')}`}
        />
      </View>
    );
  };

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
          texto="Agrega lo que pagas o cobras siempre, como la luz, el alquiler, el internet o tu quincena. En su fecha llegan listos para que los confirmes."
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

  return (
    <Pantalla ancho="lectura">
      {cabecera}
      <Aviso tono="info" titulo="Llegan para que los confirmes">
        En su fecha, cada pago programado aparece en Movimientos, en Por confirmar. No cuenta en tus
        saldos hasta que lo confirmes, así puedes ajustar el monto si cambió.
      </Aviso>
      {grupos.activos.length > 0 ? (
        <Seccion titulo="Activos">{grupos.activos.map(fila)}</Seccion>
      ) : null}
      {grupos.pausados.length > 0 ? (
        <Seccion
          titulo="En pausa"
          pie="No llegan mientras estén en pausa. Al reanudarlos, siguen desde hoy."
        >
          {grupos.pausados.map(fila)}
        </Seccion>
      ) : null}
      {completa && grupos.terminados.length > 0 ? (
        <Seccion titulo="Terminados" pie="Los que borraste y los que llegaron a su fecha final.">
          {grupos.terminados.map(fila)}
        </Seccion>
      ) : null}
      <Boton
        variante="secundario"
        etiqueta="Ver los que están por confirmar"
        icono="check-circle"
        alPresionar={() =>
          router.push({ pathname: '/movimientos', params: { por_confirmar: '1' } } as never)
        }
      />
      {hoja}
    </Pantalla>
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
  const destinos =
    f.tipo === 'pago_deuda'
      ? cuentas.filter((c) => DEUDAS.includes(c.tipo))
      : cuentas.filter((c) => c.id !== fe.cuentaId && c.tipo !== 'bien');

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
        recurrente ? 'Pago programado actualizado' : `${fila.descripcion} quedó programado`,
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
      <Campo
        etiqueta="Nombre"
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
      <Campo
        etiqueta={`Monto${cuenta ? ` en ${cuenta.moneda}` : ''}`}
        value={f.monto}
        onChangeText={(x) => cambiar({ monto: x.replace(/[^\d.,]/g, '') })}
        keyboardType="decimal-pad"
        placeholder="0.00"
        icono="money"
        error={err.monto}
        ayuda={
          leerEntrada(f.monto) && !err.monto
            ? `Se registrará ${textoMonto(leerEntrada(f.monto), cuenta?.moneda ?? moneda)}. Cuando llegue, puedes editarlo antes de confirmarlo.`
            : 'Si cambia cada mes, pon el de siempre: cuando llegue, puedes editarlo antes de confirmarlo.'
        }
      />
      <Bloque titulo={f.tipo === 'ingreso' ? 'Entra a' : 'Sale de'} error={err.cuenta}>
        <Chips
          etiqueta={f.tipo === 'ingreso' ? 'Cuenta donde entra' : 'Cuenta de donde sale'}
          opciones={origenes.map((c) => ({
            valor: c.id,
            etiqueta: c.moneda !== moneda ? `${c.nombre} (${c.moneda})` : c.nombre,
            icono: iconoCuenta(c),
          }))}
          activos={fe.cuentaId ? [fe.cuentaId] : []}
          alCambiar={(id) => cambiar({ cuentaId: id })}
        />
      </Bloque>
      {f.tipo === 'transferencia' || f.tipo === 'pago_deuda' ? (
        <Bloque titulo={f.tipo === 'pago_deuda' ? 'Qué pagas' : 'Va a'} error={err.destino}>
          {destinos.length === 0 ? (
            <Texto rol="nota" tono="suave">
              {f.tipo === 'pago_deuda'
                ? 'Aún no tienes tarjetas ni préstamos. Agrégalos en Patrimonio.'
                : 'Necesitas otra cuenta para transferir.'}
            </Texto>
          ) : (
            <Chips
              etiqueta={f.tipo === 'pago_deuda' ? 'Deuda que pagas' : 'Cuenta destino'}
              opciones={destinos.map((c) => ({
                valor: c.id,
                etiqueta: c.nombre,
                icono: iconoCuenta(c),
              }))}
              activos={f.destinoId ? [f.destinoId] : []}
              alCambiar={(id) => cambiar({ destinoId: id })}
            />
          )}
          {cuenta && f.destinoId && cat.cuentas.get(f.destinoId)?.moneda !== cuenta.moneda ? (
            <Texto rol="nota" tono="aviso">
              Las cuentas tienen monedas distintas. Al confirmar tendrás que editarlo para poner
              cuánto llegó.
            </Texto>
          ) : null}
        </Bloque>
      ) : (
        <Bloque titulo="Categoría (opcional)">
          <Chips
            etiqueta="Categoría"
            opciones={[
              { valor: '', etiqueta: 'Sin categoría' },
              ...categorias
                .filter((c) => c.sistema === null)
                .map((c) => ({ valor: c.id, etiqueta: c.nombre, icono: c.icono as NombreIcono })),
            ]}
            activos={[f.categoriaId ?? '']}
            alCambiar={(id) => cambiar({ categoriaId: id || null })}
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
            Quincenal llega el 15 y el 30 de cada mes (el último día en febrero).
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
                ? 'Esa fecha ya pasó: se crearán por confirmar los que faltan desde ella hasta hoy.'
                : undefined
          }
        />
      </Bloque>
      <CampoFecha
        etiqueta="Hasta (opcional)"
        value={f.hasta}
        onChangeText={(x) => cambiar({ hasta: x })}
        placeholder="Sin fecha final"
        error={err.hasta}
        ayuda="Útil para cuotas con fin, como un préstamo o un seguro anual."
      />
      <Fila
        icono="check-circle"
        titulo="Cómo llega"
        subtitulo="Por confirmar: aparece en Movimientos en su fecha y cuenta en tus saldos cuando lo confirmas."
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
                Se activará al guardar, desde la próxima fecha que elegiste.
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
                    proxima: proximaDesde(recurrente.proxima_fecha, recurrente.frecuencia, hoy),
                  });
                }}
              />
            )
          ) : null}
          {alBorrar ? (
            confirmarBorrar ? (
              <View style={{ gap: t.esp.sm }}>
                <Texto rol="etiqueta" tono="suave">
                  Dejará de llegar. Los movimientos que ya llegaron se quedan como están.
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
                variante="fantasma"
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
  titulo: string;
  error?: string;
  children: ReactNode;
}) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.sm }}>
      <Texto rol="etiqueta" tono="suave">
        {titulo}
      </Texto>
      {children}
      {error ? (
        <Texto rol="nota" tono="peligro">
          {error}
        </Texto>
      ) : null}
    </View>
  );
}
