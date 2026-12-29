// Lo que se entendió, listo para revisar: se toca para corregir y se desmarca para dejar fuera.
import { aCentavos, fechas, leerEntrada } from '@koontar/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import type { Categoria, CuentaConSaldo } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  Campo,
  CampoFecha,
  Divisor,
  Insignia,
  Seccion,
  Segmentado,
  Texto,
} from '@/ui/componentes';
import { Monto, simbolo } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { useCambio } from '../ajustes/tasa';
import { Opcion } from '../importar/Entrada';
import { Pildoras } from '../importar/ListaLineas';
import { esDeuda } from '../importar/preparar';
import { ICONO_CUENTA } from '../importar/ResumenEstado';

import { falta, type Borrador, type FaltaBorrador } from './borrador';

export type EnLista = Borrador & { error?: string | null };

const NOMBRE_FALTA: Record<FaltaBorrador, string> = {
  monto: 'Falta el monto',
  cuenta: 'Elige la cuenta',
  otra: 'Elige la otra cuenta',
  moneda: 'La cuenta es de otra moneda',
};

const NOMBRE_TIPO: Record<Borrador['tipo'], string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  transferencia: 'Entre mis cuentas',
  pago_deuda: 'Pago de deuda',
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
  const icono = doble
    ? b.tipo === 'pago_deuda'
      ? 'credit-card'
      : 'transfer'
    : (categoria?.icono ?? 'question');
  const nombre = b.descripcion || categoria?.nombre || NOMBRE_TIPO[b.tipo];
  const detalle = [
    doble
      ? `${cuenta?.nombre ?? 'Sin cuenta'} a ${otra?.nombre ?? 'otra cuenta'}`
      : (categoria?.nombre ?? 'Sin categoría'),
    doble ? null : (cuenta?.nombre ?? null),
    fechas.relativa(b.fecha, hoy),
  ]
    .filter(Boolean)
    .join(' · ');
  const monto = (
    <Monto
      valor={b.monto}
      moneda={b.moneda}
      rol="cuerpoFuerte"
      tipo={b.tipo === 'ingreso' ? 'entrada' : b.tipo === 'gasto' ? 'salida' : 'neutro'}
      estilo={b.incluido ? undefined : { opacity: 0.6 }}
    />
  );
  const telefono = v.clase === 'telefono';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: b.incluido }}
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
              <Texto rol="cuerpoFuerte" lineas={2} tono={b.incluido ? 'normal' : 'suave'}>
                {nombre}
              </Texto>
            </View>
            {monto}
          </View>
          <Texto rol="nota" tono="suave">
            {detalle}
          </Texto>
          {pendiente || b.repetido || b.error || (b.factura && !b.factura.seguro) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xs }}>
              {pendiente ? <Insignia etiqueta={NOMBRE_FALTA[pendiente]} tono="aviso" /> : null}
              {b.repetido ? <Insignia etiqueta="Parece que ya está" tono="aviso" /> : null}
              {b.factura && !b.factura.seguro && !pendiente ? (
                <Insignia etiqueta="Revisa el total" tono="aviso" />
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
  const t = useTema();
  const { hoy } = useEspacio();
  const { tasaDe } = useCambio();
  const [x, setX] = useState<Borrador>(b);
  const [monto, setMonto] = useState(b.monto === '0' ? '' : b.monto);
  const poner = (c: Partial<Borrador>) => setX((y) => ({ ...y, ...c }));

  const doble = x.tipo === 'transferencia' || x.tipo === 'pago_deuda';
  const vivas = cuentas.filter((c) => !c.archivada_en);
  const origenes = vivas.filter(
    (c) =>
      ['efectivo', 'banco', 'ahorro', 'tarjeta', 'inversion'].includes(c.tipo) &&
      !(x.tipo === 'ingreso' && c.tipo === 'tarjeta'),
  );
  const cuenta = vivas.find((c) => c.id === x.cuentaId);
  const destinos = vivas.filter(
    (c) =>
      c.id !== x.cuentaId &&
      (!cuenta || c.moneda === cuenta.moneda) &&
      (x.tipo === 'pago_deuda' ? esDeuda(c.tipo) : !esDeuda(c.tipo) && c.tipo !== 'bien'),
  );
  const lista = categorias
    .filter(
      (c) => c.tipo === x.tipo && !c.archivada_en && !c.padre_id && c.sistema !== 'sin_categoria',
    )
    .sort((a, c) => a.orden - c.orden);
  const leido = leerEntrada(monto);
  const listo: Borrador = {
    ...x,
    monto: leido && aCentavos(leido) > 0n ? leido : '0',
    // Un pase va en la moneda de la cuenta; un gasto se queda en la que se escribió.
    moneda: doble ? (cuenta?.moneda ?? x.moneda) : x.moneda,
  };
  const pendiente = falta(listo, cuentas, tasaDe);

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
          alPresionar={() => alGuardar(listo)}
        />
      }
    >
      {b.repetido ? (
        <Aviso tono="aviso" titulo="Parece que ya lo tienes">
          {`${b.repetido.nombre || 'Un movimiento igual'}, ${fechas.relativa(b.repetido.fecha, hoy)}, por el mismo monto.`}
        </Aviso>
      ) : null}
      <Segmentado
        etiqueta="Qué es"
        ancho
        valor={x.tipo}
        opciones={[
          { valor: 'gasto', etiqueta: 'Gasto' },
          { valor: 'ingreso', etiqueta: 'Ingreso' },
          { valor: 'transferencia', etiqueta: 'Pase' },
          { valor: 'pago_deuda', etiqueta: 'Deuda' },
        ]}
        alCambiar={(tipo) =>
          poner({
            tipo,
            categoriaId: tipo === b.tipo ? b.categoriaId : null,
            otraCuentaId: tipo === b.tipo ? b.otraCuentaId : null,
          })
        }
      />
      <Campo
        etiqueta="Monto"
        moneda={listo.moneda}
        obligatorio
        value={monto}
        onChangeText={setMonto}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="0.00"
      />
      <Campo
        etiqueta="Descripción o comercio (opcional)"
        value={x.descripcion}
        onChangeText={(descripcion) => poner({ descripcion })}
        maxLength={80}
      />
      <Seccion titulo={x.tipo === 'ingreso' ? 'Entra a' : 'Sale de'} sinCaja>
        <Pildoras
          etiqueta={x.tipo === 'ingreso' ? 'Cuenta donde entra' : 'Cuenta de donde sale'}
          opciones={origenes.map((c) => ({
            valor: c.id,
            etiqueta: c.nombre,
            icono: ICONO_CUENTA[c.tipo],
          }))}
          activos={x.cuentaId ? [x.cuentaId] : []}
          alCambiar={(cuentaId) => poner({ cuentaId })}
        />
      </Seccion>
      {doble ? (
        <Seccion titulo={x.tipo === 'pago_deuda' ? 'Qué pagas' : 'Va a'} sinCaja>
          {destinos.length === 0 ? (
            <Texto tono="suave">
              {x.tipo === 'pago_deuda'
                ? 'No tienes una tarjeta o un préstamo en esta moneda. Agrégalo en Patrimonio.'
                : 'No tienes otra cuenta en esta moneda. Agrégala en Patrimonio.'}
            </Texto>
          ) : (
            <View style={{ gap: t.esp.sm }}>
              {destinos.map((c) => (
                <Opcion
                  key={c.id}
                  titulo={c.nombre}
                  icono={ICONO_CUENTA[c.tipo]}
                  activa={x.otraCuentaId === c.id}
                  alPresionar={() => poner({ otraCuentaId: c.id })}
                />
              ))}
            </View>
          )}
        </Seccion>
      ) : (
        <Seccion titulo="Categoría" sinCaja>
          <Pildoras
            etiqueta="Categoría"
            opciones={lista.map((c) => ({
              valor: c.id,
              etiqueta: c.nombre,
              icono: c.icono as NombreIcono,
            }))}
            activos={x.categoriaId ? [x.categoriaId] : []}
            alCambiar={(id) => poner({ categoriaId: x.categoriaId === id ? null : id })}
          />
        </Seccion>
      )}
      <CampoFecha
        etiqueta="Fecha"
        value={x.fecha}
        max={fechas.sumarDias(hoy, 365)}
        onChangeText={(fecha) => poner({ fecha })}
      />
      {b.factura ? <DatosFactura b={b} /> : null}
    </Hoja>
  );
}

function DatosFactura({ b }: { b: Borrador }) {
  const f = b.factura!;
  const partes = [
    f.ncf ? `NCF ${f.ncf}` : null,
    f.rnc ? `RNC ${f.rnc}` : null,
    f.itbis ? `ITBIS ${simbolo(f.moneda)} ${f.itbis}` : null,
  ].filter(Boolean);
  return (
    <Aviso
      tono={f.seguro ? 'exito' : 'info'}
      titulo={f.deQr ? 'Leída del código de la DGII' : 'Leída de la factura'}
    >
      {[
        partes.length > 0 ? `${partes.join(', ')}.` : null,
        f.seguro ? null : 'Compara el total con tu factura antes de guardar.',
      ]
        .filter(Boolean)
        .join(' ')}
    </Aviso>
  );
}
