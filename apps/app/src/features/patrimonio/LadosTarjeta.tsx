// Una tarjeta con balance en pesos y en dólares: se cambia de lado arriba y se ve lo que
// debes en cada uno. Si todavía no tiene el otro lado, se agrega aquí o se junta con una
// tarjeta que ya estaba aparte.
import { aMensaje, leerEntrada } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useCambio } from '@/features/ajustes/tasa';
import { useAccion, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import type { CuentaConSaldo } from '@/lib/tipos';
import {
  Boton,
  Campo,
  Divisor,
  Enlace,
  Fila,
  MensajeError,
  Seccion,
  Segmentado,
} from '@/ui/componentes';
import { simbolo, textoMonto } from '@/ui/dinero';
import { Hoja, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';

import { ladosDeTarjeta } from './logica';

const abs = (m: string) => String(m).replace('-', '');

export function LadosTarjeta({ c }: { c: CuentaConSaldo }) {
  const { moneda: base } = useEspacio();
  const cuentas = useCuentas();
  const [abierta, setAbierta] = useState(false);
  const lados = ladosDeTarjeta(cuentas.data ?? [], c.id);
  const otra = c.moneda === 'USD' ? (base === 'USD' ? 'DOP' : base) : 'USD';

  if (lados.length > 0)
    return (
      <Segmentado
        ancho
        etiqueta="Balance de la tarjeta"
        valor={c.id}
        alCambiar={(id) => router.setParams({ id })}
        opciones={lados.map((x) => ({
          valor: x.id,
          etiqueta: textoMonto(abs(x.saldo), x.moneda),
        }))}
      />
    );
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <Enlace
        icono="plus"
        etiqueta={`Agregar su balance en ${simbolo(otra)}`}
        alPresionar={() => setAbierta(true)}
      />
      {abierta ? <HojaLado c={c} moneda={otra} alCerrar={() => setAbierta(false)} /> : null}
    </View>
  );
}

function HojaLado({
  c,
  moneda,
  alCerrar,
}: {
  c: CuentaConSaldo;
  moneda: string;
  alCerrar: () => void;
}) {
  const emergente = useEmergente();
  const cuentas = useCuentas();
  const { tasaDe } = useCambio();
  const { moneda: base } = useEspacio();
  const [saldo, setSaldo] = useState('');
  const [limite, setLimite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const unir = useAccion((otra: string) =>
    rpc<void>('unir_tarjetas', { p_una: c.id, p_otra: otra }),
  );
  const agregar = useAccion((p: Record<string, unknown>) =>
    rpc<string>('agregar_lado_tarjeta', { p_tarjeta: c.id, p }),
  );
  const todas = cuentas.data ?? [];
  const sueltas = todas.filter(
    (x) =>
      x.tipo === 'tarjeta' &&
      x.moneda !== c.moneda &&
      !x.tarjeta_id &&
      !todas.some((y) => y.tarjeta_id === x.id),
  );
  const listo = () => {
    hapticos.exito();
    emergente(`${c.nombre} ya tiene sus dos balances`);
    alCerrar();
  };
  const fallo = (e: unknown) => {
    setError(aMensaje(e));
    hapticos.aviso();
  };
  const guardar = () => {
    const s = saldo.trim() ? leerEntrada(saldo) : '0';
    const l = limite.trim() ? leerEntrada(limite) : null;
    if (!s || (limite.trim() && !l)) return setError('Revisa los montos.');
    setError(null);
    agregar.mutate(
      {
        moneda,
        saldo: s,
        limite_credito: l,
        // Sin tasa guardada, va la del día para poder contar esta deuda.
        tasa: moneda === base ? undefined : (tasaDe(moneda) ?? undefined),
      },
      { onSuccess: listo, onError: fallo },
    );
  };
  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={`Balance en ${moneda}`}
      pie={
        <Boton
          etiqueta="Agregar"
          ancho
          tamano="lg"
          cargando={agregar.isPending}
          alPresionar={guardar}
        />
      }
    >
      {sueltas.length > 0 ? (
        <Seccion titulo="Juntar con otra tarjeta tuya">
          {sueltas.map((x, i) => (
            <View key={x.id}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                icono="credit-card"
                titulo={x.nombre}
                valor={textoMonto(abs(x.saldo), x.moneda)}
                alPresionar={() => unir.mutate(x.id, { onSuccess: listo, onError: fallo })}
              />
            </View>
          ))}
        </Seccion>
      ) : null}
      <Campo
        etiqueta={`Cuánto debes en ${moneda} (opcional)`}
        moneda={moneda}
        guia={GUIAS.debesHoy}
        value={saldo}
        onChangeText={setSaldo}
        keyboardType="decimal-pad"
        placeholder="0.00"
      />
      <Campo
        etiqueta={`Límite en ${moneda} (opcional)`}
        moneda={moneda}
        guia={GUIAS.limite}
        value={limite}
        onChangeText={setLimite}
        keyboardType="decimal-pad"
        placeholder="0.00"
      />
      <MensajeError>{error}</MensajeError>
    </Hoja>
  );
}
