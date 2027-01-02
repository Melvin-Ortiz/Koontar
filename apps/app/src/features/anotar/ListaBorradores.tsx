// Lo que se entendió, listo para revisar: se toca para corregir y se desmarca para dejar fuera.
import { aCentavos, fechas, leerEntrada } from '@koontar/core';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { nombreConcepto } from '@/features/historia/nombre';
import { useRecientes } from '@/features/historia/recientes';
import { useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import type { Categoria, CuentaConSaldo } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  Campo,
  CampoFecha,
  Chips,
  Divisor,
  Insignia,
  Seccion,
  Segmentado,
  Texto,
} from '@/ui/componentes';
import { Desplegable, DosCampos } from '@/ui/desplegable';
import { Monto } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { useCambio } from '../ajustes/tasa';
import { esDeuda } from '../importar/preparar';

import { listaCuentas, listaCategorias } from '../patrimonio/ElegirCuenta';
import { entrePersonas, falta, tipoCategoria, type Borrador, type FaltaBorrador } from './borrador';
import type { Factura } from './factura';

export type EnLista = Borrador & { error?: string | null };

const NOMBRE_FALTA: Record<FaltaBorrador, string> = {
  monto: 'Falta el monto',
  cuenta: 'Elige la cuenta',
  otra: 'Elige la otra cuenta',
  moneda: 'La cuenta es de otra moneda',
  tasa: 'Falta la tasa de esa moneda',
  persona: 'Falta a quién',
  respuesta: 'Contesta la pregunta',
};

const TIPOS: Borrador['tipo'][] = [
  'gasto',
  'ingreso',
  'devolucion',
  'transferencia',
  'pago_deuda',
  'me_deben',
  'le_debo',
];

const NOMBRE_TIPO: Record<Borrador['tipo'], string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  devolucion: 'Devolución',
  transferencia: 'Entre mis cuentas',
  pago_deuda: 'Pago de deuda',
  me_deben: 'Me deben',
  le_debo: 'Le debo',
};

export function ListaBorradores({
  borradores,
  cuentas,
  categorias,
  alCambiar,
}: {
  borradores: EnLista[];
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  alCambiar: (solicitud: string, c: Partial<Borrador>) => void;
}) {
  const t = useTema();
  const [abierto, setAbierto] = useState<string | null>(null);
  const cual = borradores.find((b) => b.solicitud === abierto);
  return (
    <>
      <Seccion>
        {borradores.map((b, i) => (
          <View key={b.solicitud}>
            {i > 0 ? <Divisor sangria={t.esp.lg} /> : null}
            <FilaBorrador
              b={b}
              cuentas={cuentas}
              categorias={categorias}
              alMarcar={() => alCambiar(b.solicitud, { incluido: !b.incluido })}
              alAbrir={() => setAbierto(b.solicitud)}
            />
            {b.pregunta ? <Pregunta b={b} alResponder={(c) => alCambiar(b.solicitud, c)} /> : null}
          </View>
        ))}
      </Seccion>
      {cual ? (
        <EditarBorrador
          key={cual.solicitud}
          b={cual}
          cuentas={cuentas}
          categorias={categorias}
          alCerrar={() => setAbierto(null)}
          alGuardar={(c) => {
            alCambiar(cual.solicitud, { ...c, incluido: true });
            setAbierto(null);
          }}
        />
      ) : null}
    </>
  );
}

/** Lo que se puede entender de dos formas se pregunta aquí mismo, sin abrir nada. */
function Pregunta({ b, alResponder }: { b: EnLista; alResponder: (c: Partial<Borrador>) => void }) {
  const t = useTema();
  return (
    <View
      style={{
        paddingLeft: 52,
        paddingRight: t.esp.lg,
        paddingBottom: t.esp.lg,
        gap: t.esp.sm,
      }}
    >
      <Texto rol="etiqueta">{b.pregunta!.texto}</Texto>
      <Chips
        etiqueta={b.pregunta!.texto}
        opciones={b.pregunta!.respuestas.map((r, i) => ({
          valor: String(i),
          etiqueta: r.etiqueta,
        }))}
        activos={[]}
        alCambiar={(i) => {
          hapticos.toque();
          alResponder(b.pregunta!.respuestas[Number(i)]!.cambio);
        }}
      />
    </View>
  );
}

