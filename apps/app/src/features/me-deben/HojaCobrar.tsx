// Alguien te pagó: el dinero pasa de su cuenta a una tuya, y no cuenta como ingreso.
import { aMensaje, comparar, convertir, leerEntrada } from '@koontar/core';
import { useState } from 'react';
import { View } from 'react-native';

import { useCambio } from '@/features/ajustes/tasa';
import { useRecientes } from '@/features/historia/recientes';
import { ICONO_TIPO, nombreConMoneda } from '@/features/patrimonio/logica';
import { useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { corto } from '@/lib/nombres';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Boton, Campo, Chips, MensajeError, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Hoja, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';

import { siEspera } from '@/lib/cola';
import { useCobrar } from './datos';

export function HojaCobrar({ c, alCerrar }: { c: CuentaConSaldo; alCerrar: () => void }) {
  const { espacio, hoy } = useEspacio();
  const emergente = useEmergente();
  const cuentas = useCuentas();
  const { tasaDe } = useCambio();
  const cobrar = useCobrar();
  const { ordenar } = useRecientes();
  const [solicitud] = useState(nuevaSolicitud);
  const mias = (cuentas.data ?? []).filter((x) => ['efectivo', 'banco', 'ahorro'].includes(x.tipo));
  const sugerida =
    mias.find((x) => x.moneda === c.moneda && x.principal) ??
    mias.find((x) => x.moneda === c.moneda) ??
    mias[0];
  const [cuentaId, setCuentaId] = useState(sugerida?.id ?? null);
  const [monto, setMonto] = useState(String(c.saldo).replace(/\.00$/, ''));
  const [llego, setLlego] = useState('');
  const [error, setError] = useState<string | null>(null);
  const cuenta = mias.find((x) => x.id === (cuentaId ?? sugerida?.id));
  const m = leerEntrada(monto);
  const otra = cuenta && cuenta.moneda !== c.moneda ? cuenta.moneda : null;
  const x = tasaDe(c.moneda);
  const y = otra ? tasaDe(otra) : null;
  const estimado = otra && m && x && y ? convertir(m, x, y) : null;

  const guardar = async () => {
    const recibido = otra ? (leerEntrada(llego) ?? estimado) : null;
    if (!m || comparar(m, '0') <= 0) return setError('Escribe un monto.');
    if (!cuenta) return setError('Elige a qué cuenta entró.');
    if (otra && !recibido) return setError(`Escribe cuánto llegó en ${otra}.`);
    setError(null);
    try {
      const r = await cobrar.mutateAsync({
        espacio_id: espacio.id,
        solicitud_id: solicitud,
        tipo: 'transferencia',
        fecha: hoy,
        cuenta_id: c.id,
        cuenta_destino_id: cuenta.id,
        monto: m,
        monto_destino: recibido ?? undefined,
        descripcion: `Pago de ${c.nombre}`,
      });
      hapticos.exito();
      emergente(`${corto(c.nombre)} te pagó ${textoMonto(m, c.moneda)}${siEspera(r)}`);
      alCerrar();
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={`${corto(c.nombre)} te pagó`}
      pie={
        <Boton
          etiqueta="Guardar"
          ancho
          tamano="lg"
          cargando={cobrar.isPending}
          alPresionar={() => void guardar()}
        />
      }
    >
      <Campo
        etiqueta="Cuánto"
        moneda={c.moneda}
        obligatorio
        value={monto}
        onChangeText={setMonto}
      />
      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          Entró a
        </Texto>
        <Chips
          etiqueta="Cuenta donde entró"
          opciones={ordenar(mias, 'entra').map((z) => ({
            valor: z.id,
            etiqueta: nombreConMoneda(z, c.moneda),
            icono: ICONO_TIPO[z.tipo] as NombreIcono,
          }))}
          activos={cuenta ? [cuenta.id] : []}
          alCambiar={setCuentaId}
        />
      </View>
      {otra ? (
        <Campo
          etiqueta="Cuánto llegó"
          moneda={otra}
          obligatorio
          value={llego}
          onChangeText={setLlego}
          placeholder={estimado ?? '0.00'}
        />
      ) : null}
      <MensajeError>{error}</MensajeError>
    </Hoja>
  );
}
