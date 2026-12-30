// Lo que Koontar ofrece al entrar: encender las notificaciones y, a quien ya volvió varias veces,
// instalarla. Una hoja cuando toca y, el resto de los días, una línea en Inicio.
import { aMensaje } from '@koontar/core';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useNotificaciones } from '@/features/ajustes/notificaciones';
import { useInstalar } from '@/features/instalar/instalar';
import { almacen } from '@/lib/almacen';
import { Aviso, Boton, BotonIcono, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { Hoja, useEmergente } from '@/ui/estructura';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import { ahoraNo, entrar, NUEVA, queOfrecer, type Memoria, type Oferta } from './logica';

const CLAVE = 'koontar.ofertas.v1';

function leer(): Memoria {
  try {
    return { ...NUEVA, ...(JSON.parse(almacen.getItem(CLAVE) ?? '{}') as Partial<Memoria>) };
  } catch {
    return NUEVA;
  }
}
function guardar(m: Memoria): Memoria {
  try {
    almacen.setItem(CLAVE, JSON.stringify(m));
  } catch {
    // Sin almacenamiento, vuelve a preguntar la próxima vez.
  }
  return m;
}

export type Ofertas = {
  hoja: Oferta | null;
  /** La línea de Inicio, cuando no sale la hoja. */
  linea: Oferta | null;
  encendiendo: boolean;
  /** Por qué no se encendieron: se dice en la hoja, que tapa los avisos breves. */
  fallo: string | null;
  encender: () => void;
  instalar: () => void;
  /** Con un botón, o con los pasos del equipo. */
  conBoton: boolean;
  dejar: (cual: Oferta) => void;
  quitarLinea: () => void;
};

export function useOfertas(): Ofertas {
  const emergente = useEmergente();
  const { estado, cambiar } = useNotificaciones();
  const instalacion = useInstalar();
  const [memoria, setMemoria] = useState(leer);
  const [ahora, setAhora] = useState(Date.now);
  const [sinLinea, setSinLinea] = useState(0);

  useEffect(() => {
    const visita = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setAhora(Date.now());
      setMemoria(guardar(entrar(leer(), Date.now())));
    };
    visita();
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', visita);
    return () => document.removeEventListener('visibilitychange', visita);
  }, []);

  const puede = { avisos: estado === 'apagadas', instalar: !!instalacion?.ofrecer };
  // Mientras el teléfono pregunta, la hoja sigue ahí: se sabe por qué sale esa ventana.
  const pidiendo = cambiar.isPending && !!cambiar.variables;
  const lista = estado !== null && memoria.visitas > 0;
  const hoja = !lista ? null : queOfrecer(memoria, puede, ahora);
  const dejar = (cual: Oferta) => setMemoria(guardar(ahoraNo(leer(), cual, Date.now())));

  return {
    hoja: pidiendo && memoria.hoja !== memoria.visitas ? 'avisos' : hoja,
    linea:
      !lista || hoja || sinLinea === memoria.visitas
        ? null
        : puede.avisos
          ? 'avisos'
          : puede.instalar && memoria.visitas > 1
            ? 'instalar'
            : null,
    encendiendo: cambiar.isPending,
    fallo: cambiar.isError ? aMensaje(cambiar.error) : null,
    encender: () =>
      cambiar.mutate(true, {
        onSuccess: () => {
          if (Notification.permission === 'granted') emergente('Notificaciones encendidas');
          else {
            dejar('avisos');
            emergente('Cuando quieras, enciéndelas en Ajustes, Avisos');
          }
        },
        onError: (e) => (hoja ? undefined : emergente(aMensaje(e), { error: true })),
      }),
    conBoton: instalacion?.como.modo === 'boton',
    instalar: () => {
      dejar('instalar');
      if (instalacion?.como.modo === 'boton') void instalacion.instalar();
      else router.push('/instalar' as never);
    },
    dejar,
    quitarLinea: () => setSinLinea(memoria.visitas),
  };
}

