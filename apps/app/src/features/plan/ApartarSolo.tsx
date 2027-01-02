// Apartar solo: la persona dice cuánto y cada cuánto, y Koontar lo reserva para la meta ese día.
import {
  aMensaje,
  comparar,
  deCentavos,
  aCentavos,
  esCero,
  fechas,
  leerEntrada,
  type TextoMonto,
} from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { supabase } from '@/lib/supabase';
import type { Meta } from '@/lib/tipos';
import {
  Acciones,
  Boton,
  Campo,
  CampoFecha,
  FichaIcono,
  Kpi,
  MensajeError,
  Reparto,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Hoja, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

import { alMesDe, mesesQueFaltan, primeraVez, type Cada } from './camino';

type FilaMeta = Omit<Meta, 'apartado'>;
type Plan = Pick<Meta, 'aparta_monto' | 'aparta_cada' | 'aparta_dia' | 'aparta_proxima'>;
const NADA: Plan = {
  aparta_monto: null,
  aparta_cada: null,
  aparta_dia: null,
  aparta_proxima: null,
};
export const CADA: Record<Cada, string> = {
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
};

export function ApartarSolo({
  meta,
  apartado,
  sugerido,
  abre = false,
}: {
  meta: FilaMeta;
  apartado: TextoMonto;
  /** Lo que tiene elegido en "Tu camino", por mes. */
  sugerido: TextoMonto;
  /** Se llega con la hoja abierta. */
  abre?: boolean;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const [abierta, setAbierta] = useState(abre);
  const guardar = useAccion(async (p: Plan) => {
    const { error } = await supabase.from('metas').update(p).eq('id', meta.id);
    if (error) throw error;
  });
  const { aparta_monto: monto, aparta_cada: cada, aparta_proxima: proxima } = meta;
  const activo = !!monto && !!cada && !!proxima;

  async function parar() {
    const antes: Plan = {
      aparta_monto: meta.aparta_monto,
      aparta_cada: meta.aparta_cada,
      aparta_dia: meta.aparta_dia,
      aparta_proxima: meta.aparta_proxima,
    };
    try {
      await guardar.mutateAsync(NADA);
      hapticos.exito();
      emergente('Ya no se aparta solo', {
        deshacer: async () => {
          try {
            await guardar.mutateAsync(antes);
          } catch (e) {
            emergente(aMensaje(e), { error: true });
          }
        },
      });
    } catch (e) {
      emergente(aMensaje(e), { error: true });
    }
  }

  return (
    <Seccion titulo="Apartar solo" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'center' }}>
        {activo ? (
          <>
            <Reparto>
              <Kpi
                etiqueta={CADA[cada]}
                valor={<Monto valor={monto} moneda={moneda} decimales={false} />}
                nota="Se reserva solo"
              />
              <Kpi
                etiqueta="La próxima"
                valor={fechas.relativa(proxima <= hoy ? hoy : proxima, hoy)}
                nota="Si alcanza lo disponible"
              />
            </Reparto>
            <Acciones
              enTarjeta
              iguales
              opciones={[
                { etiqueta: 'Cambiar', icono: 'pencil', alPresionar: () => setAbierta(true) },
                {
                  etiqueta: 'Parar',
                  icono: 'x',
                  cargando: guardar.isPending,
                  alPresionar: () => void parar(),
                },
              ]}
            />
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
              <FichaIcono nombre="repeat" />
              <View style={{ flex: 1, gap: 2 }}>
                <Texto rol="cuerpoFuerte">Que no dependa de acordarte</Texto>
                <Texto rol="nota" tono="tenue">
                  Di cuánto y cada cuánto. Ese día lo reservamos por ti.
                </Texto>
              </View>
            </View>
            <View style={{ alignItems: 'flex-start' }}>
              <Boton
                etiqueta="Activar"
                icono="check-circle"
                variante="secundario"
                alPresionar={() => setAbierta(true)}
              />
            </View>
          </>
        )}
      </Tarjeta>
      {abierta ? (
        <HojaSolo
          meta={meta}
          apartado={apartado}
          sugerido={sugerido}
          cargando={guardar.isPending}
          guardar={guardar.mutateAsync}
          alCerrar={() => setAbierta(false)}
        />
      ) : null}
    </Seccion>
  );
}

function HojaSolo({
  meta,
  apartado,
  sugerido,
  cargando,
  guardar,
  alCerrar,
}: {
  meta: FilaMeta;
  apartado: TextoMonto;
  sugerido: TextoMonto;
  cargando: boolean;
  guardar: (p: Plan) => Promise<unknown>;
  alCerrar: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const [cada, setCada] = useState<Cada>(meta.aparta_cada ?? 'quincenal');
  const [monto, setMonto] = useState(
    meta.aparta_monto ?? (esCero(sugerido) ? '' : deCentavos(aCentavos(sugerido) / 2n)),
  );
  const [fecha, setFecha] = useState(meta.aparta_proxima ?? primeraVez(hoy));
  const [intento, setIntento] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const m = leerEntrada(monto);
  const errMonto = !m || comparar(m, '0') <= 0 ? 'Escribe un monto.' : undefined;
  const errFecha =
    !fechas.esFecha(fecha) || fecha < hoy ? 'Elige hoy o un día que viene.' : undefined;
  const alMes = m && !errMonto ? alMesDe(m, cada) : null;
  const n = alMes ? mesesQueFaltan(meta.objetivo, apartado, alMes) : null;

  async function enviar() {
    setIntento(true);
    if (errMonto || errFecha || !m) return;
    setError(null);
    try {
      await guardar({
        aparta_monto: m,
        aparta_cada: cada,
        aparta_dia: fechas.partes(fecha).dia,
        aparta_proxima: fecha,
      });
      hapticos.exito();
      emergente(
        `${textoMonto(m, moneda)} ${CADA[cada].toLowerCase()}, desde el ${fechas.corta(fecha, hoy)}`,
      );
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
    }
  }

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo="Apartar solo"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={meta.aparta_monto ? 'Guardar cambios' : 'Activar'}
            ancho
            tamano="lg"
            cargando={cargando}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      <Segmentado
        etiqueta="Cada cuánto"
        ancho
        valor={cada}
        alCambiar={setCada}
        opciones={[
          { valor: 'semanal', etiqueta: 'Semana' },
          { valor: 'quincenal', etiqueta: 'Quincena' },
          { valor: 'mensual', etiqueta: 'Mes' },
        ]}
      />
      <Campo
        etiqueta="Monto"
        moneda={moneda}
        obligatorio
        value={monto}
        onChangeText={setMonto}
        placeholder="0.00"
        error={intento ? errMonto : undefined}
        ayuda={
          alMes && n
            ? `${cada === 'mensual' ? '' : `Son ${textoMonto(alMes, moneda, { decimales: false })} al mes. `}Llegas en ${fechas.nombreMes(fechas.sumarMeses(hoy, n))}.`
            : undefined
        }
      />
      <CampoFecha
        etiqueta="La primera vez"
        value={fecha}
        onChangeText={setFecha}
        error={intento ? errFecha : undefined}
      />
      <Texto rol="nota" tono="tenue">
        Tu dinero no se mueve de tu cuenta. Si ese día no alcanza, te avisamos y no se aparta nada.
      </Texto>
    </Hoja>
  );
}
