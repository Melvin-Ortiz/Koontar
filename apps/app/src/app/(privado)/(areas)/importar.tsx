// Importar movimientos desde el CSV del banco: pegar el texto (o elegir el archivo en la
// web), detectar las columnas (fecha, descripción, monto o débito y crédito), ver la vista
// previa, elegir la cuenta, desmarcar los duplicados probables y registrar cada fila. Cada
// fila lleva su propio identificador de solicitud, estable mientras dure la pantalla: si se
// corta la red o se vuelve a tocar Importar, nada se duplica.
import { aCentavos, aMensaje, deCentavos, fechas, type TextoMonto } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import {
  claveFila,
  leerCsv,
  marcarDuplicados,
  partirCsv,
  type Columnas,
  type FilaCsv,
  type FormatoFecha,
} from '@/features/movimientos/csv';
import { useExistentes } from '@/features/movimientos/datos';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { registrar } from '@/lib/cola';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import type { CuentaConSaldo } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  Chips,
  Divisor,
  Enlace,
  Esqueleto,
  Insignia,
  Seccion,
  Segmentado,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const NO_OPERABLES = ['prestamo', 'bien', 'san', 'certificado'];
const MAX_VISTA = 300;

type Resultado = { estado: 'enviado' | 'en_cola' } | { estado: 'error'; mensaje: string };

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
    } as const
  )[c.tipo];
}

function abs(m: TextoMonto): TextoMonto {
  const c = aCentavos(m);
  return deCentavos(c < 0n ? -c : c);
}

/** En la web, abre el selector de archivos del navegador y lee el CSV como texto. */
function elegirArchivoWeb(
  alLeer: (nombre: string, texto: string) => void,
  alFallar: (m: string) => void,
) {
  if (typeof document === 'undefined') return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.csv,.txt,text/csv,text/plain';
  input.onchange = () => {
    const archivo = input.files?.[0];
    if (!archivo) return;
    if (archivo.size > 5 * 1024 * 1024) {
      alFallar('El archivo pesa más de 5 MB. Descarga un periodo más corto.');
      return;
    }
    const lector = new FileReader();
    lector.onload = () => alLeer(archivo.name, String(lector.result ?? ''));
    lector.onerror = () =>
      alFallar('No se pudo leer el archivo. Prueba copiando y pegando su contenido.');
    lector.readAsText(archivo);
  };
  input.click();
}

