// Monedas y tasas: las monedas que usas además de la principal, a cuánto las cuentas tú y
// desde cuándo. Poner una tasa nueva no cambia lo ya registrado: vale desde hoy.
import { aMensaje, fechas } from '@koontar/core';
import { useMemo, useState } from 'react';

import { leerTasa } from '@/features/ajustes/logica';
import { actualizarTasas, MONEDAS_DEL_DIA, ponerAutomatica } from '@/features/ajustes/tasa';
import { claves } from '@/lib/consultas';
import { useAccion, useCuentas, useMonedas, useTasas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Campo,
  Chips,
  Divisor,
  Esqueleto,
  Fila,
  FilaInterruptor,
  Insignia,
  MensajeError,
  Seccion,
  Texto,
} from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

/** "60.50000000" → "60.50"; deja hasta 4 decimales significativos para leer. */
function textoTasa(tasa: string | number): string {
  const s = String(tasa);
  const [e = '0', f = ''] = s.split('.');
  const frac = f.replace(/0+$/, '').padEnd(2, '0').slice(0, 4);
  return `${e.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac}`;
}

export default function Monedas() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, moneda, hoy, completa } = useEspacio();
  const tasas = useTasas();
  const cuentas = useCuentas(true);
  const catalogo = useMonedas();
  const [editando, setEditando] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [valor, setValor] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Quien escribe su tasa quiere usar esa: la del día se apaga para no cambiársela mañana.
  const automatica = espacio.tasa_automatica === true;
  const conDelDia = (codigo: string) => moneda === 'DOP' && MONEDAS_DEL_DIA.includes(codigo);
  const fijar = useAccion(
    async ({ codigo, tasa }: { codigo: string; tasa: string }) => {
      await rpc<void>('fijar_tasa', { p_espacio: espacio.id, p_moneda: codigo, p_tasa: tasa });
      if (automatica && conDelDia(codigo)) await ponerAutomatica(espacio.id, false);
    },
    { soloConfig: [claves.tasas(espacio.id), 'perfil'] },
  );
  const enUso = useMemo(() => {
    const porMoneda = new Map<string, { fecha: string; tasa: string; origen?: string }[]>();
    for (const f of tasas.data ?? [])
      porMoneda.set(f.moneda, [
        ...(porMoneda.get(f.moneda) ?? []),
        { fecha: f.fecha, tasa: String(f.tasa), origen: f.origen },
      ]);
    const cuentasPor = new Map<string, string[]>();
    for (const c of cuentas.data ?? [])
      if (c.moneda !== moneda && !c.archivada_en)
        cuentasPor.set(c.moneda, [...(cuentasPor.get(c.moneda) ?? []), c.nombre]);
    const codigos = new Set([...porMoneda.keys(), ...cuentasPor.keys()]);
    codigos.delete(moneda);
    return [...codigos].sort().map((codigo) => ({
      codigo,
      historial: (porMoneda.get(codigo) ?? []).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)),
      cuentas: cuentasPor.get(codigo) ?? [],
    }));
  }, [tasas.data, cuentas.data, moneda]);

  const codigosEnUso = enUso.map((u) => u.codigo);
  const prender = useAccion(
    async (si: boolean) => {
      await ponerAutomatica(espacio.id, si);
      if (si) await actualizarTasas(espacio.id, codigosEnUso);
    },
    { soloConfig: [claves.tasas(espacio.id), 'perfil'] },
  );

  const nombreDe = (codigo: string) =>
    catalogo.data?.find((m) => m.codigo === codigo)?.nombre ?? codigo;
  const disponibles = (catalogo.data ?? []).filter(
    (m) => m.codigo !== moneda && !enUso.some((u) => u.codigo === m.codigo),
  );

  const abrir = (codigo: string) => {
    const actual = enUso.find((u) => u.codigo === codigo)?.historial[0];
    setValor(actual ? textoTasa(actual.tasa).replace(/,/g, '') : '');
    setError(null);
    setEligiendo(false);
    setEditando(codigo);
  };

  const guardar = () => {
    if (!editando) return;
    const tasa = leerTasa(valor);
    if (!tasa) {
      setError('Escribe una tasa mayor que cero, por ejemplo 60.50.');
      return;
    }
    fijar.mutate(
      { codigo: editando, tasa },
      {
        onSuccess: () => {
          emergente(
            automatica && conDelDia(editando)
              ? `Tasa de ${editando} guardada. Apagamos la del Banco Central para usar la tuya.`
              : `Tasa de ${editando} guardada`,
          );
          setEditando(null);
        },
        onError: (e) => setError(aMensaje(e)),
      },
    );
  };

  const cabecera = (
    <Cabecera
      titulo="Monedas y tasas"
      subtitulo={`Tu moneda principal es ${nombreDe(moneda).toLowerCase()} (${simbolo(moneda)})`}
      volver
      acciones={
        v.amplia && disponibles.length ? (
          <Boton
            tamano="sm"
            icono="plus"
            etiqueta="Agregar moneda"
            alPresionar={() => setEligiendo(true)}
          />
        ) : undefined
      }
    />
  );

  if (tasas.isPending || cuentas.isPending) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <Esqueleto alto={220} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (tasas.isError || cuentas.isError) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoError
          error={tasas.error ?? cuentas.error}
          alReintentar={() => {
            void tasas.refetch();
            void cuentas.refetch();
          }}
        />
      </Pantalla>
    );
  }

  const actualEditando = editando
    ? enUso.find((u) => u.codigo === editando)?.historial[0]
    : undefined;

  return (
    <Pantalla
      ancho="lectura"
      pie={
        !v.amplia && disponibles.length ? (
          <Boton
            icono="plus"
            etiqueta="Agregar moneda"
            ancho
            variante="secundario"
            alPresionar={() => setEligiendo(true)}
          />
        ) : undefined
      }
    >
      {cabecera}
      {enUso.length === 0 ? (
        <EstadoVacio
          icono="currency-dollar"
          titulo="Solo usas tu moneda principal"
          texto="Si tienes una cuenta en dólares o recibes remesas, agrega la moneda y la tasa a la que la cuentas."
          accion={{
            etiqueta: 'Agregar moneda',
            icono: 'plus',
            alPresionar: () => setEligiendo(true),
          }}
        />
      ) : (
        enUso.map((u) => {
          const ultima = u.historial[0];
          return (
            <Seccion key={u.codigo} titulo={`${nombreDe(u.codigo)} (${u.codigo})`}>
              <Fila
                icono="currency-dollar"
                titulo={
                  ultima
                    ? `1 ${u.codigo} = ${simbolo(moneda)} ${textoTasa(ultima.tasa)}`
                    : 'Sin tasa todavía'
                }
                subtitulo={
                  ultima
                    ? `${ultima.origen === 'banco_central' ? 'Banco Central, del' : 'Desde el'} ${fechas.corta(ultima.fecha, hoy)}${u.cuentas.length ? ` · Cuentas: ${u.cuentas.join(', ')}` : ''}`
                    : 'Sin tasa, los montos en esta moneda no cuentan en tus totales.'
                }
                fin={!ultima ? <Insignia etiqueta="Falta la tasa" tono="aviso" /> : undefined}
                alPresionar={() => abrir(u.codigo)}
                etiquetaAccesible={`Cambiar la tasa de ${nombreDe(u.codigo)}`}
              />
              {completa && u.historial.length > 1 ? (
                <>
                  <Divisor />
                  {u.historial.slice(1, 6).map((h) => (
                    <Fila
                      key={h.fecha}
                      titulo={`${simbolo(moneda)} ${textoTasa(h.tasa)}`}
                      subtitulo={`Del ${fechas.corta(h.fecha, hoy)}`}
                      icono="clock"
                    />
                  ))}
                </>
              ) : null}
            </Seccion>
          );
        })
      )}
      {espacio.tasa_automatica !== undefined && enUso.some((u) => conDelDia(u.codigo)) ? (
        <Seccion pie="Es la tasa de referencia. Tu banco o la casa de cambio pueden darte otra.">
          <FilaInterruptor
            icono="undo"
            titulo="Poner sola la tasa del día"
            subtitulo="La del Banco Central, cada vez que cambia."
            valor={automatica}
            deshabilitado={prender.isPending}
            alCambiar={(si) =>
              prender.mutate(si, { onError: (e) => emergente(aMensaje(e), { error: true }) })
            }
          />
        </Seccion>
      ) : null}
      <Texto rol="nota" tono="tenue">
        Cambiar la tasa no modifica lo que ya registraste: cada movimiento guarda la tasa de su día.
        La nueva vale desde hoy.
      </Texto>

      <Hoja visible={eligiendo} alCerrar={() => setEligiendo(false)} titulo="Agregar moneda">
        <Texto tono="suave">Elige la moneda que también usas.</Texto>
        <Chips
          etiqueta="Monedas"
          opciones={disponibles.map((m) => ({
            valor: m.codigo,
            etiqueta: `${m.nombre} (${m.codigo})`,
          }))}
          activos={[]}
          alCambiar={abrir}
        />
      </Hoja>

      <Hoja
        visible={!!editando}
        alCerrar={() => setEditando(null)}
        titulo={editando ? `Tasa de ${nombreDe(editando).toLowerCase()}` : 'Tasa'}
        pie={
          <Boton
            etiqueta="Guardar tasa"
            icono="check"
            ancho
            cargando={fijar.isPending}
            alPresionar={guardar}
          />
        }
      >
        {editando ? (
          <>
            <Campo
              etiqueta={`Cuántos ${simbolo(moneda)} vale 1 ${editando}`}
              value={valor}
              onChangeText={setValor}
              keyboardType="decimal-pad"
              inputMode="decimal"
              autoFocus
              placeholder="60.50"
              ayuda="Usa la tasa de tu banco o la que te dan en la casa de cambio."
            />
            {actualEditando ? (
              <Aviso tono="info">{`La tasa actual es ${simbolo(moneda)} ${textoTasa(actualEditando.tasa)}, desde el ${fechas.corta(actualEditando.fecha, hoy)}.`}</Aviso>
            ) : null}
            <MensajeError>{error}</MensajeError>
          </>
        ) : null}
      </Hoja>
    </Pantalla>
  );
}
