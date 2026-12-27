// Crear una meta: tipo (fondo de emergencia, viaje, compra, deuda u otra), nombre, cuánto,
// para cuándo y dónde se guarda. Muestra cuánto apartar al mes y permite apartar algo ya.
import { aMensaje, comparar, fechas, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { escribir, useAccion, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { rpc, supabase } from '@/lib/supabase';
import { Aviso, Boton, Campo, Chips, MensajeError, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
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

type Atajo = 'ninguna' | '3' | '6' | '12' | 'otra';

const AYUDA: Record<TipoMetaUI, string> = {
  emergencia:
    'Dinero para un imprevisto: una enfermedad, perder el trabajo o una reparación. Lo ideal son tres a seis meses de tus gastos.',
  viaje: 'Pasajes, hotel y gastos del viaje. Ponle fecha para saber cuánto apartar cada mes.',
  compra: 'Algo que quieres comprar sin endeudarte: un celular, una nevera, un carro.',
  deuda: 'Junta dinero para saldar una deuda de una vez o hacer un abono grande.',
  otro: 'Cualquier cosa para la que quieras ahorrar.',
};

export default function NuevaMeta() {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, completa, hoy, moneda } = useEspacio();
  const params = useLocalSearchParams<{ tipo?: string; objetivo?: string }>();
  const cuentas = useCuentas();
  const inicialTipo = tipoMeta(params.tipo);
  const info = TIPOS_META.find((x) => x.valor === inicialTipo)!;
  const [tipo, setTipo] = useState<TipoMetaUI>(inicialTipo);
  const [nombre, setNombre] = useState(info.nombre);
  const [icono, setIcono] = useState<string>(info.icono);
  const [objetivo, setObjetivo] = useState(
    params.objetivo ? (leerEntrada(params.objetivo) ?? '') : '',
  );
  const [atajo, setAtajo] = useState<Atajo>(inicialTipo === 'emergencia' ? 'ninguna' : '6');
  const [fechaEscrita, setFechaEscrita] = useState('');
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [inicial, setInicial] = useState('');
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const solicitud = useRef(nuevaSolicitud());

  const fecha = fechaLimite(atajo, fechaEscrita, hoy);
  const errores = validarMeta({ nombre, objetivo, fecha, atajoFecha: atajo, inicial }, hoy);
  const err = mostrarErrores ? errores : {};
  const aporte = aporteMensual(objetivo, leerEntrada(inicial) ?? '0', fecha, hoy, hoy);
  const guardables = (cuentas.data ?? []).filter(
    (c) =>
      ['efectivo', 'banco', 'ahorro', 'certificado', 'inversion'].includes(c.tipo) &&
      c.moneda === moneda,
  );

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
          p_nota: 'Primer aporte',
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
          ? `Meta creada, pero el primer aporte no se guardó: ${r.aviso}`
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
      <Cabecera titulo="Nueva meta" subtitulo="Aparta dinero para algo que quieres" volver />

      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          ¿Para qué es?
        </Texto>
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

      <Campo
        etiqueta="Nombre"
        value={nombre}
        onChangeText={setNombre}
        maxLength={40}
        placeholder={tipo === 'compra' ? 'Nevera nueva' : 'Mi meta'}
        error={err.nombre}
      />

      <Campo
        etiqueta={`Cuánto quieres juntar (${moneda})`}
        value={objetivo}
        onChangeText={setObjetivo}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={err.objetivo}
        ayuda={
          params.objetivo && tipo === 'emergencia'
            ? 'Te sugerimos tres meses de lo que sueles gastar. Puedes cambiarlo.'
            : undefined
        }
      />

      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          ¿Para cuándo?
        </Texto>
        <Chips
          etiqueta="Fecha límite"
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
          <Campo
            etiqueta="Fecha límite (AAAA-MM-DD)"
            value={fechaEscrita}
            onChangeText={setFechaEscrita}
            maxLength={10}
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
            Fecha límite: {fechaLarga(fecha)}.
          </Texto>
        ) : null}
      </View>

      {aporte ? (
        <Aviso tono="exito" titulo="Aporte sugerido">
          Aparta unos {textoMonto(aporte, moneda, { decimales: false })} cada mes para llegar a
          tiempo.
        </Aviso>
      ) : fecha === null && leerEntrada(objetivo) ? (
        <Aviso titulo="Sin fecha límite">
          Sin fecha no podemos sugerirte cuánto apartar al mes, pero verás tu avance igual.
        </Aviso>
      ) : null}

      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          ¿Dónde guardas este dinero?
        </Texto>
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
            ? 'El dinero apartado sigue en esa cuenta, pero ya no cuenta como disponible para gastar.'
            : 'Lo que apartes se descuenta de lo disponible para gastar en Inicio, aunque siga en tus cuentas.'}
        </Texto>
      </View>

      <Campo
        etiqueta="Apartar algo ahora (opcional)"
        value={inicial}
        onChangeText={setInicial}
        keyboardType="decimal-pad"
        placeholder="0.00"
        error={err.inicial}
        ayuda="Si ya tienes algo guardado para esto, escríbelo aquí."
      />
      {leerEntrada(inicial) && leerEntrada(objetivo) && !err.inicial ? (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
          <Texto rol="etiqueta" tono="suave">
            Empiezas con
          </Texto>
          <Monto valor={leerEntrada(inicial)} moneda={moneda} decimales={false} />
        </View>
      ) : null}

      {completa ? <SelectorIcono valor={icono} alCambiar={setIcono} /> : null}
      <View style={{ height: t.esp.sm }} />
    </Pantalla>
  );
}
