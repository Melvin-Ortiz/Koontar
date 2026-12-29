// Crear o cambiar un viaje: nombre, moneda del destino, presupuesto y fechas.
import { aMensaje, fechas, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { ElegirMoneda } from '@/features/monedas/ElegirMoneda';
import { useAccion, useMonedas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import type { Viaje } from '@/lib/tipos';
import { Boton, Campo, CampoFecha, Esqueleto, Fila, MensajeError, Seccion } from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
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
      emergente(viaje ? 'Viaje actualizado' : `${nombre.trim()} está listo`);
      if (viaje && router.canGoBack()) router.back();
      else router.replace(`/viaje/${id}` as never);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  const nombreMoneda = catalogo.data?.find((m) => m.codigo === moneda)?.nombre ?? moneda;
  return (
    <Pantalla
      ancho="formulario"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={viaje ? 'Guardar cambios' : 'Crear viaje'}
            ancho
            tamano="lg"
            cargando={guardar.isPending}
            alPresionar={() => void alGuardar()}
          />
        </View>
      }
    >
      <Cabecera titulo={viaje ? 'Editar viaje' : 'Nuevo viaje'} volver />
      <Campo
        etiqueta="A dónde"
        obligatorio
        value={nombre}
        onChangeText={setNombre}
        placeholder="Nueva York"
        maxLength={40}
        error={err.nombre}
      />
      <Seccion>
        <Fila
          icono="coins"
          titulo="Moneda del destino"
          subtitulo={nombreMoneda}
          valor={simbolo(moneda)}
          alPresionar={() => setEligiendo(true)}
        />
      </Seccion>
      <Campo
        etiqueta="Presupuesto (opcional)"
        moneda={moneda}
        guia={GUIAS.presupuestoViaje}
        value={presupuesto}
        onChangeText={(x) => setPresupuesto(x.replace(/[^\d.,]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="1,000"
        error={err.presupuesto}
      />
      <View style={{ flexDirection: v.clase === 'telefono' ? 'column' : 'row', gap: t.esp.lg }}>
        <View style={{ flex: v.clase === 'telefono' ? undefined : 1 }}>
          <CampoFecha etiqueta="Sales" value={desde} onChangeText={setDesde} />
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
      <ElegirMoneda
        visible={eligiendo}
        alCerrar={() => setEligiendo(false)}
        elegida={moneda}
        alElegir={(m) => {
          setMoneda(m);
          setEligiendo(false);
        }}
      />
    </Pantalla>
  );
}
