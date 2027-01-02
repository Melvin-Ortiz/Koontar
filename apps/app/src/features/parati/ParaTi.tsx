// "Para ti" en Inicio: dos o tres cosas que vale la pena ver hoy, cada una con su botón. La
// que se oculta no vuelve. Y arriba, el atajo para anotar escribiendo, hablando o con una foto.
import { useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { almacen } from '@/lib/almacen';
import { claves } from '@/lib/consultas';
import { useCategorias, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import type { EstadoTarjeta } from '@/lib/tipos';
import { BotonIcono, Enlace, Tarjeta, Texto } from '@/ui/componentes';
import { Pila } from '@/ui/crece';
import { simbolo, textoMonto } from '@/ui/dinero';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { usePreferencias } from '@/ui/preferencias';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { useCorreos } from '../anotar/datos';
import { useCobros } from '../cobros/datos';
import { useCostos } from '../costos/datos';
import { useHistoria } from '../historia/datos';
import { comoDictar, yaLoUso } from '../anotar/voz';
import { LEE_PDF } from '../importar/entorno';

import { hacerFichas, type Ficha } from './logica';

const CLAVE = 'koontar.parati.v1';

function leerOcultas(espacio: string): string[] {
  try {
    const x = JSON.parse(almacen.getItem(CLAVE) ?? '{}') as Record<string, string[]>;
    return x[espacio] ?? [];
  } catch {
    return [];
  }
}
function guardarOcultas(espacio: string, ids: string[]) {
  try {
    const x = JSON.parse(almacen.getItem(CLAVE) ?? '{}') as Record<string, string[]>;
    // Las viejas ya no pueden volver: con las últimas cien basta.
    almacen.setItem(CLAVE, JSON.stringify({ ...x, [espacio]: ids.slice(-100) }));
  } catch {
    // sin almacenamiento: se oculta hasta volver a abrir
  }
}

function useFichas(): Ficha[] {
  const { espacio, hoy, moneda } = useEspacio();
  const { ocultarMontos } = usePreferencias();
  const historia = useHistoria();
  const { cobros } = useCobros();
  const { costos } = useCostos();
  const categorias = useCategorias();
  const cuentas = useCuentas();
  const correos = useCorreos();
  const conCorte = (cuentas.data ?? []).filter((c) => c.tipo === 'tarjeta' && c.dia_corte);
  const tarjetas = useQueries({
    queries: conCorte.map((c) => ({
      queryKey: claves.tarjeta(c.id),
      queryFn: () => rpc<EstadoTarjeta>('estado_tarjeta', { p_cuenta: c.id }),
    })),
    combine: (r) => r.map((x) => x.data),
  });
  return useMemo(() => {
    if (!historia.data || !categorias.data || !cuentas.data) return [];
    const monedas = new Map(cuentas.data.map((c) => [c.id, c.moneda]));
    return hacerFichas({
      hoy,
      historia: historia.data,
      cobros,
      costos,
      categorias: categorias.data,
      tarjetas: cuentas.data
        .filter((c) => c.tipo === 'tarjeta' && c.dia_corte)
        .flatMap((c, i) => {
          const estado = tarjetas[i];
          return estado ? [{ id: c.id, nombre: c.nombre, moneda: c.moneda, estado }] : [];
        }),
      correos: correos.data?.length ?? 0,
      sinDictar: comoDictar() !== null && !yaLoUso(),
      monedaDe: (id) => monedas.get(id) ?? moneda,
      dinero: (m, de = moneda) =>
        ocultarMontos ? `${simbolo(de)} ••••` : textoMonto(m, de, { decimales: false }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    espacio.id,
    hoy,
    moneda,
    ocultarMontos,
    historia.data,
    categorias.data,
    cuentas.data,
    correos.data,
    cobros,
    costos,
    tarjetas,
  ]);
}

export function ParaTi() {
  const t = useTema();
  const v = useVentana();
  const { espacio } = useEspacio();
  const todas = useFichas();
  const [ocultas, setOcultas] = useState(() => leerOcultas(espacio.id));
  // En un teléfono, dos: Inicio tiene que caber en un par de pantallas.
  const visibles = todas
    .filter((f) => !ocultas.includes(f.id))
    .slice(0, v.clase === 'telefono' ? 2 : 3);
  if (visibles.length === 0) return null;
  const ocultar = (id: string) => {
    hapticos.toque();
    const x = [...ocultas.filter((y) => y !== id), id];
    setOcultas(x);
    guardarOcultas(espacio.id, x);
  };
  return (
    <Pila gap={t.esp.md}>
      <Texto rol="subtitulo" rolAccesible="header">
        Para ti
      </Texto>
      <Pila gap={t.esp.sm}>
        {visibles.map((f) => (
          <FichaParaTi key={f.id} f={f} alOcultar={() => ocultar(f.id)} />
        ))}
      </Pila>
    </Pila>
  );
}

function FichaParaTi({ f, alOcultar }: { f: Ficha; alOcultar: () => void }) {
  const t = useTema();
  const ir = () => router.push(f.accion.ruta as never);
  return (
    <Tarjeta estilo={{ paddingVertical: t.esp.md, paddingRight: t.esp.xs }}>
      <View style={{ flexDirection: 'row', gap: t.esp.md, alignItems: 'flex-start' }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: t.radio.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: f.tono === 'aviso' ? t.c.avisoSuave : t.c.primarioSuave,
          }}
        >
          <Icono
            nombre={f.icono}
            tamano={22}
            color={f.tono === 'aviso' ? t.c.aviso : t.c.primario}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto rol="cuerpoFuerte">{f.titulo}</Texto>
          <Texto rol="apoyo" tono="suave">
            {f.texto}
          </Texto>
          <View style={{ alignItems: 'flex-start' }}>
            <Enlace etiqueta={f.accion.etiqueta} alPresionar={ir} />
          </View>
        </View>
        <BotonIcono
          icono="x"
          etiqueta={`Ocultar: ${f.titulo}`}
          tono="suave"
          alPresionar={alOcultar}
        />
      </View>
    </Tarjeta>
  );
}

/** Parece un cuadro de texto porque eso es lo que abre: escribir, hablar o una foto. */
export function AtajoAnotar() {
  const t = useTema();
  const v = useVentana();
  const abrir = (con?: 'voz' | 'foto') => {
    hapticos.toque();
    router.push({ pathname: '/anotar', params: con ? { con } : {} } as never);
  };
  const voz = comoDictar() !== null;
  // Hablar es lo más rápido: el micrófono va lleno y de último, donde cae el pulgar.
  const boton = (icono: 'microphone' | 'camera', etiqueta: string, con: 'voz' | 'foto') => {
    const lleno = con === 'voz';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        onPress={() => abrir(con)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: lleno
            ? pressed || hovered
              ? t.c.accion
              : t.c.primario
            : pressed || hovered
              ? t.c.primarioSuave
              : 'transparent',
        })}
      >
        <Icono nombre={icono} tamano={24} color={lleno ? t.c.sobrePrimario : t.c.primario} />
      </Pressable>
    );
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: t.radio.lg,
        boxShadow: t.sombra.tarjeta,
        backgroundColor: t.c.superficie,
        paddingRight: t.esp.sm,
        minHeight: 60,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Anótalo por mí: escribe lo que gastaste"
        onPress={() => abrir()}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 60,
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          paddingLeft: t.esp.lg,
        }}
      >
        <Icono nombre="note-pencil" tamano={24} color={t.c.textoSuave} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto tono="suave" lineas={1}>
            {v.amplia
              ? `${voz ? 'Di' : 'Escribe'} qué gastaste: “500 de comida y 200 de pasaje”`
              : `${voz ? 'Dime' : 'Escribe'} qué gastaste`}
          </Texto>
        </View>
      </Pressable>
      {LEE_PDF ? boton('camera', 'Foto de una factura', 'foto') : null}
      {voz ? (
        <View style={{ marginLeft: 4 }}>{boton('microphone', 'Dictar un gasto', 'voz')}</View>
      ) : null}
    </View>
  );
}
