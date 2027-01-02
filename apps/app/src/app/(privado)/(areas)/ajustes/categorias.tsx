// Categorías: ver, crear, renombrar, cambiar el ícono y archivar (con Deshacer). Las de
// sistema (Intereses, Sin categoría) no se cambian. La vista completa muestra el grupo del
// presupuesto y las archivadas, que se pueden restaurar.
import { aMensaje } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import { porPaginaDe } from '@/lib/paginas';
import { CuadriculaIconos } from '@/ui/cuadricula';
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
  Etiqueta,
} from '@/ui/componentes';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { ListaPaginas } from '@/ui/paginas';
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
const TITULO_GRUPO: Record<Grupo, string> = {
  fijo: 'Pagos fijos',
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
          emergente(`Archivaste ${corto(c.nombre)}`, {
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
        onSuccess: () => emergente(`Restauraste ${corto(c.nombre)}`),
        onError: (x) => emergente(aMensaje(x), { error: true }),
      },
    );

  const cabecera = (
    <Cabecera
      titulo="Categorías"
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
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <Esqueleto alto={44} />
        <Esqueleto alto={360} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.isError) {
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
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
  // El grupo va una vez, de título, y no repetido en cada fila.
  const partes = (
    completa && tipo === 'gasto'
      ? [
          ...(['flexible', 'fijo', 'ahorro'] as const).map((g) => ({
            titulo: TITULO_GRUPO[g],
            lista: principales.filter((c) => !c.sistema && c.grupo === g),
          })),
          { titulo: 'Otras', lista: principales.filter((c) => c.sistema || !c.grupo) },
        ]
      : [
          {
            titulo: `${activas.length} ${activas.length === 1 ? 'categoría' : 'categorías'}`,
            lista: principales,
          },
        ]
  ).filter((p) => p.lista.length > 0);
  const nombrePorId = new Map(q.data.map((c) => [c.id, c.nombre]));

  const fila = (c: Categoria, sangria = false) => (
    <Fila
      key={c.id}
      icono={c.icono}
      titulo={c.nombre}
      subtitulo={
        sangria
          ? `Dentro de ${corto(nombrePorId.get(c.padre_id ?? '') ?? 'otra categoría')}`
          : c.sistema
            ? 'Del sistema'
            : undefined
      }
      fin={c.sistema ? <Insignia etiqueta="Sistema" /> : undefined}
      alPresionar={() => abrir(c)}
      etiquetaAccesible={`Editar ${corto(c.nombre)}`}
    />
  );

  const filas = (lista: readonly Categoria[]) =>
    lista.map((c, k) => (
      <View key={c.id}>
        {k > 0 ? <Divisor sangria={70} /> : null}
        {fila(c)}
        {hijas(c.id).map((h) => (
          <View key={h.id} style={{ paddingLeft: t.esp.xl }}>
            {fila(h, true)}
          </View>
        ))}
      </View>
    ));

  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'lectura'}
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

          accion={{ etiqueta: 'Nueva categoría', icono: 'plus', alPresionar: abrirNueva }}
        />
      ) : (
        partes.map(({ titulo, lista }) => (
          <Seccion key={titulo} titulo={titulo}>
            <ListaPaginas
              items={lista}
              // Las que trae Koontar se ven todas; las páginas llegan cuando agregas muchas.
              porPagina={porPaginaDe(lista.length, 32)}
              que="categorías"
              juntos={(suyas) =>
                v.grande && suyas.length > 6 ? (
                  // En PC, una lista larga va en dos columnas y se lee de arriba abajo.
                  <View style={{ flexDirection: 'row', gap: t.esp.lg }}>
                    {[
                      suyas.slice(0, Math.ceil(suyas.length / 2)),
                      suyas.slice(Math.ceil(suyas.length / 2)),
                    ].map((mitad, c) => (
                      <View key={c} style={{ flex: 1, minWidth: 0 }}>
                        {filas(mitad)}
                      </View>
                    ))}
                  </View>
                ) : (
                  filas(suyas)
                )
              }
            />
          </Seccion>
        ))
      )}
      {completa && archivadas.length > 0 ? (
        <Seccion titulo="Archivadas" pie="No aparecen al registrar.">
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
                  etiquetaAccesible={`Restaurar ${corto(c.nombre)}`}
                  alPresionar={() => restaurar(c)}
                />
              }
            />
          ))}
        </Seccion>
      ) : null}

      <Hoja
        corta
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
              <Texto tono="suave">{`${corto(borrador.nombre)} es del sistema: solo cambia su ícono.`}</Texto>
            ) : (
              <Campo
                etiqueta="Nombre"
                tipo="titulo"
                obligatorio
                value={borrador.nombre}
                onChangeText={(x) => setBorrador({ ...borrador, nombre: x })}
                maxLength={LARGO_NOMBRE}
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
                <Etiqueta guia={GUIAS.tipoGasto}>Tipo de gasto</Etiqueta>
                <Segmentado
                  etiqueta="Tipo de gasto"
                  ancho
                  valor={borrador.grupo ?? 'flexible'}
                  alCambiar={(x) => setBorrador({ ...borrador, grupo: x })}
                  opciones={GRUPOS}
                />
              </View>
            ) : null}
            <CuadriculaIconos
              titulo="Ícono"
              // El de una categoría nueva sale de primero: abre en la primera página.
              primero={['tag']}
              etiqueta="Ícono de la categoría"
              valor={borrador.icono}
              alCambiar={(x) => setBorrador({ ...borrador, icono: x })}
            />
            <MensajeError>{error}</MensajeError>
          </>
        ) : null}
      </Hoja>
    </Pantalla>
  );
}
