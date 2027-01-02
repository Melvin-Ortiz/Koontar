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
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import { rpc, supabase } from '@/lib/supabase';
import { Aviso, Campo, CampoFecha, Seccion, Segmentado, Tarjeta } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import {
  Apartado,
  Apartados,
  DosColumnas,
  FichasElegir,
  FilaElegir,
  PanelMonto,
  PieFormulario,
} from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  aporteMensual,
  fechaLimite,
  TIPOS_META,
  tipoMeta,
  validarMeta,
  type TipoMetaUI,
} from '@/features/plan/logica';
import { saldoDe } from '@/features/patrimonio/ElegirCuenta';
import { CaminoMeta } from '@/features/plan/CaminoMeta';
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
  const v = useVentana();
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
  const [nombre, setNombre] = useState(params.nombre?.slice(0, LARGO_NOMBRE) || info.nombre);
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

  function elegirTipo(cual: TipoMetaUI) {
    const anterior = TIPOS_META.find((x) => x.valor === tipo)!;
    const nuevo = TIPOS_META.find((x) => x.valor === cual)!;
    setTipo(cual);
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
          : `Meta "${corto(nombre.trim())}" creada`,
        { error: !!r.aviso },
      );
      router.replace(`/meta/${r.id}`);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  const d = (m: string) => textoMonto(m, moneda, { decimales: false });
  const meta = leerEntrada(objetivo);
  const ya = leerEntrada(inicial) ?? '0';
  const yaLlega = !!meta && comparar(ya, meta) >= 0;
  const efecto = !meta
    ? AYUDA[tipo]
    : aporte
      ? `Aparta ${d(aporte)} cada mes hasta ${fechas.nombreMes(fecha!)}.`
      : yaLlega
        ? 'Ya tienes lo que querías juntar.'
        : 'Ponle una fecha y te decimos cuánto apartar al mes.';

  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={-6}
      titulo="Cuánto quieres juntar"
      valor={objetivo}
      alEscribir={setObjetivo}
      alEnviar={() => void guardar()}
      moneda={moneda}
      error={err.objetivo}
      efecto={{ texto: efecto }}
    />
  );
  const paraQue = (
    <Apartado titulo="¿Para qué es?">
      <FichasElegir
        etiqueta="Tipo de meta"
        llenar
        opciones={TIPOS_META.map((x) => ({
          valor: x.valor,
          titulo: x.etiqueta,
          detalle: v.amplia ? AYUDA[x.valor] : undefined,
          icono: x.icono as NombreIcono,
        }))}
        elegidas={[tipo]}
        alElegir={elegirTipo}
      />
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
          titulo={`Tu ${corto(cara.nombre)} cobra ${cara.tasaAnual} % al año`}
          accion={{ etiqueta: 'Ver cómo salir de ella', alPresionar: () => router.push('/deudas') }}
        >
          Pagarla primero te rinde más que ahorrar para otra cosa.
        </Aviso>
      ) : null}
    </Apartado>
  );
  const comoSeLlama = (
    <View style={{ gap: t.esp.lg }}>
      <Campo
        etiqueta="Nombre"
        tipo="titulo"
        obligatorio
        value={nombre}
        onChangeText={setNombre}
        maxLength={LARGO_NOMBRE}
        placeholder={tipo === 'compra' ? 'Nevera nueva' : 'Mi meta'}
        error={err.nombre}
      />
      {completa ? <SelectorIcono valor={icono} alCambiar={setIcono} /> : null}
    </View>
  );
  const cuandoYComo = (
    <Apartado
      titulo="¿Para cuándo?"
      guia={GUIAS.paraCuando}
      error={atajo === 'otra' ? undefined : err.fecha}
    >
      <Segmentado
        etiqueta="¿Para cuándo?"
        ancho
        valor={atajo}
        alCambiar={setAtajo}
        opciones={[
          { valor: 'ninguna', etiqueta: 'Sin fecha' },
          { valor: '3', etiqueta: '3 meses' },
          { valor: '6', etiqueta: '6 meses' },
          { valor: '12', etiqueta: '1 año' },
          { valor: 'otra', etiqueta: 'Otra' },
        ]}
      />
      {atajo === 'otra' ? (
        <CampoFecha
          etiqueta="Fecha límite"
          value={fechaEscrita}
          onChangeText={setFechaEscrita}
          placeholder={fechas.sumarMeses(hoy, 8)}
          error={err.fecha}
        />
      ) : null}
      <CaminoMeta objetivo={meta} llevas={ya} fecha={fecha} hoy={hoy} moneda={moneda} />
    </Apartado>
  );
  const loQueTienes = (
    <Apartado titulo="¿Ya la empezaste?" guia={GUIAS.apartarAhora} opcional>
      <Campo
        etiqueta="Cuánto llevas ya"
        moneda={moneda}
        value={inicial}
        onChangeText={setInicial}
        placeholder="0.00"
        error={err.inicial}
      />
      {noEsta ? (
        <Aviso
          titulo="Ese dinero todavía no está en Koontar"
          accion={{
            etiqueta: 'Agregar la cuenta donde está',
            alPresionar: () => router.push('/cuenta/nueva'),
          }}
        >
          {`${donde ? `En ${corto(donde.nombre)}` : 'En tus cuentas para gastar'} hay ${d(hay)}. Agrega la cuenta donde lo guardas y elígela abajo.`}
        </Aviso>
      ) : null}
    </Apartado>
  );
  const dondeSeGuarda = (caja: boolean) => (
    <FilaElegir
      caja={caja}
      etiqueta="Dónde se guarda"
      vacio="Se queda en mis cuentas"
      icono="wallet"
      opciones={[
        {
          valor: 'ninguna',
          titulo: 'Se queda en mis cuentas',
          detalle: v.amplia ? 'Baja lo que puedes gastar' : undefined,
          icono: 'wallet' as NombreIcono,
        },
        ...guardables.map((c) => ({
          valor: c.id,
          titulo: c.nombre,
          detalle: saldoDe(c),
          icono: iconoCuenta(c),
        })),
      ]}
      valor={cuentaId ?? 'ninguna'}
      alElegir={(id) => setCuentaId(id === 'ninguna' ? null : id)}
    />
  );
  const alcanza = aporte ? (
    <AlcanceMeta
      aporte={aporte}
      falta={restar(meta!, ya)}
      alCambiarFecha={(f) => {
        setAtajo('otra');
        setFechaEscrita(f);
      }}
    />
  ) : null;
  const pie = (
    <PieFormulario
      titular={
        !meta
          ? 'Escribe cuánto quieres juntar'
          : !nombre.trim()
            ? 'Ponle un nombre'
            : `${corto(nombre.trim())}: ${d(meta)}`
      }
      detalle={
        aporte
          ? `${d(aporte)} al mes · Hasta el ${fechaLarga(fecha!)}`
          : fecha
            ? `Hasta el ${fechaLarga(fecha)}`
            : 'Sin fecha límite'
      }
      boton="Crear meta"
      alGuardar={() => void guardar()}
      cargando={crear.isPending}
      error={error}
    />
  );
  const cabecera = (
    <Cabecera
      titulo="Nueva meta"
      subtitulo={v.amplia ? 'Lo que quieres, con su plan para llegar' : undefined}
      volver
    />
  );

  if (v.grande)
    return (
      <Pantalla pie={pie}>
        {cabecera}
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {monto(false)}
              <Apartados>
                {paraQue}
                {comoSeLlama}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                {cuandoYComo}
                <View style={{ gap: t.esp.lg }}>
                  {loQueTienes}
                  {dondeSeGuarda(true)}
                </View>
              </Apartados>
            </Tarjeta>
          }
        />
        {alcanza}
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario" pie={pie}>
      {cabecera}
      {monto(true)}
      <Tarjeta>{cuandoYComo}</Tarjeta>
      {alcanza}
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {paraQue}
        {comoSeLlama}
      </Tarjeta>
      <Tarjeta>{loQueTienes}</Tarjeta>
      <Seccion>{dondeSeGuarda(false)}</Seccion>
    </Pantalla>
  );
}
