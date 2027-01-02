// El comienzo: elegir archivos (o soltarlos), pegar texto, ver qué bancos se leen y qué se
// importó antes. Y, ya con archivos, cómo va cada uno y su clave si la pide.
import { aMensaje, fechas } from '@koontar/core';
import { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { corto } from '@/lib/nombres';
import { Aparece } from '@/ui/movimiento';
import { GUIAS } from '@/features/ayuda/guias';
import type { Columnas, FormatoFecha } from '@/features/movimientos/csv';
import { useEspacio } from '@/lib/espacio';
import type { CuentaConSaldo } from '@/lib/tipos';
import {
  Aviso,
  Barra,
  Boton,
  BotonIcono,
  Campo,
  Divisor,
  Enlace,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Hoja, useEmergente } from '@/ui/estructura';
import { MARCA_COLA_SIEMPRE, MARCA_CRECE, useCrece } from '@/ui/crece';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { elegirArchivos, type ArchivoElegido } from './archivos';
import { useDeshacer, type Importacion } from './datos';
import { ElegirColumnas, estadoConColumnas, useNombresDeColumnas } from './ElegirColumnas';
import { LEE_PDF } from './entorno';
import { BANCOS, type Banco } from './lectura/bancos';
import type { Avance } from './lectura/leer';
import { tieneCasillas } from './lectura/pegado';
import type { Estado, MotivoFallo } from './lectura/tipos';
import { COMO_BAJAR, FALLOS, GRUPOS_DE_BANCOS, QUE_LEE } from './textos';
import type { ArchivoEnLista } from './usarImportador';

export function ZonaArchivos({
  encima,
  alElegir,
  alPegar,
}: {
  encima: boolean;
  alElegir: (a: ArchivoElegido[]) => void;
  alPegar: () => void;
}) {
  const t = useTema();
  const v = useVentana();
  const crece = useCrece();
  const elegir = () => void elegirArchivos().then((a) => a.length > 0 && alElegir(a));
  return (
    <View
      {...(crece ? MARCA_CRECE : null)}
      style={{ gap: crece ? 0 : t.esp.md, flexGrow: crece ? 1 : 0 }}
    >
      <View
        style={{
          flexGrow: crece ? 1 : 0,
          justifyContent: 'center',
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: encima ? t.c.primario : t.c.borde,
          backgroundColor: encima ? t.c.primarioSuave : t.c.superficie,
          borderRadius: t.radio.xl,
          paddingHorizontal: t.esp.xl,
          paddingVertical: v.grande ? t.esp.enorme : t.esp.xxl,
          alignItems: 'center',
          gap: t.esp.lg,
        }}
      >
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: t.radio.xl,
            backgroundColor: encima ? t.c.superficie : t.c.primarioSuave,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="file-text" tamano={32} color={t.c.primario} />
        </View>
        <View style={{ gap: t.esp.xs, alignItems: 'center', maxWidth: 420 }}>
          <Texto rol="subtitulo" alinear="center" rolAccesible="header">
            {encima ? 'Suéltalos aquí' : 'Elige tu estado de cuenta'}
          </Texto>
          <Texto tono="suave" alinear="center">
            {LEE_PDF
              ? 'PDF, Excel, CSV o foto. Uno o varios.'
              : 'Excel, CSV u OFX. Los PDF, en la web.'}
          </Texto>
        </View>
        <View style={v.amplia ? undefined : { alignSelf: 'stretch' }}>
          <Boton etiqueta="Elegir archivos" icono="upload" tamano="lg" ancho alPresionar={elegir} />
        </View>
        {Platform.OS === 'web' && v.grande ? (
          <Texto rol="nota" tono="tenue">
            o arrástralos hasta aquí
          </Texto>
        ) : null}
      </View>
      <View
        {...(crece ? MARCA_COLA_SIEMPRE : null)}
        style={{ gap: t.esp.md, paddingTop: crece ? t.esp.md : 0 }}
      >
        <View style={{ flexDirection: 'row', gap: t.esp.sm, alignItems: 'flex-start' }}>
          <Icono nombre="lock" tamano={18} color={t.c.textoSuave} />
          <View style={{ flex: 1 }}>
            <Texto rol="nota" tono="suave">
              Se lee en tu equipo. El archivo y su clave no se envían.
            </Texto>
          </View>
        </View>
        <Enlace
          etiqueta="Pegar texto en vez de un archivo"
          icono="clipboard"
          alPresionar={alPegar}
        />
      </View>
    </View>
  );
}

export function PegarTexto({
  visible,
  inicial,
  alCerrar,
  alLeer,
  alLeido,
}: {
  visible: boolean;
  /** Texto de un archivo que no se entendió, para elegir sus columnas a mano. */
  inicial: string | null;
  alCerrar: () => void;
  /** Devuelve el motivo si no se pudo leer. */
  alLeer: (texto: string) => MotivoFallo | null;
  alLeido: (estado: Estado) => void;
}) {
  const t = useTema();
  const [texto, setTexto] = useState(inicial ?? '');
  const [fallo, setFallo] = useState(inicial !== null);
  const { nombres, ...detectado } = useNombresDeColumnas(fallo ? texto : '');
  const [columnas, setColumnas] = useState<Columnas | null>(null);
  const [formato, setFormato] = useState<FormatoFecha | null>(null);
  const cols = columnas ?? detectado.columnas;
  const aMano = useMemo(
    () => (fallo && cols ? estadoConColumnas(texto, cols, formato ?? detectado.formato) : null),
    [fallo, texto, cols, formato, detectado.formato],
  );
  const cerrar = () => {
    setTexto('');
    setFallo(false);
    setColumnas(null);
    alCerrar();
  };
  return (
    <Hoja
      visible={visible}
      alCerrar={cerrar}
      titulo={inicial === null ? 'Pegar movimientos' : 'Elegir las columnas'}
      pie={
        <Boton
          etiqueta={
            !fallo
              ? 'Leer'
              : aMano
                ? `Usar ${aMano.lineas.length === 1 ? '1 movimiento' : `${aMano.lineas.length} movimientos`}`
                : 'Elige las columnas'
          }
          ancho
          tamano="lg"
          deshabilitado={!texto.trim() || (fallo && !aMano)}
          alPresionar={() => {
            if (aMano) {
              alLeido(aMano);
              cerrar();
            } else if (alLeer(texto)) setFallo(true);
            else cerrar();
          }}
        />
      }
    >
      {inicial === null ? (
        <Campo
          etiqueta="Texto copiado de tu banco"
          ayuda="De la web, del PDF o de la app: con fecha, descripción y monto."
          value={texto}
          onChangeText={(x) => {
            setTexto(x);
            setFallo(false);
            setColumnas(null);
          }}
          multiline
          autoCorrect={false}
          autoCapitalize="none"
          textAlignVertical="top"
          style={[t.texto('nota'), { minHeight: 200, color: t.c.texto }]}
        />
      ) : null}
      {fallo ? (
        nombres.length > 1 && tieneCasillas(texto) ? (
          <>
            <Aviso tono="aviso" titulo="No reconocimos las columnas">
              Dinos cuál es la fecha y cuál el monto.
            </Aviso>
            <ElegirColumnas
              nombres={nombres}
              actual={cols}
              formato={formato ?? detectado.formato}
              alCambiar={setColumnas}
              alCambiarFormato={setFormato}
            />
          </>
        ) : (
          <Aviso tono="aviso" titulo="No encontramos movimientos">
            Copia desde el primero hasta el último. Si la tabla tiene pesos y dólares, sube el
            archivo.
          </Aviso>
        )
      ) : null}
    </Hoja>
  );
}

// ------------------------------------------------------------------ archivos en curso

function textoDeAvance(a: Avance): string {
  if (a.paso === 'abriendo') return 'Abriendo el archivo';
  if (a.paso === 'leyendo') return `Leyendo página ${Math.min(a.hecho + 1, a.total)} de ${a.total}`;
  return a.total > 1
    ? `Reconociendo la página ${Math.min(Math.floor(a.hecho) + 1, a.total)} de ${a.total}`
    : 'Reconociendo las letras de la imagen';
}

export function ListaArchivos({
  archivos,
  alAgregar,
  alQuitar,
  alAbrir,
  alElegirColumnas,
}: {
  archivos: ArchivoEnLista[];
  alAgregar: (a: ArchivoElegido[]) => void;
  alQuitar: (id: number) => void;
  alAbrir: (id: number, nombre: string, clave: string) => void;
  /** Para textos y CSV que no se entendieron. */
  alElegirColumnas: (id: number) => void;
}) {
  const t = useTema();
  return (
    <Seccion
      titulo={archivos.length === 1 ? 'Tu archivo' : `Tus ${archivos.length} archivos`}
      accion={{
        etiqueta: 'Agregar otro',
        alPresionar: () => void elegirArchivos().then((a) => a.length > 0 && alAgregar(a)),
      }}
    >
      {archivos.map((a, k) => (
        <View key={a.id}>
          {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
          <ArchivoFila
            a={a}
            alQuitar={() => alQuitar(a.id)}
            alAbrir={(clave) => alAbrir(a.id, a.nombre, clave)}
            alElegirColumnas={() => alElegirColumnas(a.id)}
          />
        </View>
      ))}
    </Seccion>
  );
}

function ArchivoFila({
  a,
  alQuitar,
  alAbrir,
  alElegirColumnas,
}: {
  a: ArchivoEnLista;
  alQuitar: () => void;
  alAbrir: (clave: string) => void;
  alElegirColumnas: () => void;
}) {
  const t = useTema();
  const [clave, setClave] = useState('');
  const s = a.situacion;
  const fallo =
    s.tipo === 'fallo' && s.motivo !== 'pide_clave' && s.motivo !== 'clave_incorrecta'
      ? FALLOS[s.motivo]
      : null;
  const abrir = () => {
    alAbrir(clave);
    setClave('');
  };
  return (
    <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: t.esp.md, gap: t.esp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Icono
          nombre={
            s.tipo === 'listo'
              ? 'check-circle'
              : s.tipo === 'fallo'
                ? 'warning-circle'
                : s.tipo === 'clave'
                  ? 'lock'
                  : 'file-text'
          }
          tamano={24}
          color={s.tipo === 'listo' ? t.c.exito : s.tipo === 'fallo' ? t.c.peligro : t.c.textoSuave}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="cuerpoFuerte" lineas={1}>
            {a.nombre}
          </Texto>
          <Texto rol="nota" tono={fallo ? 'peligro' : 'suave'}>
            {s.tipo === 'espera'
              ? 'En espera'
              : s.tipo === 'leyendo'
                ? textoDeAvance(s.avance)
                : s.tipo === 'clave'
                  ? 'Está protegido con clave'
                  : s.tipo === 'listo'
                    ? s.estados === 1
                      ? 'Leído'
                      : `Leído: trae ${s.estados} estados`
                    : (fallo?.[0] ?? '')}
          </Texto>
        </View>
        <BotonIcono icono="x" etiqueta={`Quitar ${a.nombre}`} alPresionar={alQuitar} tono="suave" />
      </View>
      {s.tipo === 'leyendo' ? (
        <Barra
          valor={s.avance.total > 0 ? s.avance.hecho / s.avance.total : 0}
          etiqueta={textoDeAvance(s.avance)}
        />
      ) : null}
      {fallo ? (
        <Texto rol="apoyo" tono="suave">
          {fallo[1]}
        </Texto>
      ) : null}
      {s.tipo === 'fallo' && s.esTexto ? (
        <Enlace etiqueta="Elegir las columnas yo" icono="list" alPresionar={alElegirColumnas} />
      ) : null}
      {s.tipo === 'clave' ? (
        <View style={{ gap: t.esp.md }}>
          <Campo
            etiqueta="Clave del PDF"
            obligatorio
            guia={GUIAS.clavePdf}
            ayuda="No la guardamos."
            error={s.mala ? 'Esa no es la clave. Revísala e inténtalo otra vez.' : undefined}
            icono="key"
            value={clave}
            onChangeText={setClave}
            secureTextEntry
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={() => clave && abrir()}
          />
          <Boton etiqueta="Abrir" deshabilitado={!clave} alPresionar={abrir} />
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ bancos y anteriores

export function BancosQueLee() {
  const t = useTema();
  const v = useVentana();
  const [abierta, setAbierta] = useState(false);
  const lista = BANCOS as readonly Banco[];
  return (
    <>
      {v.grande ? (
        // En pantalla grande hay lugar para decirlo sin abrir nada.
        <Tarjeta estilo={{ gap: t.esp.lg, justifyContent: 'center' }}>
          <Texto rol="subtitulo" rolAccesible="header">
            Lee cualquier banco dominicano
          </Texto>
          <ComoComprueba />
          <Enlace
            etiqueta={`Ver los ${lista.length} y cómo bajar cada uno`}
            alPresionar={() => setAbierta(true)}
          />
        </Tarjeta>
      ) : (
        <Seccion>
          <Fila
            titulo="Bancos que lee Koontar"
            subtitulo="Y cómo bajar el estado de cada uno"
            icono="bank"
            flecha
            alPresionar={() => setAbierta(true)}
          />
        </Seccion>
      )}
      <Hoja visible={abierta} alCerrar={() => setAbierta(false)} titulo="Bancos que lee Koontar">
        {v.grande ? null : (
          <Tarjeta tono="suave" estilo={{ gap: t.esp.md }}>
            <Texto rol="cuerpoFuerte">Así sabemos que leímos bien</Texto>
            <ComoComprueba />
          </Tarjeta>
        )}
        {GRUPOS_DE_BANCOS.map((g) => (
          <Seccion key={g.titulo} titulo={g.titulo} pie={g.pie}>
            {lista
              .filter((b) => g.niveles.includes(b.nivel))
              .map((b, k) => (
                <View key={b.id}>
                  {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
                  <FilaBanco b={b} />
                </View>
              ))}
          </Seccion>
        ))}
      </Hoja>
    </>
  );
}

/** Lo que hace segura la lectura no es el nombre del banco: son sus propias cuentas. */
function ComoComprueba() {
  const t = useTema();
  const pruebas: [NombreIcono, string][] = [
    ['trend-up', 'Cada balance tiene que salir del anterior.'],
    ['scales', 'El inicial más los movimientos da el final.'],
    ['warning', 'Si algo no coincide, te marcamos la línea.'],
  ];
  return (
    <View style={{ gap: t.esp.md }}>
      {pruebas.map(([icono, texto]) => (
        <View key={texto} style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
          <Icono nombre={icono} tamano={20} color={t.c.primario} />
          <View style={{ flex: 1 }}>
            <Texto rol="apoyo">{texto}</Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Anteriores({
  importaciones,
  cuentas,
}: {
  importaciones: Importacion[];
  cuentas: Map<string, CuentaConSaldo>;
}) {
  const { hoy } = useEspacio();
  const emergente = useEmergente();
  const deshacer = useDeshacer();
  const [elegida, setElegida] = useState<Importacion | null>(null);
  if (importaciones.length === 0) return null;
  const periodo = (i: Importacion) =>
    i.desde && i.hasta
      ? `${fechas.corta(i.desde, hoy)} al ${fechas.corta(i.hasta, hoy)}`
      : `Traído el ${fechas.corta(i.creado_en.slice(0, 10), hoy)}`;
  const cuantos = (i: Importacion) =>
    i.creados === 1 ? '1 movimiento' : `${i.creados} movimientos`;
  return (
    <Seccion titulo="Lo último que trajiste">
      {importaciones.slice(0, 5).map((i, k) => (
        <View key={i.id}>
          {k > 0 ? <Divisor sangria={70} /> : null}
          <Fila
            titulo={cuentas.get(i.cuenta_id)?.nombre ?? 'Cuenta'}
            subtitulo={`${periodo(i)} · ${cuantos(i)}`}
            icono="download"
            fin={
              <Boton
                variante="fantasma"
                tamano="sm"
                etiqueta="Deshacer"
                etiquetaAccesible={`Deshacer lo que trajiste de ${cuentas.get(i.cuenta_id)?.nombre ?? 'la cuenta'}, ${periodo(i)}`}
                alPresionar={() => setElegida(i)}
              />
            }
          />
        </View>
      ))}
      <Hoja
        corta
        visible={elegida !== null}
        alCerrar={() => setElegida(null)}
        titulo="Deshacer lo que trajiste"
        pie={
          <Boton
            variante="peligro"
            ancho
            tamano="lg"
            etiqueta={elegida ? `Mandar ${cuantos(elegida)} a la papelera` : 'Deshacer'}
            cargando={deshacer.isPending}
            alPresionar={() => {
              if (!elegida) return;
              deshacer.mutate(elegida.id, {
                onSuccess: () => {
                  setElegida(null);
                  emergente('Listo, quitamos esos movimientos.');
                },
                onError: (e) => emergente(aMensaje(e), { error: true }),
              });
            }}
          />
        }
      >
        <Texto>
          {elegida
            ? `Van a la papelera ${cuantos(elegida)} de ${corto(cuentas.get(elegida.cuenta_id)?.nombre ?? 'la cuenta')}, también los que hayas editado. Puedes restaurarlos durante 30 días o traer el estado otra vez.`
            : ''}
        </Texto>
      </Hoja>
    </Seccion>
  );
}

/** Botón grande de una cuenta o un trato, para elegir uno entre pocos. */
export function Opcion({
  titulo,
  nota,
  icono,
  activa,
  alPresionar,
}: {
  titulo: string;
  nota?: string;
  icono: Parameters<typeof Icono>[0]['nombre'];
  activa: boolean;
  alPresionar: () => void;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={activa}
      accessibilityLabel={[titulo, nota].filter(Boolean).join(', ')}
      onPress={alPresionar}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.esp.md,
        minHeight: 56,
        paddingHorizontal: t.esp.md,
        paddingVertical: t.esp.sm,
        borderRadius: t.radio.md,
        borderWidth: 2,
        borderColor: activa ? t.c.primario : 'transparent',
        boxShadow: activa ? undefined : t.sombra.control,
        backgroundColor: activa
          ? t.c.primarioSuave
          : pressed || hovered
            ? t.c.superficieAlt
            : t.c.superficie,
      })}
    >
      <Icono nombre={icono} tamano={22} color={activa ? t.c.primario : t.c.textoSuave} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto rol="cuerpoFuerte" lineas={1}>
          {titulo}
        </Texto>
        {nota ? (
          <Texto rol="nota" tono="suave" lineas={2}>
            {nota}
          </Texto>
        ) : null}
      </View>
      {activa ? <Icono nombre="check-circle" tamano={22} color={t.c.primario} /> : null}
    </Pressable>
  );
}

/** Un banco y, al tocarlo, cómo se baja su estado paso a paso. */
function FilaBanco({ b }: { b: Banco }) {
  const t = useTema();
  const [abierta, setAbierta] = useState(false);
  const como = COMO_BAJAR[b.id];
  const detalle = QUE_LEE[b.id];
  const cabeza = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.esp.md,
        minHeight: 56,
        paddingHorizontal: t.esp.lg,
        paddingVertical: 8,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texto rol="cuerpoFuerte">{b.nombre}</Texto>
        {detalle ? (
          <Texto rol="nota" tono="suave">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {como ? (
        <Texto rol="etiqueta" tono="primario">
          {abierta ? 'Cerrar' : 'Cómo bajarlo'}
        </Texto>
      ) : null}
    </View>
  );
  if (!como) return cabeza;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        aria-expanded={abierta}
        accessibilityLabel={`${b.nombre}: cómo bajar el estado`}
        onPress={() => setAbierta(!abierta)}
      >
        {cabeza}
      </Pressable>
      {abierta ? (
        <Aparece
          sube={4}
          estilo={{ paddingHorizontal: t.esp.lg, paddingBottom: t.esp.lg, gap: t.esp.sm }}
        >
          {como.map((p, k) => (
            <View key={p} style={{ flexDirection: 'row', gap: 10 }}>
              <Texto
                rol="etiqueta"
                tono="primario"
                estilo={{ fontFamily: t.fuente('seminegrita') }}
              >
                {String(k + 1)}
              </Texto>
              <View style={{ flex: 1 }}>
                <Texto rol="apoyo" tono="suave">
                  {p}
                </Texto>
              </View>
            </View>
          ))}
        </Aparece>
      ) : null}
    </View>
  );
}
