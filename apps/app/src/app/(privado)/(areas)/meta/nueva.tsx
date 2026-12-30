// Crear una meta: tipo (fondo de emergencia, viaje, compra, deuda u otra), nombre, cuánto,
// para cuándo y dónde se guarda. Muestra cuánto apartar al mes y permite apartar algo ya.
import { aMensaje, comparar, fechas, leerEntrada, restar, sumar } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { escribir, useAccion, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { rpc, supabase } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Campo,
  Chips,
  MensajeError,
  Texto,
  CampoFecha,
  Etiqueta,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import {
  aporteMensual,
  fechaLimite,
  TIPOS_META,
  tipoMeta,
  validarMeta,
  type TipoMetaUI,
} from '@/features/plan/logica';
import { fechaLarga, iconoCuenta, SelectorIcono } from '@/features/plan/ui';
import { AlcanceMeta } from '@/features/ruta/AlcanceMeta';
import { useDeudas } from '@/features/ruta/datos';

type Atajo = 'ninguna' | '3' | '6' | '12' | 'otra';

const AYUDA: Record<TipoMetaUI, string> = {
  emergencia: 'Tres a seis meses de tus gastos.',
  viaje: 'Pasajes, hotel y gastos.',
  compra: 'Sin endeudarte.',
  deuda: 'Sáldala de una vez.',
  otro: 'Lo que quieras.',
};

export default function NuevaMeta() {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, completa, hoy, moneda } = useEspacio();
  const params = useLocalSearchParams<{
    tipo?: string;
    objetivo?: string;
    nombre?: string;
    fecha?: string;
  }>();
  const cuentas = useCuentas();
  const inicialTipo = tipoMeta(params.tipo);
  const info = TIPOS_META.find((x) => x.valor === inicialTipo)!;
  const [tipo, setTipo] = useState<TipoMetaUI>(inicialTipo);
  const [nombre, setNombre] = useState(params.nombre?.slice(0, 40) || info.nombre);
  const [icono, setIcono] = useState<string>(info.icono);
  const [objetivo, setObjetivo] = useState(
    params.objetivo ? (leerEntrada(params.objetivo) ?? '') : '',
  );
  const [atajo, setAtajo] = useState<Atajo>(
    params.fecha ? 'otra' : inicialTipo === 'emergencia' ? 'ninguna' : '6',
  );
  const [fechaEscrita, setFechaEscrita] = useState(params.fecha ?? '');
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [inicial, setInicial] = useState('');
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const solicitud = useRef(nuevaSolicitud());

  const fecha = fechaLimite(atajo, fechaEscrita, hoy);
  const errores = validarMeta({ nombre, objetivo, fecha, atajoFecha: atajo, inicial }, hoy);
  const err = mostrarErrores ? errores : {};
  const aporte = aporteMensual(objetivo, leerEntrada(inicial) ?? '0', fecha, hoy, hoy);
  const lista = useDeudas().data?.deudas ?? [];
  // Ningún ahorro paga tanto como cobra una deuda cara. Solo se dice de tasas que puso la persona.
  const cara = lista
    .filter((d) => d.tieneTasa && d.tasaAnual >= 25)
    .sort((a, b) => b.tasaAnual - a.tasaAnual)[0];
  const guardables = (cuentas.data ?? []).filter(
    (c) =>
      ['efectivo', 'banco', 'ahorro', 'certificado', 'inversion'].includes(c.tipo) &&
      c.moneda === moneda,
  );

  // Lo que ya se lleva tiene que estar en alguna cuenta: si no, no se puede reservar.
  const donde = guardables.find((c) => c.id === cuentaId);
  const hay = donde
    ? donde.saldo
    : sumar((cuentas.data ?? []).filter((c) => c.disponible).map((c) => c.valor_base ?? '0'));
  const llevas = leerEntrada(inicial);
  const noEsta = !!cuentas.data && !!llevas && comparar(llevas, hay) > 0;

  function elegirTipo(v: TipoMetaUI) {
    const anterior = TIPOS_META.find((x) => x.valor === tipo)!;
    const nuevo = TIPOS_META.find((x) => x.valor === v)!;
    setTipo(v);
    if (nombre.trim() === '' || nombre === anterior.nombre) setNombre(nuevo.nombre);
    if (icono === anterior.icono) setIcono(nuevo.icono);
  }

  const crear = useAccion(async () => {
    const fila = await escribir<{ id: string }>(
      supabase
        .from('metas')
        .insert({
          espacio_id: espacio.id,
          nombre: nombre.trim(),
          tipo: TIPOS_META.find((x) => x.valor === tipo)!.db,
          objetivo: leerEntrada(objetivo),
          fecha_objetivo: fecha,
          cuenta_id: cuentaId,
          icono,
          destacada: tipo === 'emergencia',
        })
        .select('id')
        .single(),
    );
    if (!fila) throw new Error('meta_invalida');
    const ini = leerEntrada(inicial);
    if (ini && comparar(ini, '0') > 0) {
      try {
        await rpc('mover_meta', {
          p_meta: fila.id,
          p_monto: ini,
          p_solicitud: solicitud.current,
          p_nota: 'Lo que ya llevaba',
        });
      } catch (e) {
        // La meta quedó creada; se avisa que el primer aporte no entró.
        return { id: fila.id, aviso: aMensaje(e) };
      }
    }
    return { id: fila.id, aviso: null as string | null };
  });

  async function guardar() {
    setMostrarErrores(true);
    if (Object.keys(errores).length > 0) {
      hapticos.aviso();
      return;
    }
    setError(null);
    try {
      const r = await crear.mutateAsync(undefined);
      hapticos.exito();
      emergente(
        r.aviso
          ? `Meta creada, pero sin lo que llevabas: ${r.aviso}`
          : `Meta "${nombre.trim()}" creada`,
        { error: !!r.aviso },
      );
      router.replace(`/meta/${r.id}`);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  return (
    <Pantalla
      ancho="formulario"
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Crear meta"
            ancho
            tamano="lg"
            cargando={crear.isPending}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      <Cabecera titulo="Nueva meta" volver />

      <View style={{ gap: 8 }}>
        <Etiqueta>¿Para qué es?</Etiqueta>
        <Chips
          etiqueta="Tipo de meta"
          opciones={TIPOS_META.map((x) => ({
            valor: x.valor,
            etiqueta: x.etiqueta,
            icono: x.icono as NombreIcono,
          }))}
          activos={[tipo]}
          alCambiar={elegirTipo}
        />
        <Texto rol="nota" tono="tenue">
          {AYUDA[tipo]}
        </Texto>
      </View>
      {tipo === 'deuda' && lista.length > 0 ? (
        <Aviso
          titulo="Para tus deudas hay una ruta lista"
          accion={{ etiqueta: 'Abrir Salir de deudas', alPresionar: () => router.push('/deudas') }}
        >
          Pagar poco a poco cuesta menos que juntar el dinero aparte: la deuda sigue cobrando
          intereses.
        </Aviso>
      ) : tipo !== 'emergencia' && cara ? (
        <Aviso
          titulo={`Tu ${cara.nombre} cobra ${cara.tasaAnual} % al año`}
          accion={{ etiqueta: 'Ver cómo salir de ella', alPresionar: () => router.push('/deudas') }}
        >
          Pagarla primero te rinde más que ahorrar para otra cosa.
        </Aviso>
      ) : null}

      <Campo
        etiqueta="Nombre"
        tipo="titulo"
        obligatorio
        value={nombre}
        onChangeText={setNombre}
        maxLength={40}
        placeholder={tipo === 'compra' ? 'Nevera nueva' : 'Mi meta'}
        error={err.nombre}
      />

      <Campo
        etiqueta="Cuánto quieres juntar"
        moneda={moneda}
        obligatorio
        guia={GUIAS.objetivo}
        value={objetivo}
        onChangeText={setObjetivo}
        placeholder="0.00"
        error={err.objetivo}
        ayuda={
          params.objetivo && tipo === 'emergencia'
            ? 'Tres meses de lo que sueles gastar.'
            : undefined
        }
      />

      <Campo
        etiqueta="Cuánto llevas ya (opcional)"
        moneda={moneda}
        guia={GUIAS.apartarAhora}
        value={inicial}
        onChangeText={setInicial}
        placeholder="0.00"
        error={err.inicial}
        ayuda="Si ya la empezaste, sigues desde ahí."
      />
      {noEsta ? (
        <Aviso
          titulo="Ese dinero todavía no está en Koontar"
          accion={{
            etiqueta: 'Agregar la cuenta donde está',
            alPresionar: () => router.push('/cuenta/nueva'),
          }}
        >
          {`${donde ? `En ${donde.nombre}` : 'En tus cuentas para gastar'} hay ${textoMonto(hay, moneda, { decimales: false })}. Agrega la cuenta donde lo guardas y elígela abajo.`}
        </Aviso>
      ) : null}

      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.paraCuando}>¿Para cuándo?</Etiqueta>
        <Chips
          etiqueta="¿Para cuándo?"
          opciones={[
            { valor: 'ninguna', etiqueta: 'Sin fecha' },
            { valor: '3', etiqueta: 'En 3 meses' },
            { valor: '6', etiqueta: 'En 6 meses' },
            { valor: '12', etiqueta: 'En un año' },
            { valor: 'otra', etiqueta: 'Otra fecha', icono: 'calendar' },
          ]}
          activos={[atajo]}
          alCambiar={(a) => setAtajo(a as Atajo)}
        />
        {atajo === 'otra' ? (
          <CampoFecha
            etiqueta="Fecha límite"
            value={fechaEscrita}
            onChangeText={setFechaEscrita}
            placeholder={fechas.sumarMeses(hoy, 8)}
            error={err.fecha}
          />
        ) : err.fecha ? (
          <Texto rol="nota" tono="peligro">
            {err.fecha}
          </Texto>
        ) : null}
        {fecha && !err.fecha ? (
          <Texto rol="nota" tono="tenue">
            {`Fecha límite: ${fechaLarga(fecha)}.${aporte ? ` Aparta unos ${textoMonto(aporte, moneda, { decimales: false })} cada mes.` : ''}`}
          </Texto>
        ) : null}
      </View>

      {aporte ? (
        <AlcanceMeta
          aporte={aporte}
          falta={restar(leerEntrada(objetivo)!, leerEntrada(inicial) ?? '0')}
          alCambiarFecha={(f) => {
            setAtajo('otra');
            setFechaEscrita(f);
          }}
        />
      ) : fecha === null && leerEntrada(objetivo) ? (
        <Aviso titulo="Sin fecha límite">Con una fecha te decimos cuánto apartar al mes.</Aviso>
      ) : null}

      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.dondeGuardas}>¿Dónde guardas este dinero?</Etiqueta>
        <Chips
          etiqueta="Cuenta donde se guarda"
          opciones={[
            {
              valor: 'ninguna',
              etiqueta: 'Lo aparto de lo disponible',
              icono: 'wallet' as NombreIcono,
            },
            ...guardables.map((c) => ({ valor: c.id, etiqueta: c.nombre, icono: iconoCuenta(c) })),
          ]}
          activos={[cuentaId ?? 'ninguna']}
          alCambiar={(id) => setCuentaId(id === 'ninguna' ? null : id)}
        />
        <Texto rol="nota" tono="tenue">
          {cuentaId
            ? 'Sigue en esa cuenta, reservado para esto.'
            : 'Se descuenta de lo que puedes gastar.'}
        </Texto>
      </View>

      {completa ? <SelectorIcono valor={icono} alCambiar={setIcono} /> : null}
      <View style={{ height: t.esp.sm }} />
    </Pantalla>
  );
}