export default function Importar() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, moneda, completa } = useEspacio();
  const cat = useCatalogos();

  const [pegado, setPegado] = useState('');
  const [archivo, setArchivo] = useState<{ nombre: string; texto: string } | null>(null);
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [columnas, setColumnas] = useState<Columnas | null>(null);
  const [formato, setFormato] = useState<FormatoFecha | null>(null);
  const [verColumnas, setVerColumnas] = useState(false);
  const [marcas, setMarcas] = useState<Record<string, boolean>>({});
  const [resultados, setResultados] = useState<Record<string, Resultado>>({});
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const solicitudes = useRef(new Map<string, string>());

  const fuente = archivo?.texto ?? pegado;
  const r = useMemo(
    () =>
      fuente.trim()
        ? leerCsv(fuente, { columnas: columnas ?? undefined, formatoFecha: formato ?? undefined })
        : null,
    [fuente, columnas, formato],
  );

  // Nombres de columnas para elegir a mano: el encabezado o "Columna N" con un ejemplo.
  const nombresColumnas = useMemo(() => {
    if (!r) return [];
    const celdas = partirCsv(fuente, r.separador).slice(
      Math.max(0, r.filaEncabezado),
      Math.max(0, r.filaEncabezado) + 30,
    );
    const ancho = Math.max(r.encabezados.length, ...celdas.map((c) => c.length));
    const ejemplo = celdas[r.filaEncabezado >= 0 ? 1 : 0] ?? [];
    return Array.from({ length: ancho }, (_, k) => {
      const nombre = r.encabezados[k]?.trim();
      const muestra = ejemplo[k]?.trim();
      return nombre
        ? nombre
        : muestra
          ? `Columna ${k + 1} (${muestra.slice(0, 18)})`
          : `Columna ${k + 1}`;
    });
  }, [r, fuente]);

  const operables = [...cat.cuentas.values()].filter(
    (c) => !c.archivada_en && !NO_OPERABLES.includes(c.tipo),
  );
  const cuentaPorDefecto = operables.find((c) => c.principal) ?? operables[0];
  const cuenta = (cuentaId ? cat.cuentas.get(cuentaId) : undefined) ?? cuentaPorDefecto;

  const filas = useMemo(() => r?.filas ?? [], [r]);
  const rango = useMemo(() => {
    if (filas.length === 0) return { desde: null, hasta: null };
    let min = filas[0]!.fecha;
    let max = filas[0]!.fecha;
    for (const f of filas) {
      if (f.fecha < min) min = f.fecha;
      if (f.fecha > max) max = f.fecha;
    }
    return { desde: fechas.sumarDias(min, -3), hasta: fechas.sumarDias(max, 3) };
  }, [filas]);
  const existentes = useExistentes(cuenta?.id ?? null, rango.desde, rango.hasta);
  // Los duplicados se miden contra lo que había antes de importar en esta pantalla.
  const duplicados = useMemo(() => {
    const yaEnviadas = new Set(Object.keys(resultados));
    const sinPropias = filas.filter((f) => !yaEnviadas.has(claveFila(f)));
    const marcadas = marcarDuplicados(sinPropias, existentes.data ?? []);
    return new Set([...marcadas].map((i) => claveFila(sinPropias[i]!)));
  }, [filas, existentes.data, resultados]);

  const incluida = (f: FilaCsv) => marcas[claveFila(f)] ?? !duplicados.has(claveFila(f));
  const solicitudDe = (f: FilaCsv) => {
    const k = claveFila(f);
    let s = solicitudes.current.get(k);
    if (!s) {
      s = nuevaSolicitud();
      solicitudes.current.set(k, s);
    }
    return s;
  };

  const porEnviar = filas.filter(
    (f) =>
      incluida(f) &&
      resultados[claveFila(f)]?.estado !== 'enviado' &&
      resultados[claveFila(f)]?.estado !== 'en_cola',
  );
  const enviadas = filas.filter((f) => resultados[claveFila(f)]?.estado === 'enviado').length;
  const enCola = filas.filter((f) => resultados[claveFila(f)]?.estado === 'en_cola').length;
  const conError = filas.filter((f) => resultados[claveFila(f)]?.estado === 'error').length;
  const gastos = filas.filter((f) => incluida(f) && f.monto.startsWith('-')).length;
  const ingresos = filas.filter((f) => incluida(f) && !f.monto.startsWith('-')).length;
  const importando = progreso !== null;

  function reiniciar() {
    setColumnas(null);
    setFormato(null);
    setMarcas({});
    setResultados({});
  }

  async function importar() {
    if (!cuenta || porEnviar.length === 0) return;
    const lista = [...porEnviar];
    setProgreso({ hechos: 0, total: lista.length });
    let ok = 0;
    let cola = 0;
    let fallos = 0;
    for (const [k, f] of lista.entries()) {
      const clave = claveFila(f);
      try {
        const res = await registrar({
          espacio_id: espacio.id,
          solicitud_id: solicitudDe(f),
          tipo: f.monto.startsWith('-') ? 'gasto' : 'ingreso',
          fecha: f.fecha,
          cuenta_id: cuenta.id,
          monto: abs(f.monto),
          descripcion: f.descripcion || null,
          nota: null,
          etiquetas: [],
        });
        if (res.estado === 'en_cola') cola++;
        else ok++;
        setResultados((x) => ({ ...x, [clave]: { estado: res.estado } }));
      } catch (e) {
        fallos++;
        setResultados((x) => ({ ...x, [clave]: { estado: 'error', mensaje: aMensaje(e) } }));
      }
      setProgreso({ hechos: k + 1, total: lista.length });
    }
    setProgreso(null);
    if (fallos === 0) hapticos.exito();
    else hapticos.aviso();
    const partes = [
      ok > 0 ? (ok === 1 ? 'Se importó 1 movimiento' : `Se importaron ${ok} movimientos`) : null,
      cola > 0 ? `${cola} quedaron guardados sin conexión y se enviarán solos` : null,
      fallos > 0 ? `${fallos} no se pudieron importar` : null,
    ].filter(Boolean);
    emergente(`${partes.join('. ')}.`, fallos > 0 ? { error: ok === 0 && cola === 0 } : undefined);
  }

  // ------------------------------------------------------------------ partes

  const entrada = (
    <View style={{ gap: t.esp.lg }}>
      <Seccion titulo="1. Tu estado de cuenta" sinCaja>
        <Texto rol="etiqueta" tono="suave">
          En la banca en línea de tu banco, descarga los movimientos de la cuenta como CSV (a veces
          dice “Excel separado por comas”). Ábrelo, copia todo y pégalo aquí.
        </Texto>
        {archivo ? (
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm, flexWrap: 'wrap' }}
          >
            <Icono nombre="file-text" tamano={22} color={t.c.textoSuave} />
            <View style={{ flex: 1, minWidth: 160 }}>
              <Texto rol="cuerpoFuerte" lineas={1}>
                {archivo.nombre}
              </Texto>
              <Texto rol="nota" tono="suave">
                {filas.length === 1 ? '1 movimiento leído' : `${filas.length} movimientos leídos`}
              </Texto>
            </View>
            <Boton
              variante="fantasma"
              etiqueta="Quitar archivo"
              icono="x"
              deshabilitado={importando}
              alPresionar={() => {
                setArchivo(null);
                reiniciar();
              }}
            />
          </View>
        ) : (
          <TextInput
            value={pegado}
            onChangeText={(x) => {
              setPegado(x);
              reiniciar();
            }}
            multiline
            editable={!importando}
            placeholder={'Fecha,Descripción,Monto\n05/01/2027,Supermercado,-2,350.75'}
            placeholderTextColor={t.c.textoTenue}
            accessibilityLabel="Contenido del CSV"
            accessibilityHint="Pega aquí el texto del archivo de tu banco"
            autoCorrect={false}
            autoCapitalize="none"
            textAlignVertical="top"
            style={[
              t.texto('nota'),
              {
                color: t.c.texto,
                minHeight: 160,
                maxHeight: 320,
                padding: t.esp.md,
                borderRadius: t.radio.md,
                borderWidth: 1,
                borderColor: t.c.bordeFuerte,
                backgroundColor: t.c.superficie,
                fontFamily: Platform.select({
                  ios: 'Menlo',
                  android: 'monospace',
                  default: 'monospace',
                }),
              },
            ]}
          />
        )}
        <View style={{ flexDirection: 'row', gap: t.esp.sm, flexWrap: 'wrap' }}>
          {Platform.OS === 'web' && !archivo ? (
            <Boton
              variante="secundario"
              etiqueta="Elegir archivo"
              icono="upload"
              deshabilitado={importando}
              alPresionar={() =>
                elegirArchivoWeb(
                  (nombre, texto) => {
                    setArchivo({ nombre, texto });
                    reiniciar();
                  },
                  (m) => emergente(m, { error: true }),
                )
              }
            />
          ) : null}
          {pegado && !archivo ? (
            <Boton
              variante="fantasma"
              etiqueta="Borrar texto"
              deshabilitado={importando}
              alPresionar={() => {
                setPegado('');
                reiniciar();
              }}
            />
          ) : null}
        </View>
      </Seccion>

      <Seccion titulo="2. A qué cuenta van" sinCaja>
        {cat.cargando ? (
          <Esqueleto alto={36} />
        ) : operables.length === 0 ? (
          <Aviso
            tono="aviso"
            titulo="Primero agrega una cuenta"
            accion={{
              etiqueta: 'Agregar cuenta',
              alPresionar: () => router.push('/cuenta/nueva' as never),
            }}
          >
            Los movimientos importados necesitan una cuenta, como la de tu banco.
          </Aviso>
        ) : (
          <Chips
            etiqueta="Cuenta a la que van los movimientos"
            opciones={operables.map((c) => ({
              valor: c.id,
              etiqueta: c.moneda !== moneda ? `${c.nombre} (${c.moneda})` : c.nombre,
              icono: iconoCuenta(c),
            }))}
            activos={cuenta ? [cuenta.id] : []}
            alCambiar={(id) => {
              if (!importando) setCuentaId(id);
            }}
          />
        )}
        {cuenta && cuenta.moneda !== moneda ? (
          <Texto rol="nota" tono="suave">
            {`Los montos se toman en ${cuenta.moneda}, la moneda de esta cuenta.`}
          </Texto>
        ) : null}
      </Seccion>

      {r ? (
        <Seccion titulo="3. Columnas" sinCaja>
          {r.columnas ? (
            <Texto rol="etiqueta" tono="suave">
              {`Fecha: ${nombresColumnas[r.columnas.fecha] ?? ''}. ${r.columnas.descripcion !== null ? `Descripción: ${nombresColumnas[r.columnas.descripcion]}. ` : ''}${
                r.columnas.monto !== null
                  ? `Monto: ${nombresColumnas[r.columnas.monto]}.`
                  : `Débito: ${r.columnas.debito !== null ? nombresColumnas[r.columnas.debito] : 'ninguna'}. Crédito: ${r.columnas.credito !== null ? nombresColumnas[r.columnas.credito] : 'ninguna'}.`
              }`}
            </Texto>
          ) : (
            <Aviso tono="aviso" titulo="No reconocimos las columnas">
              Elige cuál es la fecha y cuál el monto. Si el archivo trae débito y crédito por
              separado, elige esa opción.
            </Aviso>
          )}
          {verColumnas || !r.columnas ? (
            <ElegirColumnas
              nombres={nombresColumnas}
              actual={r.columnas}
              formato={r.formatoFecha}
              alCambiar={(c) => {
                setColumnas(c);
                setMarcas({});
              }}
              alCambiarFormato={setFormato}
            />
          ) : (
            <Enlace
              etiqueta="Cambiar columnas o formato de fecha"
              icono="caret-down"
              alPresionar={() => setVerColumnas(true)}
            />
          )}
        </Seccion>
      ) : null}
    </View>
  );

  const vista = r ? (
    <View style={{ gap: t.esp.lg }}>
      <Seccion titulo="4. Revisa y elige" sinCaja>
        {filas.length === 0 ? (
          <Aviso tono="aviso" titulo="No encontramos movimientos en el texto">
            {r.columnas
              ? 'Revisa que las fechas y los montos estén en las columnas elegidas.'
              : 'Elige las columnas de fecha y monto.'}
          </Aviso>
        ) : (
          <>
            <Texto rol="etiqueta" tono="suave">
              {`${filas.length === 1 ? '1 movimiento' : `${filas.length} movimientos`}: ${gastos} ${gastos === 1 ? 'gasto' : 'gastos'} y ${ingresos} ${ingresos === 1 ? 'ingreso' : 'ingresos'} marcados. Quedan sin categoría; puedes ponérsela después en cada uno.`}
            </Texto>
            {existentes.isFetching ? (
              <Texto rol="nota" tono="suave">
                Buscando si alguno ya está registrado.
              </Texto>
            ) : duplicados.size > 0 ? (
              <Aviso
                tono="aviso"
                titulo={
                  duplicados.size === 1
                    ? '1 posible duplicado'
                    : `${duplicados.size} posibles duplicados`
                }
              >
                Tienen el mismo monto y una fecha cercana a algo que ya registraste en esta cuenta.
                Los dejamos sin marcar; márcalos si de verdad son otros.
              </Aviso>
            ) : null}
            {existentes.isError ? (
              <Aviso tono="aviso" titulo="No pudimos revisar duplicados">
                {aMensaje(existentes.error)}
              </Aviso>
            ) : null}
            <View style={{ flexDirection: 'row', gap: t.esp.md, flexWrap: 'wrap' }}>
              <Enlace
                etiqueta="Marcar todos"
                alPresionar={() =>
                  setMarcas(Object.fromEntries(filas.map((f) => [claveFila(f), true])))
                }
              />
              <Enlace
                etiqueta="Desmarcar todos"
                alPresionar={() =>
                  setMarcas(Object.fromEntries(filas.map((f) => [claveFila(f), false])))
                }
              />
            </View>
          </>
        )}
      </Seccion>
      {filas.length > 0 ? (
        <Seccion
          pie={
            filas.length > MAX_VISTA
              ? `Ves los primeros ${MAX_VISTA}. Se importan todos los marcados.`
              : undefined
          }
        >
          {filas.slice(0, MAX_VISTA).map((f, k) => (
            <View key={claveFila(f)}>
              {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
              <FilaVista
                f={f}
                moneda={cuenta?.moneda ?? moneda}
                marcada={incluida(f)}
                duplicada={duplicados.has(claveFila(f))}
                resultado={resultados[claveFila(f)]}
                deshabilitada={importando}
                alCambiar={() => setMarcas((x) => ({ ...x, [claveFila(f)]: !incluida(f) }))}
              />
            </View>
          ))}
        </Seccion>
      ) : null}
      {completa && r.omitidas.length > 0 ? (
        <Seccion
          titulo={
            r.omitidas.length === 1 ? '1 línea omitida' : `${r.omitidas.length} líneas omitidas`
          }
          pie="Suelen ser totales, saldos o líneas en blanco del banco."
        >
          {r.omitidas.slice(0, 20).map((o, k) => (
            <View key={o.linea}>
              {k > 0 ? <Divisor sangria={t.esp.lg} /> : null}
              <View
                style={{
                  paddingHorizontal: t.esp.lg,
                  paddingVertical: t.esp.sm,
                  minHeight: 44,
                  justifyContent: 'center',
                }}
              >
                <Texto rol="nota" tono="suave">{`Línea ${o.linea}: ${o.motivo}`}</Texto>
              </View>
            </View>
          ))}
        </Seccion>
      ) : !completa && r.omitidas.length > 0 ? (
        <Texto rol="nota" tono="tenue">
          {r.omitidas.length === 1
            ? 'Omitimos 1 línea sin fecha o sin monto, como un total.'
            : `Omitimos ${r.omitidas.length} líneas sin fecha o sin monto, como totales.`}
        </Texto>
      ) : null}
    </View>
  ) : (
    <Aviso tono="info" titulo="Así funciona">
      Pega el CSV y verás aquí cada movimiento antes de guardarlo. Detectamos las columnas, marcamos
      lo que ya parece registrado y nada se guarda hasta que toques Importar.
    </Aviso>
  );

  const terminado = Object.keys(resultados).length > 0 && !importando;
  const etiquetaBoton = progreso
    ? `Importando ${progreso.hechos} de ${progreso.total}`
    : porEnviar.length === 0
      ? 'Nada marcado para importar'
      : conError > 0 && porEnviar.every((f) => resultados[claveFila(f)]?.estado === 'error')
        ? `Reintentar ${porEnviar.length === 1 ? '1 movimiento' : `${porEnviar.length} movimientos`}`
        : `Importar ${porEnviar.length === 1 ? '1 movimiento' : `${porEnviar.length} movimientos`}`;

  const pie =
    r && filas.length > 0 ? (
      <View style={{ gap: t.esp.sm }}>
        {terminado ? (
          <Aviso
            tono={enviadas === 0 && enCola === 0 ? 'peligro' : conError > 0 ? 'aviso' : 'exito'}
            titulo={
              enviadas > 0
                ? enviadas === 1
                  ? '1 movimiento importado'
                  : `${enviadas} movimientos importados`
                : enCola > 0
                  ? 'Guardados sin conexión'
                  : 'No se pudo importar'
            }
            accion={
              cuenta
                ? {
                    etiqueta: 'Ver movimientos de la cuenta',
                    alPresionar: () =>
                      router.push({
                        pathname: '/movimientos',
                        params: { cuenta: cuenta.id },
                      } as never),
                  }
                : undefined
            }
          >
            {[
              enCola > 0 ? `${enCola} se guardaron sin conexión y se enviarán solos.` : null,
              conError > 0
                ? `${conError} no se pudieron importar; mira el motivo en cada uno.`
                : null,
            ]
              .filter(Boolean)
              .join(' ') || undefined}
          </Aviso>
        ) : null}
        {!terminado || porEnviar.length > 0 ? (
          <Boton
            etiqueta={etiquetaBoton}
            ancho
            tamano="lg"
            icono="download"
            cargando={false}
            deshabilitado={importando || porEnviar.length === 0 || !cuenta || existentes.isFetching}
            alPresionar={() => void importar()}
          />
        ) : null}
      </View>
    ) : undefined;

  return (
    <Pantalla pie={pie}>
      <Cabecera
        titulo="Importar del banco"
        subtitulo="Trae tus movimientos desde un archivo CSV"
        volver={() =>
          router.canGoBack() ? router.back() : router.replace('/movimientos' as never)
        }
      />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 2, minWidth: 0 }}>{entrada}</View>
          <View style={{ flex: 3, minWidth: 0 }}>{vista}</View>
        </View>
      ) : (
        <>
          {entrada}
          {vista}
        </>
      )}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ piezas

