// Perfil y espacio: tu nombre, el nombre de tu espacio, país y moneda principal (solo
// lectura), tu salario mensual y cómo cobras. Todo se guarda con un solo botón.
import { aCentavos, aMensaje, fechas, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useActualizarEspacio, type CambioEspacio } from '@/features/ajustes/datos';
import {
  diasPorDefecto,
  validarCobro,
  validarNombre,
  type FrecuenciaCobro,
} from '@/features/ajustes/logica';
import { FotoEditable } from '@/features/perfil/HojaFoto';
import { useMonedas, usePaises } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Boton,
  Campo,
  Chips,
  Fila,
  MensajeError,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { Apartados, DosColumnas, PanelMonto, PieFormulario } from '@/ui/formulario';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const FRECUENCIAS: readonly { valor: FrecuenciaCobro; etiqueta: string }[] = [
  { valor: 'quincenal', etiqueta: 'Quincenal' },
  { valor: 'mensual', etiqueta: 'Mensual' },
  { valor: 'semanal', etiqueta: 'Semanal' },
  { valor: 'irregular', etiqueta: 'Variable' },
];

export default function Perfil() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  // Desde Ajustes y los primeros pasos se entra directo a lo que se pide; sin nada, sale todo.
  const { ver } = useLocalSearchParams<{ ver?: 'cobro' | 'datos' }>();
  const { perfil, espacio, actualizarPerfil, hoy } = useEspacio();
  const paises = usePaises();
  const monedas = useMonedas();
  const guardarEspacio = useActualizarEspacio();

  const [nombre, setNombre] = useState(perfil.nombre ?? '');
  const [nombreEspacio, setNombreEspacio] = useState(espacio.nombre);
  const [salario, setSalario] = useState(
    espacio.salario_mensual ? String(espacio.salario_mensual) : '',
  );
  const [frecuencia, setFrecuencia] = useState<FrecuenciaCobro>(espacio.frecuencia_cobro);
  const [dias, setDias] = useState<number[]>(
    espacio.dias_cobro?.length ? [...espacio.dias_cobro] : diasPorDefecto(espacio.frecuencia_cobro),
  );
  const [proximo, setProximo] = useState(espacio.proximo_cobro ?? '');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const pais = paises.data?.find((p) => p.codigo === espacio.pais);
  const moneda = monedas.data?.find((m) => m.codigo === espacio.moneda_base);

  const cambiarFrecuencia = (f: FrecuenciaCobro) => {
    setFrecuencia(f);
    setDias(diasPorDefecto(f));
  };

  const guardar = async () => {
    const e: Record<string, string> = {};
    const en = validarNombre(nombre);
    // Un nombre que falta no se reclama donde no se ve.
    if (en && ver !== 'cobro') e.nombre = en;
    const ee = validarNombre(nombreEspacio);
    if (ee) e.espacio = ee;
    const s = salario.trim() ? leerEntrada(salario) : null;
    if (salario.trim() && (!s || aCentavos(s) < 0n))
      e.salario = 'Escribe un monto válido, por ejemplo 35,000.';
    const usaDias = frecuencia === 'quincenal' || frecuencia === 'mensual';
    const ec = validarCobro(frecuencia, usaDias ? dias : [], usaDias ? '' : proximo);
    if (ec) e.cobro = ec;
    setErrores(e);
    if (Object.keys(e).length) return;

    const cambioEspacio: CambioEspacio = {};
    if (nombreEspacio.trim() !== espacio.nombre) cambioEspacio.nombre = nombreEspacio.trim();
    if (
      (s ?? null) !==
      (espacio.salario_mensual ? leerEntrada(String(espacio.salario_mensual)) : null)
    )
      cambioEspacio.salario_mensual = s;
    if (frecuencia !== espacio.frecuencia_cobro) cambioEspacio.frecuencia_cobro = frecuencia;
    const nuevosDias = usaDias ? dias : [];
    if (JSON.stringify(nuevosDias) !== JSON.stringify(espacio.dias_cobro ?? []))
      cambioEspacio.dias_cobro = nuevosDias;
    const nuevoProximo = usaDias ? null : proximo.trim() || null;
    if (nuevoProximo !== (espacio.proximo_cobro ?? null))
      cambioEspacio.proximo_cobro = nuevoProximo;

    setGuardando(true);
    setError(null);
    try {
      if (nombre.trim() !== (perfil.nombre ?? ''))
        await actualizarPerfil({ nombre: nombre.trim() });
      if (Object.keys(cambioEspacio).length) await guardarEspacio.mutateAsync(cambioEspacio);
      emergente('Cambios guardados');
      if (router.canGoBack()) router.back();
    } catch (x) {
      setError(aMensaje(x));
    } finally {
      setGuardando(false);
    }
  };

  const datos = (
    <View style={{ gap: t.esp.xl }}>
      <Seccion titulo="Tú" sinCaja>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.lg }}>
          <FotoEditable tamano={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Campo
              etiqueta="Tu nombre"
              tipo="persona"
              obligatorio
              value={nombre}
              onChangeText={setNombre}
              autoComplete="name"
              maxLength={60}
              error={errores.nombre}
              ayuda="Así te saludamos en Inicio."
            />
          </View>
        </View>
      </Seccion>
      <Seccion titulo="Tu espacio" sinCaja>
        <Campo
          etiqueta="Nombre del espacio"
          tipo="titulo"
          obligatorio
          guia={GUIAS.espacio}
          value={nombreEspacio}
          onChangeText={setNombreEspacio}
          maxLength={60}
          error={errores.espacio}
        />
      </Seccion>
      <Seccion titulo="País y moneda" pie="El país y la moneda principal no se cambian.">
        <Fila icono="globe-hemisphere-west" titulo="País" valor={pais?.nombre ?? espacio.pais} />
        <Fila
          icono="money"
          titulo="Moneda principal"
          valor={
            moneda && v.amplia
              ? `${moneda.nombre} (${simbolo(espacio.moneda_base)})`
              : simbolo(espacio.moneda_base)
          }
        />
        <Fila
          icono="currency-dollar"
          titulo="Monedas y tasas"

          alPresionar={() => router.push('/ajustes/monedas')}
        />
      </Seccion>
    </View>
  );

  const usaDias = frecuencia === 'quincenal' || frecuencia === 'mensual';
  const cuandoCobras = (
    <Seccion titulo="Cuándo cobras" sinCaja>
      <View style={{ gap: t.esp.lg }}>
        <Segmentado
          etiqueta="Frecuencia de cobro"
          ancho
          opciones={FRECUENCIAS}
          valor={frecuencia}
          alCambiar={cambiarFrecuencia}
        />
        {usaDias ? (
          <View style={{ flexDirection: 'row', gap: t.esp.md }}>
            {dias.map((d, k) => (
              <View key={k} style={{ flex: 1 }}>
                <Campo
                  etiqueta={
                    frecuencia === 'quincenal'
                      ? k === 0
                        ? 'Primer cobro, día'
                        : 'Segundo cobro, día'
                      : 'Día de cobro'
                  }
                  value={d ? String(d) : ''}
                  tipo="entero"
                  maximo={31}
                  onChangeText={(x) =>
                    setDias((prev) => prev.map((p, i) => (i === k ? Number(x) : p)))
                  }
                />
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: t.esp.sm }}>
            <CampoFecha
              etiqueta={
                frecuencia === 'semanal' ? 'Tu próximo cobro' : 'Tu próximo cobro (si lo sabes)'
              }
              value={proximo}
              onChangeText={setProximo}
              ayuda={proximo && fechas.esFecha(proximo) ? fechas.larga(proximo) : undefined}
            />
            <Chips
              etiqueta="Atajos de fecha"
              opciones={[
                { valor: fechas.sumarDias(hoy, 1), etiqueta: 'Mañana' },
                { valor: fechas.sumarDias(hoy, 3), etiqueta: 'En 3 días' },
                { valor: fechas.sumarDias(hoy, 7), etiqueta: 'En una semana' },
              ]}
              activos={[proximo]}
              alCambiar={setProximo}
            />
          </View>
        )}
        {errores.cobro ? <MensajeError>{errores.cobro}</MensajeError> : null}
        <Texto rol="nota" tono="tenue">
          {frecuencia === 'irregular' ? undefined : 'Para saber cuánto te queda hasta cobrar.'}
        </Texto>
      </View>
    </Seccion>
  );
  const sueldo = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      enfocar={ver === 'cobro' && !espacio.salario_mensual}
      alto={v.grande ? 236 : undefined}
      giro={3}
      titulo="Salario mensual"
      valor={salario}
      alEscribir={setSalario}
      moneda={espacio.moneda_base}
      error={errores.salario}
      efecto={{ texto: 'Antes de descuentos. Para estimar tu fin de mes, regalía y sueldo neto.' }}
    />
  );
  const cobro = (
    <View style={{ gap: t.esp.xl }}>
      {sueldo(true)}
      {cuandoCobras}
    </View>
  );
  const pie = (
    <PieFormulario
      titular={nombre.trim() || 'Escribe tu nombre'}
      detalle={nombreEspacio.trim() || undefined}
      boton="Guardar cambios"
      alGuardar={() => void guardar()}
      cargando={guardando}
      error={error}
    />
  );

  if (v.grande && !ver)
    return (
      <Pantalla pie={pie}>
        <Cabecera titulo="Perfil y espacio" subtitulo="Quién eres y cuándo cobras" volver />
        <DosColumnas
          izquierda={<Tarjeta estilo={{ flexGrow: 1, padding: t.esp.xl }}>{datos}</Tarjeta>}
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {sueldo(false)}
              <Apartados>{cuandoCobras}</Apartados>
            </Tarjeta>
          }
        />
      </Pantalla>
    );

  return (
    <Pantalla
      ancho="formulario"
      pie={
        <View style={{ gap: t.esp.sm }}>
          {error ? <MensajeError>{error}</MensajeError> : null}
          <Boton
            etiqueta="Guardar cambios"
            icono="check"
            ancho
            cargando={guardando}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      <Cabecera
        titulo={
          ver === 'cobro' ? 'Tu sueldo' : ver === 'datos' ? 'Nombre y espacio' : 'Perfil y espacio'
        }
        volver
      />
      {ver === 'cobro' ? (
        cobro
      ) : ver === 'datos' ? (
        datos
      ) : (
        <>
          {datos}
          {cobro}
        </>
      )}
    </Pantalla>
  );
}