export function HojaOferta({
  o,
  ejemplo,
}: {
  o: Ofertas;
  ejemplo: { titulo: string; cuerpo: string };
}) {
  return (
    <>
      <HojaDe
        visible={o.hoja === 'avisos'}
        titulo="¿Te avisamos antes de cada pago?"
        boton="Encender notificaciones"
        icono="bell"
        cargando={o.encendiendo}
        fallo={o.fallo}
        alAceptar={o.encender}
        alDejar={() => o.dejar('avisos')}
        muestra={ejemplo}
        etiqueta={`Ejemplo: ${ejemplo.titulo}. ${ejemplo.cuerpo}`}
      >
        Una vez al día, y solo si hay algo. Tú eliges cuáles.
      </HojaDe>
      <HojaDe
        visible={o.hoja === 'instalar'}
        titulo="Lleva Koontar en tu pantalla"
        boton={o.conBoton ? 'Instalar' : 'Ver cómo'}
        icono="download"
        alAceptar={o.instalar}
        alDejar={() => o.dejar('instalar')}
        muestra={{ titulo: 'Koontar', cuerpo: 'Se abre como una app más.' }}
      >
        Abre también sin internet. No ocupa casi nada.
      </HojaDe>
    </>
  );
}

function HojaDe({
  visible,
  titulo,
  boton,
  icono,
  cargando,
  fallo,
  alAceptar,
  alDejar,
  muestra,
  etiqueta,
  children,
}: {
  visible: boolean;
  titulo: string;
  boton: string;
  icono: NombreIcono;
  cargando?: boolean;
  fallo?: string | null;
  alAceptar: () => void;
  alDejar: () => void;
  muestra: { titulo: string; cuerpo: string };
  etiqueta?: string;
  children: ReactNode;
}) {
  const t = useTema();
  return (
    <Hoja
      corta
      visible={visible}
      alCerrar={alDejar}
      titulo={titulo}
      pie={
        <View style={{ gap: t.esp.xs }}>
          <Boton
            etiqueta={boton}
            icono={icono}
            ancho
            tamano="lg"
            cargando={cargando}
            alPresionar={alAceptar}
          />
          <Boton etiqueta="Ahora no" variante="fantasma" ancho alPresionar={alDejar} />
        </View>
      }
    >
      <View
        accessible
        accessibilityLabel={etiqueta}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.esp.md,
          padding: t.esp.md,
          borderRadius: t.radio.lg,
          backgroundColor: t.c.superficie,
          boxShadow: t.sombra.flotante,
        }}
      >
        <Image
          source={{ uri: '/iconos/koontar-192.png' }}
          style={{ width: 40, height: 40, borderRadius: 10 }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" lineas={1}>
            {muestra.titulo}
          </Texto>
          <Texto rol="etiqueta" tono="suave" lineas={2}>
            {muestra.cuerpo}
          </Texto>
        </View>
      </View>
      {fallo ? <Aviso tono="peligro">{fallo}</Aviso> : <Texto tono="suave">{children}</Texto>}
    </Hoja>
  );
}

/** En Inicio, los días en que no sale la hoja. */
export function LineaOferta({ o }: { o: Ofertas }) {
  const t = useTema();
  if (!o.linea) return null;
  const avisos = o.linea === 'avisos';
  return (
    <Tarjeta estilo={{ paddingVertical: 10, paddingRight: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FichaIcono nombre={avisos ? 'bell' : 'device-mobile'} tono="primario" />
        <Texto rol="cuerpoFuerte" lineas={2} estilo={{ flex: 1, minWidth: 0 }}>
          {avisos ? 'Recibe tus avisos' : 'Instala Koontar'}
        </Texto>
        <Boton
          etiqueta={avisos ? 'Encender' : o.conBoton ? 'Instalar' : 'Ver cómo'}
          tamano="sm"
          variante="secundario"
          cargando={avisos && o.encendiendo}
          alPresionar={avisos ? o.encender : o.instalar}
        />
        <BotonIcono icono="x" tono="suave" etiqueta="Quitar por hoy" alPresionar={o.quitarLinea} />
      </View>
    </Tarjeta>
  );
}
