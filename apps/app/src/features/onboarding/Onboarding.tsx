// Onboarding de 4 pasos, menos de 90 segundos. La lógica (validación, recomendación de
// vista, petición) vive en @koontar/core/onboarding con pruebas; aquí solo se dibuja.
import {
  aMensaje,
  aPeticion,
  borradorInicial,
  fechas,
  PASOS,
  progreso,
  recomendarVista,
  validarPaso,
  type Borrador,
  type CuentaInicial,
  type Experiencia,
  type Objetivo,
  type Paso,
} from '@koontar/core';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useInstituciones, usePaises } from '@/lib/datos';
import { claves, clienteConsultas } from '@/lib/consultas';
import { useSesion } from '@/lib/sesion';
import { rpc, supabase } from '@/lib/supabase';
import {
  Barra,
  Boton,
  Campo,
  Chips,
  Enlace,
  FilaInterruptor,
  MensajeError,
  Segmentado,
  Seccion,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { Pantalla } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo';

// Una escena por paso (docs/ilustracion.md): en teléfono y tableta va arriba a todo el ancho;
// en escritorio ocupa el panel izquierdo con su mensaje en un bloque de color sólido.
const ESCENAS: Partial<Record<Paso, number>> = {
  donde: require('../../../assets/escenas/onboarding-donde.webp'),
  cobro: require('../../../assets/escenas/onboarding-cobro.webp'),
  dinero: require('../../../assets/escenas/onboarding-dinero.webp'),
  vista: require('../../../assets/escenas/onboarding-vista.webp'),
};

const PANEL: Record<Paso, { titulo: string; texto: string }> = {
  donde: {
    titulo: 'Tu dinero, en tu moneda.',
    texto: 'Usamos la moneda y la hora de tu país en cada cifra y cada aviso.',
  },
  cobro: {
    titulo: 'Sabes cuánto te queda.',
    texto: 'Con tu fecha de cobro calculamos lo que te queda hasta el próximo.',
  },
  dinero: {
    titulo: 'Empieza con lo que tienes hoy.',
    texto: 'Banco, efectivo y ahorros: pon el saldo de cada lugar y lo demás se suma solo.',
  },
  vista: {
    titulo: 'Tú decides cuánto ver.',
    texto:
      'La vista sencilla muestra lo esencial. La completa, cada detalle. Cambias cuando quieras.',
  },
};

const TITULOS: Record<Paso, { titulo: string; texto: string }> = {
  donde: { titulo: '¿Dónde estás?', texto: 'Así usamos tu moneda y tus fechas.' },
  cobro: {
    titulo: '¿Cada cuánto cobras?',
    texto: 'Con esto te decimos cuánto te queda hasta el próximo cobro.',
  },
  dinero: {
    titulo: '¿Dónde tienes tu dinero hoy?',
    texto: 'Pon lo que tienes ahora en cada lugar. Puedes ajustarlo después.',
  },
  vista: {
    titulo: 'Dos preguntas y listo',
    texto: 'Te recomendamos la vista que más te va a servir.',
  },
};

export function Onboarding() {
  const t = useTema();
  const v = useVentana();
  const { sesion } = useSesion();
  const [b, setB] = useState<Borrador>(() =>
    borradorInicial(ZONA === 'UTC' || ZONA.startsWith('Etc/') ? 'America/Santo_Domingo' : ZONA),
  );
  const [paso, setPaso] = useState<Paso>('donde');
  const [errores, setErrores] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const i = PASOS.indexOf(paso);
  const cambiar = (c: Partial<Borrador>) => setB((x) => ({ ...x, ...c }));

  async function seguir() {
    const e = validarPaso(paso, b);
    setErrores(e);
    if (Object.keys(e).length) {
      hapticos.aviso();
      return;
    }
    const sig = PASOS[i + 1];
    if (sig) {
      setPaso(sig);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await rpc('completar_onboarding', { p: aPeticion(b) });
      hapticos.exito();
      await clienteConsultas.invalidateQueries({ queryKey: claves.perfil(sesion?.user.id ?? '') });
    } catch (x) {
      setError(aMensaje(x));
    } finally {
      setEnviando(false);
    }
  }

  const fuente = ESCENAS[paso];
  const escena = (alto: number | undefined) =>
    fuente === undefined ? (
      alto ? null : (
        <View style={{ flex: 1 }} />
      )
    ) : (
      <Image
        source={fuente}
        style={alto ? { width: '100%', height: alto } : { flex: 1 }}
        contentFit="cover"
        contentPosition="center"
        transition={t.movimientoReducido ? 0 : 180}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );

  const pantalla = (
    <Pantalla
      ancho="formulario"
      cabecera={v.grande ? undefined : escena(v.clase === 'tablet' ? 300 : 200)}
      pie={
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          {i > 0 ? (
            <Boton
              etiqueta="Atrás"
              variante="secundario"
              alPresionar={() => setPaso(PASOS[i - 1]!)}
            />
          ) : null}
          <View style={{ flex: 1 }}>
            <Boton
              etiqueta={paso === 'vista' ? 'Empezar' : 'Seguir'}
              ancho
              tamano="lg"
              cargando={enviando}
              alPresionar={() => void seguir()}
            />
          </View>
        </View>
      }
    >
      <View style={{ gap: 16, paddingTop: v.amplia ? 24 : 12 }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Marca tamano={32} />
          <Enlace etiqueta="Salir" alPresionar={() => void supabase.auth.signOut()} />
        </View>
        <Barra valor={progreso(paso)} etiqueta={`Paso ${i + 1} de ${PASOS.length}`} alto={6} />
        <Texto rol="nota" tono="tenue">
          Paso {i + 1} de {PASOS.length}
        </Texto>
        <View style={{ gap: 6 }}>
          <Texto rol="titulo" rolAccesible="header">
            {TITULOS[paso].titulo}
          </Texto>
          <Texto tono="suave">{TITULOS[paso].texto}</Texto>
        </View>
      </View>

      {paso === 'donde' ? <PasoDonde b={b} cambiar={cambiar} errores={errores} /> : null}
      {paso === 'cobro' ? <PasoCobro b={b} cambiar={cambiar} errores={errores} /> : null}
      {paso === 'dinero' ? <PasoDinero b={b} cambiar={cambiar} errores={errores} /> : null}
      {paso === 'vista' ? <PasoVista b={b} cambiar={cambiar} errores={errores} /> : null}
      <MensajeError>{error}</MensajeError>
      <View style={{ height: t.esp.lg }} />
    </Pantalla>
  );

  if (!v.grande) return pantalla;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.c.fondo }}>
      <View style={{ flex: 1, backgroundColor: t.c.tinta }}>
        {escena(undefined)}
        <View style={{ paddingHorizontal: 56, paddingVertical: 44, gap: 10 }}>
          <Texto rol="display" tono="sobreTinta" estilo={{ maxWidth: 520 }}>
            {PANEL[paso].titulo}
          </Texto>
          <Texto tono="sobreTinta" estilo={{ opacity: 0.88, maxWidth: 520 }}>
            {PANEL[paso].texto}
          </Texto>
        </View>
      </View>
      <View style={{ flex: v.clase === 'ancho' ? 1.1 : 1 }}>{pantalla}</View>
    </View>
  );
}