function FilaVista({
  f,
  moneda,
  marcada,
  duplicada,
  resultado,
  deshabilitada,
  alCambiar,
}: {
  f: FilaCsv;
  moneda: string;
  marcada: boolean;
  duplicada: boolean;
  resultado?: Resultado;
  deshabilitada: boolean;
  alCambiar: () => void;
}) {
  const t = useTema();
  const { hoy } = useEspacio();
  const { ocultarMontos } = usePreferencias();
  const hecho = resultado?.estado === 'enviado' || resultado?.estado === 'en_cola';
  const sale = f.monto.startsWith('-');
  const etiqueta = [
    f.descripcion || 'Sin descripción',
    fechas.corta(f.fecha, hoy),
    ocultarMontos
      ? 'monto oculto'
      : `${sale ? 'gasto' : 'ingreso'} de ${textoMonto(abs(f.monto), moneda)}`,
    duplicada ? 'posible duplicado' : null,
    resultado?.estado === 'enviado'
      ? 'importado'
      : resultado?.estado === 'en_cola'
        ? 'guardado sin conexión'
        : resultado?.estado === 'error'
          ? `no se pudo importar: ${resultado.mensaje}`
          : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada || hecho, disabled: deshabilitada || hecho }}
      accessibilityLabel={etiqueta}
      disabled={deshabilitada || hecho}
      onPress={() => {
        hapticos.toque();
        alCambiar();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          minHeight: 56,
          paddingHorizontal: t.esp.lg,
          paddingVertical: t.esp.sm,
        },
        (pressed || hovered) && !hecho ? { backgroundColor: t.c.superficieAlt } : null,
      ]}
    >
      {hecho ? (
        <Icono
          nombre={resultado?.estado === 'enviado' ? 'check-circle' : 'wifi-slash'}
          tamano={24}
          color={resultado?.estado === 'enviado' ? t.c.exito : t.c.aviso}
        />
      ) : (
        <Casilla marcada={marcada} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Texto rol="cuerpo" lineas={1} tono={marcada || hecho ? 'normal' : 'suave'}>
          {f.descripcion || 'Sin descripción'}
        </Texto>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.xs, flexWrap: 'wrap' }}
        >
          <Texto rol="nota" tono="tenue">
            {fechas.corta(f.fecha, hoy)}
          </Texto>
          {duplicada && !hecho ? <Insignia etiqueta="Posible duplicado" tono="aviso" /> : null}
          {resultado?.estado === 'enviado' ? <Insignia etiqueta="Importado" tono="exito" /> : null}
          {resultado?.estado === 'en_cola' ? (
            <Insignia etiqueta="Sin conexión: se enviará" tono="aviso" />
          ) : null}
        </View>
        {resultado?.estado === 'error' ? (
          <Texto rol="nota" tono="peligro">
            {`No se pudo importar: ${resultado.mensaje}`}
          </Texto>
        ) : null}
      </View>
      <Monto
        valor={abs(f.monto)}
        moneda={moneda}
        tipo={sale ? 'salida' : 'entrada'}
        estilo={!marcada && !hecho ? { opacity: 0.6 } : undefined}
      />
    </Pressable>
  );
}

