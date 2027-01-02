// Crear o cambiar un viaje: nombre, moneda del destino, presupuesto y fechas.
import { aMensaje, convertir, fechas, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import { GUIAS } from '@/features/ayuda/guias';
import { ElegirMoneda } from '@/features/monedas/ElegirMoneda';
import { rangoFechas } from '@/features/viajes/logica';
import { PaseViaje } from '@/features/viajes/PaseViaje';
import { useAccion, useMonedas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import { rpc } from '@/lib/supabase';
import type { Viaje } from '@/lib/tipos';
import { Campo, CampoFecha, Esqueleto, Segmentado, Tarjeta, Etiqueta } from '@/ui/componentes';
import { simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { Apartado, Apartados, BotonLista, DosColumnas, PieFormulario } from '@/ui/formulario';
import { Puntos, type Punto } from '@/ui/fichas';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function NuevoViaje() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const viajes = useViajes();
  if (id && viajes.isPending)
    return (
      <Pantalla ancho="formulario">
        <Cabecera titulo="Viaje" volver />
        <Esqueleto alto={240} />
      </Pantalla>
    );
  return <Formulario key={id ?? 'nuevo'} viaje={viajes.data?.find((x) => x.id === id)} />;
}

function Formulario({ viaje }: { viaje?: Viaje }) {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, moneda: base, hoy } = useEspacio();
  const catalogo = useMonedas();
  const { tasaDe } = useCambio();
  const [nombre, setNombre] = useState(viaje?.nombre ?? '');
  const [moneda, setMoneda] = useState(viaje?.moneda ?? (base === 'USD' ? 'EUR' : 'USD'));
  const [presupuesto, setPresupuesto] = useState(viaje?.presupuesto?.replace(/\.00$/, '') ?? '');
  const [desde, setDesde] = useState(viaje?.desde ?? hoy);
  const [hasta, setHasta] = useState(viaje?.hasta ?? fechas.sumarDias(hoy, 6));
  const [eligiendo, setEligiendo] = useState(false);
  const [verErrores, setVerErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guardar = useAccion((p: Record<string, unknown>) => rpc<string>('guardar_viaje', { p }));

  const monto = presupuesto.trim() ? leerEntrada(presupuesto) : null;
  const errores = {
    nombre: nombre.trim() ? undefined : 'Ponle un nombre.',
    presupuesto: presupuesto.trim() && !monto ? 'Ese monto no es válido.' : undefined,
    hasta:
      fechas.esFecha(desde) && fechas.esFecha(hasta) && hasta >= desde
        ? undefined
        : 'El regreso va después de la salida.',
  };
  const err = verErrores
    ? errores
    : { nombre: undefined, presupuesto: undefined, hasta: undefined };

  const alGuardar = async () => {
    setVerErrores(true);
    if (Object.values(errores).some(Boolean)) return hapticos.aviso();
    setError(null);
    try {
      const id = await guardar.mutateAsync({
        id: viaje?.id,
        espacio_id: espacio.id,
        nombre: nombre.trim(),
        moneda,
        presupuesto: monto,
        desde,
        hasta,
      });
      hapticos.exito();
      emergente(viaje ? 'Viaje actualizado' : `${corto(nombre.trim())} está listo`);
      if (viaje && router.canGoBack()) router.back();
      else router.replace(`/viaje/${id}` as never);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  const nombreMoneda = catalogo.data?.find((m) => m.codigo === moneda)?.nombre ?? moneda;
  const dias = errores.hasta ? null : fechas.diasEntre(desde, hasta) + 1;
  const tasa = moneda === base ? null : tasaDe(moneda);
  const duracion = dias === 3 ? '3' : dias === 7 ? '7' : dias === 15 ? '15' : 'otra';

  const pase = (
    <PaseViaje
      nombre={nombre.trim()}
      desde={desde}
      hasta={hasta}
      hoy={hoy}
      dias={dias}
      presupuesto={monto}
      moneda={moneda}
      enBase={
        monto && tasa ? textoMonto(convertir(monto, tasa, '1'), base, { decimales: false }) : null
      }
    />
  );
  const destino = (
    <Campo
      etiqueta="A dónde"
      tipo="titulo"
      obligatorio
      autoFocus={v.grande && !viaje}
      value={nombre}
      onChangeText={setNombre}
      placeholder="Nueva York"
      maxLength={LARGO_NOMBRE}
      error={err.nombre}
    />
  );
  const cuando = (
    <Apartado titulo="Fechas del viaje">
      <View style={{ flexDirection: v.clase === 'telefono' ? 'column' : 'row', gap: t.esp.lg }}>
        <View style={{ flex: v.clase === 'telefono' ? undefined : 1 }}>
          <CampoFecha
            etiqueta="Sales"
            value={desde}
            onChangeText={(x) => {
              setDesde(x);
              // El regreso se mueve con la salida: el viaje dura lo mismo.
              if (dias && fechas.esFecha(x)) setHasta(fechas.sumarDias(x, dias - 1));
            }}
          />
        </View>
        <View style={{ flex: v.clase === 'telefono' ? undefined : 1 }}>
          <CampoFecha
            etiqueta="Regresas"
            value={hasta}
            onChangeText={setHasta}
            min={desde}
            error={err.hasta}
          />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Etiqueta>¿Cuántos días?</Etiqueta>
        <Segmentado
          etiqueta="Cuántos días dura el viaje"
          ancho
          valor={duracion}
          alCambiar={(x) => {
            if (x !== 'otra') setHasta(fechas.sumarDias(desde, Number(x) - 1));
          }}
          opciones={[
            { valor: '3', etiqueta: '3 días' },
            { valor: '7', etiqueta: 'Una semana' },
            { valor: '15', etiqueta: '15 días' },
            // Lo que dura con las fechas elegidas a mano. Sin eso no hay nada que tocar.
            ...(duracion === 'otra' && dias
              ? [{ valor: 'otra' as const, etiqueta: dias === 1 ? '1 día' : `${dias} días` }]
              : []),
          ]}
        />
      </View>
    </Apartado>
  );
  const dinero = (
    <Apartado titulo="¿Cuánto piensas gastar?" guia={GUIAS.presupuestoViaje} opcional>
      <View style={{ flexDirection: v.amplia ? 'row' : 'column', gap: v.amplia ? t.esp.lg : 12 }}>
        <View style={{ flex: v.amplia ? 1 : undefined }}>
          <Campo
            etiqueta="Presupuesto"
            moneda={moneda}
            value={presupuesto}
            onChangeText={(x) => setPresupuesto(x)}
            placeholder="1,000"
            error={err.presupuesto}
          />
        </View>
        <View style={{ flex: v.amplia ? 1.4 : undefined, justifyContent: 'flex-end' }}>
          <BotonLista
            icono="coins"
            etiqueta="Moneda del destino"
            valor={`${nombreMoneda} (${moneda})`}
            alPresionar={() => setEligiendo(true)}
          />
        </View>
      </View>
    </Apartado>
  );
  const ayudas: Punto[] = [
    {
      icono: 'coins',
      titulo: 'Anotas en su moneda',
      texto:
        moneda === base
          ? 'Y si pagas algo en otra, se convierte solo.'
          : `Escribes en ${simbolo(moneda)} y lo ves también en ${simbolo(base)}.`,
    },
    {
      icono: 'target',
      titulo: 'Sabes cuánto queda por día',
      texto: 'Se ajusta solo con lo que vas gastando.',
    },
    {
      icono: 'chart-bar',
      titulo: 'Al volver, las cuentas claras',
      texto: 'En qué se fue y cuánto costó de verdad.',
    },
  ];
  const pie = (
    <PieFormulario
      titular={nombre.trim() ? `${corto(nombre.trim())}, ${dias ?? 0} días` : 'Escribe a dónde vas'}
      detalle={errores.hasta ?? rangoFechas(desde, hasta, hoy)}
      boton={viaje ? 'Guardar cambios' : 'Crear viaje'}
      alGuardar={() => void alGuardar()}
      cargando={guardar.isPending}
      error={error}
    />
  );
  const cabecera = (
    <Cabecera
      titulo={viaje ? 'Editar viaje' : 'Nuevo viaje'}
      subtitulo={v.amplia ? 'Tu dinero del viaje, aparte del de la casa' : undefined}
      volver
    />
  );
  const elegirMoneda = (
    <ElegirMoneda
      visible={eligiendo}
      alCerrar={() => setEligiendo(false)}
      elegida={moneda}
      alElegir={(m) => {
        setMoneda(m);
        setEligiendo(false);
      }}
    />
  );

  if (v.grande)
    return (
      <Pantalla pie={pie}>
        {cabecera}
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                {destino}
                {cuando}
                {dinero}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {pase}
              <Apartados>
                <Puntos puntos={ayudas} />
              </Apartados>
            </Tarjeta>
          }
        />
        {elegirMoneda}
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario" pie={pie}>
      {cabecera}
      {pase}
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {destino}
        {cuando}
      </Tarjeta>
      <Tarjeta>{dinero}</Tarjeta>
      {elegirMoneda}
    </Pantalla>
  );
}
