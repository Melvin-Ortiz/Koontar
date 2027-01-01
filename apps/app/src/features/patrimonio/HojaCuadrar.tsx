// Cuadrar una cuenta: escribes lo que hay de verdad y Koontar anota la diferencia como un ajuste.
// Es la salida cuando el saldo no coincide con el banco, sin buscar qué se quedó sin anotar.
import { aMensaje, comparar, esCero, leerEntrada, negar, restar } from '@koontar/core';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import { corto } from '@/lib/nombres';
import { rpc } from '@/lib/supabase';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Boton, Campo, MensajeError, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Hoja, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { Aparece } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';

import { esPasivo } from './logica';

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);

export function HojaCuadrar({
  c,
  alCerrar,
  primera,
  alGuardar = alCerrar,
}: {
  c: CuentaConSaldo;
  alCerrar: () => void;
  /** Viene de los primeros pasos y la cuenta está en cero: se pregunta sin hablar de ajustes. */
  primera?: boolean;
  /** Qué hacer al guardar, si no basta con cerrar. */
  alGuardar?: () => void;
}) {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, hoy } = useEspacio();
  const [real, setReal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const solicitud = useRef(nuevaSolicitud());
  const saldo = String(c.saldo);
  const debe = esPasivo(c.tipo);
  const leido = real.trim() === '' ? null : leerEntrada(real);
  const objetivo = leido === null ? null : debe ? negar(leido) : leido;
  const diferencia = objetivo === null ? null : restar(objetivo, saldo);
  const guardar = useAccion(async (monto: string) =>
    rpc<string>('registrar_movimiento', {
      p: {
        espacio_id: espacio.id,
        solicitud_id: solicitud.current,
        tipo: 'ajuste',
        fecha: hoy,
        descripcion: primera ? 'Saldo inicial' : 'Ajuste de saldo',
        cuenta_id: c.id,
        monto,
      },
    }),
  );
  const cuadrar = async () => {
    if (diferencia === null) {
      setError(debe ? 'Escribe cuánto debes hoy.' : 'Escribe cuánto hay hoy.');
      return hapticos.aviso();
    }
    if (esCero(diferencia)) {
      emergente('Tu saldo ya estaba bien');
      return alCerrar();
    }
    setError(null);
    try {
      await guardar.mutateAsync(diferencia);
      hapticos.exito();
      emergente(`${corto(c.nombre)} quedó en ${textoMonto(abs(objetivo!), c.moneda)}`);
      alGuardar();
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
      titulo={primera ? '¿Cuánto tienes hoy?' : 'Corregir saldo'}
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={primera ? 'Guardar mi saldo' : 'Corregir'}
            ancho
            cargando={guardar.isPending}
            alPresionar={() => void cuadrar()}
          />
        </View>
      }
    >
      <Campo
        etiqueta={
          debe ? `Cuánto debes hoy en ${corto(c.nombre)}` : `Cuánto hay hoy en ${corto(c.nombre)}`
        }
        moneda={c.moneda}
        obligatorio
        guia={{
          texto: debe
            ? 'El balance que ves ahora en la app del banco.'
            : 'Míralo en la app de tu banco, o cuenta lo que tienes encima.',
          ejemplo: '12,450.75',
        }}
        value={real}
        onChangeText={setReal}
        autoFocus
        placeholder={primera ? '0.00' : abs(saldo)}
        ayuda={
          primera
            ? 'Más o menos está bien. Lo corriges cuando quieras.'
            : `Koontar tiene ${textoMonto(abs(saldo), c.moneda)}.`
        }
      />
      {!primera && diferencia && !esCero(diferencia) ? (
        <Aparece key={diferencia.startsWith('-') ? 'menos' : 'mas'} sube={4}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icono
              nombre={comparar(diferencia, '0') > 0 ? 'trend-up' : 'trend-down'}
              tamano={24}
              color={t.c.primario}
            />
            <View style={{ flex: 1 }}>
              <Texto rol="apoyo">
                {`Anotamos un ajuste de ${textoMonto(diferencia, c.moneda, { signo: true })}. No cuenta como gasto ni como ingreso.`}
              </Texto>
            </View>
          </View>
        </Aparece>
      ) : null}
    </Hoja>
  );
}