type PropsPaso = {
  b: Borrador;
  cambiar: (c: Partial<Borrador>) => void;
  errores: Record<string, string | undefined>;
};

function PasoDonde({ b, cambiar, errores }: PropsPaso) {
  const paises = usePaises();
  const lista = paises.data ?? [
    {
      codigo: 'DO',
      nombre: 'República Dominicana',
      moneda: 'DOP',
      zona_horaria: 'America/Santo_Domingo',
    },
  ];
  const principales = ['DO', 'US', 'PR', 'ES', 'MX', 'CO'];
  const rango = (c: string) => (principales.includes(c) ? principales.indexOf(c) : 99);
  const opciones = [...lista].sort(
    (a, c) => rango(a.codigo) - rango(c.codigo) || a.nombre.localeCompare(c.nombre, 'es'),
  );
  return (
    <View style={{ gap: 20 }}>
      <Campo
        etiqueta="¿Cómo te llamamos? (opcional)"
        value={b.nombre}
        onChangeText={(x) => cambiar({ nombre: x })}
        maxLength={60}
        autoComplete="given-name"
        placeholder="Tu nombre"
      />
      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          País
        </Texto>
        <Chips
          etiqueta="País"
          opciones={opciones.map((p) => ({ valor: p.codigo, etiqueta: p.nombre }))}
          activos={[b.pais]}
          alCambiar={(c) => {
            const p = lista.find((x) => x.codigo === c);
            if (p)
              cambiar({
                pais: p.codigo,
                moneda: p.moneda,
                zona_horaria: p.codigo === 'US' ? ZONA : p.zona_horaria,
              });
          }}
        />
        <Texto rol="nota" tono="tenue">
          {resumenLugar(b.moneda, b.zona_horaria)}
        </Texto>
      </View>
      {b.moneda !== 'USD' ? (
        <Seccion>
          <FilaInterruptor
            titulo="También uso dólares"
            subtitulo="Tendrás cuentas en dólares y totales convertidos a pesos."
            valor={b.usa_dolares}
            alCambiar={(x) => cambiar({ usa_dolares: x })}
            icono="currency-dollar"
          />
        </Seccion>
      ) : null}
      {b.usa_dolares && b.moneda !== 'USD' ? (
        <Campo
          etiqueta={`¿A cuánto está el dólar? (${b.moneda} por 1 USD)`}
          value={b.tasa_usd}
          onChangeText={(x) => cambiar({ tasa_usd: x })}
          keyboardType="decimal-pad"
          placeholder="60.50"
          error={errores.tasa_usd}
          ayuda="La que te da tu banco. Puedes cambiarla cuando quieras."
        />
      ) : null}
    </View>
  );
}