function FilaBorrador({
  b,
  cuentas,
  categorias,
  alMarcar,
  alAbrir,
}: {
  b: EnLista;
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  alMarcar: () => void;
  alAbrir: () => void;
}) {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const { tasaDe } = useCambio();
  const cuenta = cuentas.find((c) => c.id === b.cuentaId);
  const otra = cuentas.find((c) => c.id === b.otraCuentaId);
  const categoria = categorias.find((c) => c.id === b.categoriaId);
  const doble = b.tipo === 'transferencia' || b.tipo === 'pago_deuda';
  const pendiente = b.incluido ? falta(b, cuentas, tasaDe) : null;
  const personas = entrePersonas(b.tipo);
  const icono = personas
    ? 'hand-coins'
    : doble
      ? b.tipo === 'pago_deuda'
        ? 'credit-card'
        : 'transfer'
      : (categoria?.icono ?? 'question');
  const nombre = personas
    ? `${NOMBRE_TIPO[b.tipo]}${b.persona ? `: ${b.persona}` : ''}`
    : b.descripcion || categoria?.nombre || NOMBRE_TIPO[b.tipo];
  const detalle = [
    personas
      ? cuenta
        ? b.tipo === 'me_deben'
          ? `Sale de ${corto(cuenta.nombre)}`
          : `Entra a ${corto(cuenta.nombre)}`
        : 'Solo la deuda'
      : b.tipo === 'devolucion'
        ? 'Devolución'
        : null,
    personas
      ? null
      : doble
        ? `${corto(cuenta?.nombre ?? 'Sin cuenta')} a ${corto(otra?.nombre ?? 'otra cuenta')}`
        : (categoria?.nombre ?? 'Sin categoría'),
    doble || personas ? null : (cuenta?.nombre ?? null),
    fechas.relativa(b.fecha, hoy),
  ]
    .filter(Boolean)
    .join(' · ');
  const monto = (
    <Monto
      valor={b.monto}
      moneda={b.moneda}
      rol="cuerpoFuerte"
      tipo={
        b.tipo === 'ingreso' || b.tipo === 'devolucion'
          ? 'entrada'
          : b.tipo === 'gasto'
            ? 'salida'
            : 'neutro'
      }
      estilo={b.incluido ? undefined : { opacity: 0.6 }}
    />
  );
  const telefono = v.clase === 'telefono';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        accessibilityRole="checkbox"
        aria-checked={b.incluido}
        accessibilityLabel={`Guardar ${nombre}`}
        onPress={() => {
          hapticos.toque();
          alMarcar();
        }}
        style={{
          width: 52,
          minHeight: 72,
          alignSelf: 'stretch',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: t.radio.sm,
            borderWidth: 2,
            borderColor: b.incluido ? t.c.primario : t.c.bordeFuerte,
            backgroundColor: b.incluido ? t.c.primario : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {b.incluido ? (
            <Icono nombre="check" tamano={16} color={t.c.sobrePrimario} peso="bold" />
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${nombre}, ${detalle}. Tocar para corregir`}
        onPress={alAbrir}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          {
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: t.esp.md,
            minHeight: 72,
            paddingRight: t.esp.lg,
            paddingVertical: t.esp.md,
          },
          pressed || hovered ? { backgroundColor: t.c.superficieAlt } : null,
        ]}
      >
        {telefono ? null : (
          <Icono nombre={icono} tamano={22} color={b.incluido ? t.c.primario : t.c.textoTenue} />
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: t.esp.md, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto lineas={2} tono={b.incluido ? 'normal' : 'suave'}>
                {nombre}
              </Texto>
            </View>
            {monto}
          </View>
          <Texto rol="nota" tono="suave">
            {detalle}
          </Texto>
          {(pendiente && pendiente !== 'respuesta') || b.repetido || b.dudoso ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xs }}>
              {pendiente && pendiente !== 'respuesta' ? (
                <Insignia etiqueta={NOMBRE_FALTA[pendiente]} tono="aviso" />
              ) : null}
              {b.repetido ? <Insignia etiqueta="Parece que ya está" tono="aviso" /> : null}
              {b.dudoso && (!pendiente || pendiente === 'respuesta') ? (
                <Insignia
                  etiqueta={b.factura ? 'Revisa el total' : 'Revisa el monto'}
                  tono="aviso"
                />
              ) : null}
            </View>
          ) : null}
          {b.error ? (
            <Texto rol="nota" tono="peligro">
              {b.error}
            </Texto>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

// ------------------------------------------------------------------ corregir uno

/** Al elegir con qué se pagó, la tarjeta de la factura queda conocida para la próxima. */
function aprendidos(antes: Borrador, ahora: Borrador): Borrador['numeros'] {
  const ultimos4 = ahora.factura?.pago?.ultimos4;
  return !ahora.numeros && ultimos4 && ahora.cuentaId !== antes.cuentaId
    ? { origen: ultimos4, destino: null, banco: null }
    : ahora.numeros;
}

function EditarBorrador({
  b,
  cuentas,
  categorias,
  alCerrar,
  alGuardar,
}: {
  b: EnLista;
  cuentas: readonly CuentaConSaldo[];
  categorias: readonly Categoria[];
  alCerrar: () => void;
  alGuardar: (c: Partial<Borrador>) => void;
}) {
  const { hoy } = useEspacio();
  const { tasaDe } = useCambio();
  // Quien abre Corregir decide aquí: la pregunta ya no hace falta.
  const [x, setX] = useState<Borrador>({ ...b, pregunta: null });
  const todosLosViajes = useViajes();
  const { ordenar } = useRecientes();
  const [monto, setMonto] = useState(b.monto === '0' ? '' : b.monto);
  const poner = (c: Partial<Borrador>) => setX((y) => ({ ...y, ...c }));

  const doble = x.tipo === 'transferencia' || x.tipo === 'pago_deuda';
  const personas = entrePersonas(x.tipo);
  const clase = tipoCategoria(x.tipo);
  const entra = x.tipo === 'ingreso' || x.tipo === 'devolucion' || x.tipo === 'le_debo';
  const vivas = cuentas.filter((c) => !c.archivada_en);
  const origenes = vivas.filter(
    (c) =>
      // Lo que alguien te paga sale de lo que esa persona te debía.
      (x.tipo === 'transferencia' && c.tipo === 'por_cobrar' && c.id === b.cuentaId) ||
      (['efectivo', 'banco', 'ahorro', 'tarjeta', 'inversion'].includes(c.tipo) &&
        !((x.tipo === 'ingreso' || x.tipo === 'le_debo') && c.tipo === 'tarjeta')),
  );
  const cuenta = vivas.find((c) => c.id === x.cuentaId);
  const destinos = vivas.filter(
    (c) =>
      c.id !== x.cuentaId &&
      (!cuenta || c.moneda === cuenta.moneda) &&
      (x.tipo === 'pago_deuda' ? esDeuda(c.tipo) : !esDeuda(c.tipo) && c.tipo !== 'bien'),
  );
  const lista = ordenar(
    categorias
      .filter(
        (c) => c.tipo === clase && !c.archivada_en && !c.padre_id && c.sistema !== 'sin_categoria',
      )
      .sort((a, c) => a.orden - c.orden),
  );
  const leido = leerEntrada(monto);
  const listo: Borrador = {
    ...x,
    monto: leido && aCentavos(leido) > 0n ? leido : '0',
    // Un pase va en la moneda de la cuenta; un gasto se queda en la que se escribió.
    moneda: doble || (personas && cuenta) ? (cuenta?.moneda ?? x.moneda) : x.moneda,
  };
  const pendiente = falta(listo, cuentas, tasaDe);
  const viajes = (todosLosViajes.data ?? []).filter(
    (v) => v.id === x.viajeId || (v.desde <= x.fecha && x.fecha <= v.hasta),
  );

  return (
    <Hoja
      visible
      alCerrar={alCerrar}
      titulo="Corregir"
      pie={
        <Boton
          etiqueta={pendiente ? NOMBRE_FALTA[pendiente] : 'Listo'}
          ancho
          tamano="lg"
          deshabilitado={!!pendiente}
          alPresionar={() => alGuardar({ ...listo, dudoso: false, numeros: aprendidos(b, listo) })}
        />
      }
    >
      {b.repetido ? (
        <Aviso tono="aviso" titulo="Parece que ya lo tienes">
          {`${corto(b.repetido.nombre || 'Un movimiento igual')}, ${fechas.relativa(b.repetido.fecha, hoy)}, por el mismo monto.`}
        </Aviso>
      ) : null}
      <DosCampos>
        <Desplegable
          etiqueta="Qué es"
          vacio="Elige qué es"
          opciones={TIPOS.map((valor) => ({ valor, titulo: NOMBRE_TIPO[valor] }))}
          valor={x.tipo}
          alElegir={(tipo) =>
            poner({
              tipo,
              categoriaId:
                tipoCategoria(tipo) !== null && tipoCategoria(tipo) === tipoCategoria(b.tipo)
                  ? b.categoriaId
                  : null,
              otraCuentaId: tipo === b.tipo ? b.otraCuentaId : null,
            })
          }
        />
        <CampoFecha
          etiqueta="Fecha"
          value={x.fecha}
          max={fechas.sumarDias(hoy, 365)}
          onChangeText={(fecha) =>
            poner({
              fecha,
              // El viaje es el de esa fecha.
              viajeId:
                todosLosViajes.data?.find((v) => v.desde <= fecha && fecha <= v.hasta)?.id ?? null,
            })
          }
        />
      </DosCampos>
      {personas ? (
        <Campo
          tipo="titulo"
          etiqueta={x.tipo === 'me_deben' ? 'Quién te debe' : 'A quién le debes'}
          obligatorio
          value={x.persona ?? ''}
          onChangeText={(persona) => poner({ persona })}
          maxLength={LARGO_NOMBRE}
          autoCapitalize="words"
        />
      ) : null}
      <Campo
        etiqueta="Monto"
        moneda={listo.moneda}
        obligatorio
        value={monto}
        onChangeText={setMonto}
        placeholder="0.00"
      />
      <Campo
        etiqueta="Descripción o comercio (opcional)"
        tipo="titulo"
        value={x.descripcion}
        onChangeText={(descripcion) => poner({ descripcion })}
        maxLength={80}
      />
      {cuenta && clase && b.moneda !== cuenta.moneda ? (
        <Segmentado
          etiqueta="Moneda del monto"
          ancho
          valor={x.moneda}
          opciones={[b.moneda, cuenta.moneda].map((m) => ({ valor: m, etiqueta: m }))}
          alCambiar={(moneda) => poner({ moneda })}
        />
      ) : null}
      <Desplegable
        etiqueta={entra ? 'Entra a' : 'Sale de'}
        vacio="Elige una cuenta"
        icono="wallet"
        opciones={listaCuentas(ordenar(origenes, entra ? 'entra' : 'sale'))}
        valor={x.cuentaId}
        alElegir={(cuentaId) => poner({ cuentaId })}
        quitar={
          personas
            ? { titulo: 'Ninguna cuenta', alQuitar: () => poner({ cuentaId: null }) }
            : undefined
        }
      />
      {doble ? (
        destinos.length === 0 ? (
          <Texto tono="suave">
            {x.tipo === 'pago_deuda'
              ? 'No tienes una tarjeta o un préstamo en esta moneda. Agrégalo en Cuentas.'
              : 'No tienes otra cuenta en esta moneda. Agrégala en Cuentas.'}
          </Texto>
        ) : (
          <Desplegable
            etiqueta={x.tipo === 'pago_deuda' ? 'Qué pagas' : 'Va a'}
            vacio={x.tipo === 'pago_deuda' ? 'Elige qué pagas' : 'Elige a dónde va'}
            icono={x.tipo === 'pago_deuda' ? 'credit-card' : 'wallet'}
            opciones={listaCuentas(ordenar(destinos, 'entra'))}
            valor={x.otraCuentaId}
            alElegir={(otraCuentaId) => poner({ otraCuentaId })}
          />
        )
      ) : personas ? null : (
        <Desplegable
          etiqueta="Categoría"
          vacio="Sin categoría"
          icono="tag"
          opciones={listaCategorias(lista)}
          valor={x.categoriaId}
          alElegir={(categoriaId) => poner({ categoriaId })}
          quitar={{ titulo: 'Sin categoría', alQuitar: () => poner({ categoriaId: null }) }}
        />
      )}
      {viajes.length > 0 && clase === 'gasto' ? (
        <Desplegable
          etiqueta="Viaje"
          vacio="Ningún viaje"
          icono="airplane"
          opciones={viajes.map((v) => ({ valor: v.id, titulo: v.nombre }))}
          valor={x.viajeId}
          alElegir={(viajeId) => poner({ viajeId })}
          quitar={{ titulo: 'Ningún viaje', alQuitar: () => poner({ viajeId: null }) }}
        />
      ) : null}
      {b.factura ? <DatosFactura b={b} /> : null}
    </Hoja>
  );
}

const PAGO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' } as const;
const COMO_SE_LEYO = (
  f: Factura,
): { tono: 'exito' | 'info' | 'aviso'; titulo: string; texto: string } =>
  f.dgii
    ? f.dgii.aceptada
      ? {
          tono: 'exito',
          titulo: 'Confirmada en la DGII',
          texto: 'El monto y el comprobante son los que la DGII tiene registrados.',
        }
      : {
          tono: 'aviso',
          titulo: `En la DGII aparece como ${f.dgii.estado.toLowerCase()}`,
          texto: 'Pide al comercio que te la corrija si la necesitas para tus impuestos.',
        }
    : f.deQr
      ? { tono: 'exito', titulo: 'Leída de su código QR', texto: 'El monto es el exacto.' }
      : f.seguro
        ? {
            tono: 'info',
            titulo: 'Leído de la foto',
            texto: f.ncf?.startsWith('E')
              ? 'Para confirmarla en la DGII, toma otra más cerca de su código QR.'
              : 'El total se lee claro.',
          }
        : {
            tono: 'aviso',
            titulo: 'Compara el total con tu papel',
            texto: 'No se ve del todo claro en la foto.',
          };

/** Lo demás que traía el papel: lo comprado y los datos del comprobante. */
function DatosFactura({ b }: { b: Borrador }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const [todos, setTodos] = useState(false);
  const f = b.factura!;
  const como = COMO_SE_LEYO(f);
  const dinero = (valor: string) => (
    <Monto valor={valor} moneda={f.moneda} rol="apoyo" tipo="neutro" />
  );
  const datos: [string, ReactNode][] = [
    ...(f.itbis ? [['ITBIS', dinero(f.itbis)] as [string, ReactNode]] : []),
    ...(f.propina ? [['Propina', dinero(f.propina)] as [string, ReactNode]] : []),
    ...(f.pago
      ? [
          [
            'Se pagó con',
            `${PAGO[f.pago.forma]}${f.pago.ultimos4 ? ` ${f.pago.ultimos4}` : ''}`,
          ] as [string, ReactNode],
        ]
      : []),
    ...(f.fecha ? [['Fecha del papel', fechas.corta(f.fecha, hoy)] as [string, ReactNode]] : []),
    ...(f.vence ? [['Vence', fechas.corta(f.vence, hoy)] as [string, ReactNode]] : []),
    ...(f.ncf ? [['Comprobante (NCF)', f.ncf] as [string, ReactNode]] : []),
    ...(f.rnc ? [['RNC', f.rnc] as [string, ReactNode]] : []),
  ];
  // Un botón para ver uno más ocupa lo mismo que ese uno.
  const largo = f.articulos.length > 6;
  const visibles = todos || !largo ? f.articulos : f.articulos.slice(0, 5);
  const renglon = (clave: string, izquierda: string, derecha: ReactNode) => (
    <View key={clave} style={{ flexDirection: 'row', gap: t.esp.md, alignItems: 'baseline' }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto rol="apoyo" tono="suave" lineas={2}>
          {izquierda}
        </Texto>
      </View>
      {typeof derecha === 'string' ? <Texto rol="apoyo">{derecha}</Texto> : derecha}
    </View>
  );
  return (
    <View style={{ gap: t.esp.md }}>
      <Aviso tono={como.tono} titulo={como.titulo}>
        {como.texto}
      </Aviso>
      {f.articulos.length > 0 || datos.length > 0 ? (
        <View
          style={{
            gap: t.esp.sm,
            padding: t.esp.lg,
            borderRadius: t.radio.md,
            backgroundColor: t.c.superficieAlt,
          }}
        >
          {f.articulos.length > 0 ? (
            <>
              <Texto rol="etiqueta" rolAccesible="header">
                {f.articulos.length === 1 ? 'Lo que trae' : `Lo que trae (${f.articulos.length})`}
              </Texto>
              {visibles.map((a, i) => renglon(`${i}`, nombreConcepto(a.nombre), dinero(a.monto)))}
              {largo ? (
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  etiqueta={todos ? 'Ver menos' : `Ver los ${f.articulos.length}`}
                  alPresionar={() => setTodos(!todos)}
                />
              ) : null}
            </>
          ) : null}
          {f.articulos.length > 0 && datos.length > 0 ? <Divisor /> : null}
          {datos.map(([nombre, valor]) => renglon(nombre, nombre, valor))}
        </View>
      ) : null}
    </View>
  );
}
