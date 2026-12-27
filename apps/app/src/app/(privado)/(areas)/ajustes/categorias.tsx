// Categorías: ver, crear, renombrar, cambiar el ícono y archivar (con Deshacer). Las de
// sistema (Intereses, Sin categoría) no se cambian. La vista completa muestra el grupo del
// presupuesto y las archivadas, que se pueden restaurar.
import { aMensaje } from '@koontar/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { validarNombre } from '@/features/ajustes/logica';
import { escribir, useAccion, useCategorias } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { supabase } from '@/lib/supabase';
import type { Categoria } from '@/lib/tipos';
import {
  Boton,
  Campo,
  Divisor,
  Esqueleto,
  Fila,
  Insignia,
  MensajeError,
  Seccion,
  Segmentado,
  Texto,
} from '@/ui/componentes';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { ICONOS_CATEGORIA, Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Tipo = Categoria['tipo'];
type Grupo = NonNullable<Categoria['grupo']>;
type Borrador = {
  id: string | null;
  nombre: string;
  icono: string;
  tipo: Tipo;
  grupo: Grupo | null;
  sistema: boolean;
};

const GRUPOS: readonly { valor: Grupo; etiqueta: string }[] = [
  { valor: 'fijo', etiqueta: 'Pago fijo' },
  { valor: 'flexible', etiqueta: 'Del día a día' },
  { valor: 'ahorro', etiqueta: 'Ahorro' },
];
const NOMBRE_GRUPO: Record<Grupo, string> = {
  fijo: 'Pago fijo',
  flexible: 'Del día a día',
  ahorro: 'Ahorro',
};

export default function Categorias() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, completa } = useEspacio();
  const q = useCategorias();
  const [tipo, setTipo] = useState<Tipo>('gasto');
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [error, setError] = useState<string | null>(null);

  const guardar = useAccion(async (b: Borrador) => {
    const nombre = b.nombre.trim();
    if (b.id) {
      const cambio: Partial<Categoria> = { icono: b.icono };
      if (!b.sistema) {
        cambio.nombre = nombre;
        if (b.tipo === 'gasto') cambio.grupo = b.grupo;
      }
      await escribir(supabase.from('categorias').update(cambio).eq('id', b.id));
    } else {
      await escribir(
        supabase.from('categorias').insert({
          espacio_id: espacio.id,
          nombre,
          icono: b.icono,
          tipo: b.tipo,
          grupo: b.tipo === 'gasto' ? (b.grupo ?? 'flexible') : null,
        }),
      );
    }
  });
  const archivar = useAccion(async ({ id, archivada }: { id: string; archivada: boolean }) => {
    await escribir(
      supabase
        .from('categorias')
        .update({ archivada_en: archivada ? new Date().toISOString() : null })
        .eq('id', id),
    );
  });

  const abrirNueva = () => {
    setError(null);
    setBorrador({
      id: null,
      nombre: '',
      icono: 'tag',
      tipo,
      grupo: tipo === 'gasto' ? 'flexible' : null,
      sistema: false,
    });
  };
  const abrir = (c: Categoria) => {
    setError(null);
    setBorrador({
      id: c.id,
      nombre: c.nombre,
      icono: c.icono,
      tipo: c.tipo,
      grupo: c.grupo,
      sistema: !!c.sistema,
    });
  };

  const enviar = () => {
    if (!borrador) return;
    const e = validarNombre(borrador.nombre, 40);
    if (e && !borrador.sistema) {
      setError(e);
      return;
    }
    guardar.mutate(borrador, {
      onSuccess: () => {
        emergente(borrador.id ? 'Categoría guardada' : 'Categoría creada');
        setBorrador(null);
      },
      onError: (x) => setError(aMensaje(x)),
    });
  };

  const hacerArchivar = (c: { id: string; nombre: string }) => {
    archivar.mutate(
      { id: c.id, archivada: true },
      {
        onSuccess: () => {
          setBorrador(null);
          emergente(`Archivaste ${c.nombre}`, {
            deshacer: () =>
              archivar.mutate(
                { id: c.id, archivada: false },
                { onError: (x) => emergente(aMensaje(x), { error: true }) },
              ),
          });
        },
        onError: (x) => setError(aMensaje(x)),
      },
    );
  };

  const restaurar = (c: Categoria) =>
    archivar.mutate(
      { id: c.id, archivada: false },
      {
        onSuccess: () => emergente(`Restauraste ${c.nombre}`),
        onError: (x) => emergente(aMensaje(x), { error: true }),
      },
    );

  const cabecera = (
    <Cabecera
      titulo="Categorías"
      subtitulo="Cómo agrupas tus gastos e ingresos"
      volver
      acciones={
        v.amplia ? (
          <Boton tamano="sm" icono="plus" etiqueta="Nueva categoría" alPresionar={abrirNueva} />
        ) : undefined
      }
    />
  );

  if (q.isPending) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <Esqueleto alto={44} />
        <Esqueleto alto={360} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );
  }

  const delTipo = q.data.filter((c) => c.tipo === tipo);
  const activas = delTipo.filter((c) => !c.archivada_en);
  const archivadas = delTipo.filter((c) => c.archivada_en);
  const principales = activas.filter((c) => !c.padre_id);
  const hijas = (id: string) => activas.filter((c) => c.padre_id === id);
  const nombrePorId = new Map(q.data.map((c) => [c.id, c.nombre]));

  const fila = (c: Categoria, sangria = false) => (
    <Fila
      key={c.id}
      icono={c.icono}
      titulo={c.nombre}
      subtitulo={
        sangria
          ? `Dentro de ${nombrePorId.get(c.padre_id ?? '') ?? 'otra categoría'}`
          : c.sistema
            ? 'Del sistema: solo puedes cambiar su ícono.'
            : completa && c.grupo
              ? NOMBRE_GRUPO[c.grupo]
              : undefined
      }
      fin={c.sistema ? <Insignia etiqueta="Sistema" /> : undefined}
      alPresionar={() => abrir(c)}
      etiquetaAccesible={`Editar ${c.nombre}`}
    />
  );

  return (
    <Pantalla
      ancho="lectura"
      alRefrescar={() => void q.refetch()}
      refrescando={q.isRefetching}
      pie={
        !v.amplia ? (
          <Boton icono="plus" etiqueta="Nueva categoría" ancho alPresionar={abrirNueva} />
        ) : undefined
      }
    >
      {cabecera}
      <Segmentado
        etiqueta="Tipo de categoría"
        ancho
        valor={tipo}
        alCambiar={setTipo}
        opciones={[
          { valor: 'gasto', etiqueta: 'Gastos', icono: 'arrow-up' },
          { valor: 'ingreso', etiqueta: 'Ingresos', icono: 'arrow-down' },
        ]}
      />
      {principales.length === 0 ? (
        <EstadoVacio
          icono="tag"
          titulo={
            tipo === 'gasto' ? 'No tienes categorías de gasto' : 'No tienes categorías de ingreso'
          }
          texto="Crea una para clasificar tus movimientos."
          accion={{ etiqueta: 'Nueva categoría', icono: 'plus', alPresionar: abrirNueva }}
        />
      ) : (
        <Seccion titulo={`${activas.length} ${activas.length === 1 ? 'categoría' : 'categorías'}`}>
          {principales.map((c, k) => (
            <View key={c.id}>
              {k > 0 ? <Divisor sangria={52} /> : null}
              {fila(c)}
              {hijas(c.id).map((h) => (
                <View key={h.id} style={{ paddingLeft: t.esp.xl }}>
                  {fila(h, true)}
                </View>
              ))}
            </View>
          ))}
        </Seccion>
      )}
      {completa && archivadas.length > 0 ? (
        <Seccion
          titulo="Archivadas"
          pie="Las categorías archivadas no aparecen al registrar, pero sus movimientos se conservan."
        >
          {archivadas.map((c) => (
            <Fila
              key={c.id}
              icono={c.icono}
              titulo={c.nombre}
              fin={
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  etiqueta="Restaurar"
                  etiquetaAccesible={`Restaurar ${c.nombre}`}
                  alPresionar={() => restaurar(c)}
                />
              }
            />
          ))}
        </Seccion>
      ) : null}

      <Hoja
        visible={!!borrador}
        alCerrar={() => setBorrador(null)}
        titulo={
          borrador?.id
            ? borrador.sistema
              ? 'Cambiar ícono'
              : 'Editar categoría'
            : 'Nueva categoría'
        }
        pie={
          borrador ? (
            <View style={{ gap: t.esp.sm }}>
              <Boton
                etiqueta={borrador.id ? 'Guardar' : 'Crear categoría'}
                icono="check"
                ancho
                cargando={guardar.isPending}
                alPresionar={enviar}
              />
              {borrador.id && !borrador.sistema ? (
                <Boton
                  variante="fantasma"
                  icono="archive"
                  etiqueta="Archivar categoría"
                  ancho
                  cargando={archivar.isPending}
                  alPresionar={() => hacerArchivar({ id: borrador.id!, nombre: borrador.nombre })}
                />
              ) : null}
            </View>
          ) : undefined
        }
      >
        {borrador ? (
          <>
            {!borrador.id ? (
              <Segmentado
                etiqueta="Tipo"
                ancho
                valor={borrador.tipo}
                alCambiar={(x) =>
                  setBorrador({ ...borrador, tipo: x, grupo: x === 'gasto' ? 'flexible' : null })
                }
                opciones={[
                  { valor: 'gasto', etiqueta: 'Gasto' },
                  { valor: 'ingreso', etiqueta: 'Ingreso' },
                ]}
              />
            ) : null}
            {borrador.sistema ? (
              <Texto tono="suave">{`${borrador.nombre} es una categoría del sistema: Koontar la usa para cuentas automáticas, así que su nombre no se cambia ni se archiva.`}</Texto>
            ) : (
              <Campo
                etiqueta="Nombre"
                value={borrador.nombre}
                onChangeText={(x) => setBorrador({ ...borrador, nombre: x })}
                maxLength={40}
                autoFocus={!borrador.id}
                placeholder={
                  borrador.tipo === 'gasto'
                    ? 'Por ejemplo: Gimnasio'
                    : 'Por ejemplo: Alquiler que cobro'
                }
              />
            )}
            {borrador.tipo === 'gasto' && !borrador.sistema ? (
              <View style={{ gap: t.esp.sm }}>
                <Texto rol="etiqueta" tono="suave">
                  Tipo de gasto
                </Texto>
                <Segmentado
                  etiqueta="Tipo de gasto"
                  ancho
                  valor={borrador.grupo ?? 'flexible'}
                  alCambiar={(x) => setBorrador({ ...borrador, grupo: x })}
                  opciones={GRUPOS}
                />
                <Texto rol="nota" tono="tenue">
                  Los pagos fijos se repiten cada mes con el mismo monto; los del día a día cambian.
                </Texto>
              </View>
            ) : null}
            <View style={{ gap: t.esp.sm }}>
              <Texto rol="etiqueta" tono="suave">
                Ícono
              </Texto>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Ícono de la categoría"
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xs }}
              >
                {ICONOS_CATEGORIA.map((i) => (
                  <OpcionIcono
                    key={i}
                    icono={i}
                    activo={borrador.icono === i}
                    alElegir={() => setBorrador({ ...borrador, icono: i })}
                  />
                ))}
              </View>
            </View>
            <MensajeError>{error}</MensajeError>
          </>
        ) : null}
      </Hoja>
    </Pantalla>
  );
}

function OpcionIcono({
  icono,
  activo,
  alElegir,
}: {
  icono: NombreIcono;
  activo: boolean;
  alElegir: () => void;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: activo }}
      accessibilityLabel={`Ícono ${icono.replace(/-/g, ' ')}`}
      onPress={() => {
        hapticos.toque();
        alElegir();
      }}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: t.radio.md,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: activo ? 2 : 1,
        borderColor: activo ? t.c.primario : t.c.borde,
        backgroundColor: activo ? t.c.primarioSuave : t.c.superficie,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icono
        nombre={icono}
        tamano={22}
        color={activo ? t.c.primario : t.c.textoSuave}
        peso={activo ? 'bold' : 'regular'}
      />
    </Pressable>
  );
}