function PasoCobro({ b, cambiar, errores }: PropsPaso) {
  const hoy = fechas.hoyEn(b.zona_horaria);
  return (
    <View style={{ gap: 20 }}>
      <Segmentado
        etiqueta="Frecuencia de cobro"
        ancho
        valor={b.frecuencia_cobro}
        alCambiar={(f) =>
          cambiar({
            frecuencia_cobro: f,
            dias_cobro: f === 'quincenal' ? [15, 30] : f === 'mensual' ? [30] : [],
          })
        }
        opciones={[
          { valor: 'quincenal', etiqueta: 'Quincenal' },
          { valor: 'mensual', etiqueta: 'Mensual' },
          { valor: 'semanal', etiqueta: 'Semanal' },
          { valor: 'irregular', etiqueta: 'Variable' },
        ]}
      />
      {b.frecuencia_cobro === 'quincenal' || b.frecuencia_cobro === 'mensual' ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {b.dias_cobro.map((d, k) => (
            <View key={k} style={{ flex: 1 }}>
              <Campo
                etiqueta={
                  b.frecuencia_cobro === 'quincenal'
                    ? k === 0
                      ? 'Primer cobro, día'
                      : 'Segundo cobro, día'
                    : 'Día de cobro'
                }
                value={String(d || '')}
                keyboardType="number-pad"
                onChangeText={(x) => {
                  const n = Number(x.replace(/\D/g, '').slice(0, 2));
                  const dias = [...b.dias_cobro];
                  dias[k] = n;
                  cambiar({ dias_cobro: dias });
                }}
                error={
                  errores.dias_cobro && (d < 1 || d > 31 || (k === 1 && d === b.dias_cobro[0]))
                    ? errores.dias_cobro
                    : undefined
                }
              />
            </View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <CampoFecha
            etiqueta={
              b.frecuencia_cobro === 'semanal'
                ? 'Tu próximo cobro'
                : 'Tu próximo cobro (si lo sabes)'
            }
            value={b.proximo_cobro}
            onChangeText={(x) => cambiar({ proximo_cobro: x as Borrador['proximo_cobro'] })}
            error={errores.proximo_cobro}
          />
          <Chips
            etiqueta="Atajos de fecha"
            opciones={[
              { valor: fechas.sumarDias(hoy, 1), etiqueta: 'Mañana' },
              { valor: fechas.sumarDias(hoy, 3), etiqueta: 'En 3 días' },
              { valor: fechas.sumarDias(hoy, 7), etiqueta: 'En una semana' },
            ]}
            activos={[b.proximo_cobro]}
            alCambiar={(f) => cambiar({ proximo_cobro: f })}
          />
        </View>
      )}
      {b.frecuencia_cobro === 'irregular' ? (
        <Texto rol="nota" tono="tenue">
          Si tus ingresos varían (negocio propio, comisiones), Koontar te mostrará lo disponible sin
          contar con una fecha fija.
        </Texto>
      ) : null}
    </View>
  );
}

const TIPOS_CUENTA: { tipo: CuentaInicial['tipo']; nombre: string; icono: NombreIcono }[] = [
  { tipo: 'efectivo', nombre: 'Efectivo', icono: 'money' },
  { tipo: 'banco', nombre: 'Cuenta de banco', icono: 'bank' },
  { tipo: 'ahorro', nombre: 'Ahorros', icono: 'piggy-bank' },
  { tipo: 'tarjeta', nombre: 'Tarjeta de crédito', icono: 'credit-card' },
];

function PasoDinero({ b, cambiar, errores }: PropsPaso) {
  const t = useTema();
  const inst = useInstituciones(b.pais);
  const actualizar = (clave: string, c: Partial<CuentaInicial>) =>
    cambiar({ cuentas: b.cuentas.map((x) => (x.clave === clave ? { ...x, ...c } : x)) });
  return (
    <View style={{ gap: 16 }}>
      {b.cuentas.map((c) => {
        const tipo = TIPOS_CUENTA.find((x) => x.tipo === c.tipo)!;
        return (
          <View
            key={c.clave}
            style={{
              gap: 12,
              padding: 16,
              borderRadius: t.radio.lg,
              borderWidth: 1,
              borderColor: t.c.borde,
              backgroundColor: t.c.superficie,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icono nombre={tipo.icono} tamano={22} color={t.c.textoSuave} />
              <View style={{ flex: 1 }}>
                <Texto rol="cuerpoFuerte">{tipo.nombre}</Texto>
              </View>
              {b.cuentas.length > 1 ? (
                <Enlace
                  etiqueta="Quitar"
                  alPresionar={() =>
                    cambiar({ cuentas: b.cuentas.filter((x) => x.clave !== c.clave) })
                  }
                />
              ) : null}
            </View>
            {c.tipo === 'banco' || c.tipo === 'tarjeta' || c.tipo === 'ahorro' ? (
              <View style={{ gap: 6 }}>
                <Texto rol="etiqueta" tono="suave">
                  Banco (opcional)
                </Texto>
                <Chips
                  etiqueta="Banco"
                  opciones={(inst.data ?? [])
                    .slice(0, 12)
                    .map((x) => ({ valor: x.id, etiqueta: x.nombre }))}
                  activos={c.institucion_id ? [c.institucion_id] : []}
                  alCambiar={(id) => {
                    const n = inst.data?.find((x) => x.id === id)?.nombre ?? c.nombre;
                    actualizar(c.clave, {
                      institucion_id: id,
                      nombre: c.tipo === 'tarjeta' ? `Tarjeta ${n}` : n,
                    });
                  }}
                />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Campo
                  etiqueta="Nombre"
                  value={c.nombre}
                  maxLength={40}
                  onChangeText={(x) => actualizar(c.clave, { nombre: x })}
                  error={errores[`nombre_${c.clave}`]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Campo
                  etiqueta={c.tipo === 'tarjeta' ? 'Lo que debes hoy' : 'Lo que tienes hoy'}
                  value={c.saldo}
                  onChangeText={(x) => actualizar(c.clave, { saldo: x })}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  error={errores[`saldo_${c.clave}`]}
                />
              </View>
            </View>
            {c.tipo === 'tarjeta' ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Campo
                    etiqueta="Límite"
                    value={c.limite_credito ?? ''}
                    onChangeText={(x) => actualizar(c.clave, { limite_credito: x })}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Campo
                    etiqueta="Día de corte"
                    value={c.dia_corte ?? ''}
                    onChangeText={(x) =>
                      actualizar(c.clave, { dia_corte: x.replace(/\D/g, '').slice(0, 2) })
                    }
                    keyboardType="number-pad"
                    error={errores[`corte_${c.clave}`]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Campo
                    etiqueta="Día de pago"
                    value={c.dia_pago ?? ''}
                    onChangeText={(x) =>
                      actualizar(c.clave, { dia_pago: x.replace(/\D/g, '').slice(0, 2) })
                    }
                    keyboardType="number-pad"
                  />
                </View>
              </View>
            ) : null}
            {b.usa_dolares && c.tipo !== 'efectivo' ? (
              <Segmentado
                etiqueta="Moneda de la cuenta"
                valor={c.moneda ?? b.moneda}
                alCambiar={(m) => actualizar(c.clave, { moneda: m })}
                opciones={[
                  { valor: b.moneda, etiqueta: b.moneda },
                  { valor: 'USD', etiqueta: 'USD' },
                ]}
              />
            ) : null}
          </View>
        );
      })}
      <Texto rol="etiqueta" tono="suave">
        Agregar
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TIPOS_CUENTA.map((x) => (
          <Boton
            key={x.tipo}
            tamano="sm"
            variante="secundario"
            icono="plus"
            etiqueta={x.nombre}
            alPresionar={() =>
              cambiar({
                cuentas: [
                  ...b.cuentas,
                  { clave: `${x.tipo}-${Date.now()}`, nombre: x.nombre, tipo: x.tipo, saldo: '' },
                ],
              })
            }
          />
        ))}
      </View>
      {errores.cuentas ? <MensajeError>{errores.cuentas}</MensajeError> : null}
    </View>
  );
}

function Opcion({
  titulo,
  texto,
  activa,
  alPresionar,
}: {
  titulo: string;
  texto: string;
  activa: boolean;
  alPresionar: () => void;
}) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: activa }}
      onPress={() => {
        hapticos.toque();
        alPresionar();
      }}
      style={{
        flexGrow: 1,
        flexBasis: 160,
        padding: 14,
        gap: 4,
        borderRadius: t.radio.lg,
        borderWidth: activa ? 2 : 1,
        borderColor: activa ? t.c.primario : t.c.borde,
        backgroundColor: activa ? t.c.primarioSuave : t.c.superficie,
      }}
    >
      <Texto rol="cuerpoFuerte">{titulo}</Texto>
      <Texto rol="nota" tono="suave">
        {texto}
      </Texto>
    </Pressable>
  );
}

function Miniatura({ vista }: { vista: 'sencilla' | 'completa' }) {
  const t = useTema();
  const linea = (w: number | `${number}%`, h = 6) => (
    <View
      style={{
        width: w,
        height: h,
        borderRadius: 3,
        backgroundColor: t.c.bordeFuerte,
        opacity: 0.6,
      }}
    />
  );
  return (
    <View
      accessibilityLabel={
        vista === 'sencilla' ? 'Así se ve la vista sencilla' : 'Así se ve la vista completa'
      }
      style={{
        width: 120,
        height: 150,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: t.c.borde,
        backgroundColor: t.c.fondo,
        padding: 10,
        gap: 8,
      }}
    >
      {linea('50%')}
      <View
        style={{
          height: 30,
          borderRadius: 6,
          backgroundColor: t.c.primarioSuave,
          justifyContent: 'center',
          paddingHorizontal: 6,
        }}
      >
        <View
          style={{ width: '60%', height: 10, borderRadius: 3, backgroundColor: t.c.primario }}
        />
      </View>
      {vista === 'sencilla' ? (
        <>
          {linea('90%')}
          {linea('70%')}
          {linea('80%')}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[0, 1, 2].map((k) => (
              <View
                key={k}
                style={{ flex: 1, height: 24, borderRadius: 4, backgroundColor: t.c.superficieAlt }}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 30 }}>
            {[12, 20, 16, 26, 18, 24].map((h, k) => (
              <View
                key={k}
                style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: t.c.series[k % 2] }}
              />
            ))}
          </View>
          {linea('85%', 4)}
          {linea('65%', 4)}
        </>
      )}
    </View>
  );
}