function Casilla({ marcada }: { marcada: boolean }) {
  const t = useTema();
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: t.radio.sm,
        borderWidth: 2,
        borderColor: marcada ? t.c.primario : t.c.bordeFuerte,
        backgroundColor: marcada ? t.c.primario : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {marcada ? <Icono nombre="check" tamano={16} color={t.c.sobrePrimario} peso="bold" /> : null}
    </View>
  );
}

function ElegirColumnas({
  nombres,
  actual,
  formato,
  alCambiar,
  alCambiarFormato,
}: {
  nombres: string[];
  actual: Columnas | null;
  formato: FormatoFecha;
  alCambiar: (c: Columnas) => void;
  alCambiarFormato: (f: FormatoFecha) => void;
}) {
  const t = useTema();
  const c: Columnas = actual ?? {
    fecha: 0,
    descripcion: nombres.length > 2 ? 1 : null,
    monto: nombres.length > 1 ? nombres.length - 1 : null,
    debito: null,
    credito: null,
    naturaleza: null,
  };
  const separadas = c.monto === null;
  const opciones = nombres.map((n, k) => ({ valor: String(k), etiqueta: n }));
  const ninguna = [{ valor: '', etiqueta: 'Ninguna' }, ...opciones];
  const num = (x: string) => (x === '' ? null : Number(x));
  return (
    <View style={{ gap: t.esp.md }}>
      <Grupo titulo="Fecha">
        <Chips
          etiqueta="Columna de la fecha"
          opciones={opciones}
          activos={[String(c.fecha)]}
          alCambiar={(x) => alCambiar({ ...c, fecha: Number(x) })}
        />
      </Grupo>
      {formato !== 'amd' ? (
        <Grupo titulo="Las fechas vienen como">
          <Segmentado
            etiqueta="Formato de fecha"
            valor={formato}
            alCambiar={alCambiarFormato}
            opciones={[
              { valor: 'dma', etiqueta: 'Día/mes/año' },
              { valor: 'mda', etiqueta: 'Mes/día/año' },
            ]}
          />
        </Grupo>
      ) : null}
      <Grupo titulo="Descripción">
        <Chips
          etiqueta="Columna de la descripción"
          opciones={ninguna}
          activos={[c.descripcion === null ? '' : String(c.descripcion)]}
          alCambiar={(x) => alCambiar({ ...c, descripcion: num(x) })}
        />
      </Grupo>
      <Grupo titulo="Cómo viene el monto">
        <Segmentado
          etiqueta="Cómo viene el monto"
          valor={separadas ? 'separadas' : 'una'}
          alCambiar={(x) =>
            alCambiar(
              x === 'una'
                ? {
                    ...c,
                    monto: c.debito ?? c.credito ?? Math.max(0, nombres.length - 1),
                    debito: null,
                    credito: null,
                  }
                : { ...c, monto: null, naturaleza: null, debito: c.monto ?? null, credito: null },
            )
          }
          opciones={[
            { valor: 'una', etiqueta: 'Una columna con signo' },
            { valor: 'separadas', etiqueta: 'Débito y crédito' },
          ]}
        />
      </Grupo>
      {separadas ? (
        <>
          <Grupo titulo="Débito (lo que sale)">
            <Chips
              etiqueta="Columna del débito"
              opciones={ninguna}
              activos={[c.debito === null ? '' : String(c.debito)]}
              alCambiar={(x) => alCambiar({ ...c, debito: num(x) })}
            />
          </Grupo>
          <Grupo titulo="Crédito (lo que entra)">
            <Chips
              etiqueta="Columna del crédito"
              opciones={ninguna}
              activos={[c.credito === null ? '' : String(c.credito)]}
              alCambiar={(x) => alCambiar({ ...c, credito: num(x) })}
            />
          </Grupo>
        </>
      ) : (
        <Grupo titulo="Monto (negativo es lo que sale)">
          <Chips
            etiqueta="Columna del monto"
            opciones={opciones}
            activos={c.monto === null ? [] : [String(c.monto)]}
            alCambiar={(x) => alCambiar({ ...c, monto: Number(x) })}
          />
        </Grupo>
      )}
    </View>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.xs }}>
      <Texto rol="etiqueta" tono="suave">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}