function PasoVista({ b, cambiar, errores }: PropsPaso) {
  const t = useTema();
  const recomendada = recomendarVista(b.experiencia, b.objetivo);
  const elegida = b.vista ?? recomendada;
  const experiencias: { valor: Experiencia; titulo: string; texto: string }[] = [
    {
      valor: 'nueva',
      titulo: 'Es mi primera vez',
      texto: 'Nunca he usado una app para mi dinero.',
    },
    { valor: 'algo', titulo: 'He probado alguna', texto: 'Uso hojas de cálculo o probé otra app.' },
    {
      valor: 'mucha',
      titulo: 'Llevo todo al detalle',
      texto: 'Presupuesto, categorías y reportes.',
    },
  ];
  const objetivos: { valor: Objetivo; titulo: string; texto: string }[] = [
    { valor: 'controlar', titulo: 'Saber en qué se me va', texto: 'Ver mis gastos claros.' },
    { valor: 'ahorrar', titulo: 'Ahorrar', texto: 'Para una meta o un fondo de emergencia.' },
    { valor: 'deudas', titulo: 'Salir de deudas', texto: 'Tarjetas, préstamos o un SAN.' },
    { valor: 'todo', titulo: 'Control total', texto: 'Todo lo anterior y más.' },
  ];
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Tu experiencia">
        <Texto rol="subtitulo">¿Qué tanto has llevado tus cuentas?</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {experiencias.map((o) => (
            <Opcion
              key={o.valor}
              titulo={o.titulo}
              texto={o.texto}
              activa={b.experiencia === o.valor}
              alPresionar={() => cambiar({ experiencia: o.valor, vista: null })}
            />
          ))}
        </View>
        {errores.experiencia ? (
          <Texto rol="nota" tono="peligro">
            {errores.experiencia}
          </Texto>
        ) : null}
      </View>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Tu objetivo">
        <Texto rol="subtitulo">¿Qué quieres lograr primero?</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {objetivos.map((o) => (
            <Opcion
              key={o.valor}
              titulo={o.titulo}
              texto={o.texto}
              activa={b.objetivo === o.valor}
              alPresionar={() => cambiar({ objetivo: o.valor, vista: null })}
            />
          ))}
        </View>
        {errores.objetivo ? (
          <Texto rol="nota" tono="peligro">
            {errores.objetivo}
          </Texto>
        ) : null}
      </View>
      {b.experiencia && b.objetivo ? (
        <View
          style={{
            gap: 12,
            padding: 16,
            borderRadius: t.radio.lg,
            backgroundColor: t.c.superficie,
            borderWidth: 1,
            borderColor: t.c.borde,
          }}
        >
          <Texto rol="subtitulo">Te recomendamos la vista {recomendada}</Texto>
          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
            {(['sencilla', 'completa'] as const).map((op) => (
              <Pressable
                key={op}
                accessibilityRole="radio"
                accessibilityState={{ checked: elegida === op }}
                onPress={() => cambiar({ vista: op })}
                style={{
                  alignItems: 'center',
                  gap: 8,
                  padding: 8,
                  borderRadius: t.radio.lg,
                  borderWidth: 2,
                  borderColor: elegida === op ? t.c.primario : 'transparent',
                }}
              >
                <Miniatura vista={op} />
                <Texto rol="etiqueta" tono={elegida === op ? 'primario' : 'suave'}>
                  {op === 'sencilla' ? 'Vista sencilla' : 'Vista completa'}
                </Texto>
              </Pressable>
            ))}
          </View>
          <Texto rol="nota" tono="tenue" alinear="center">
            Las dos muestran tu mismo dinero. La cambias con un toque en Ajustes cuando quieras.
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

/** "Montos en pesos dominicanos y fechas con la hora de Santo Domingo." */
function resumenLugar(moneda: string, zona: string): string {
  let nombre = moneda;
  try {
    const n = new Intl.NumberFormat('es', {
      style: 'currency',
      currency: moneda,
      currencyDisplay: 'name',
    })
      .formatToParts(2)
      .find((x) => x.type === 'currency')?.value;
    if (n) nombre = n.toLowerCase();
  } catch {
    // Sin nombres de moneda se queda el código.
  }
  const ciudad = (zona.split('/').pop() ?? zona).replace(/_/g, ' ');
  return `Montos en ${nombre} y fechas con la hora de ${ciudad}.`;
}
