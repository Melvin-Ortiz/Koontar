// Lo último con cada quien: lo que prestaste y lo que te pagaron, sin abrir persona por persona.
import { fechas, sumar } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useHistoria } from '@/features/historia/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Divisor, Fila, Seccion } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';

const CUANTOS = 5;

export function UltimosConGente({ gente }: { gente: readonly CuentaConSaldo[] }) {
  const { hoy, moneda } = useEspacio();
  const q = useHistoria();
  const de = new Map(gente.map((c) => [c.id, c]));
  const suyos = (q.data ?? [])
    .flatMap((h) => {
      const pago = de.get(h.cuentaId);
      const presto = h.otraCuentaId ? de.get(h.otraCuentaId) : undefined;
      const c = pago ?? presto;
      return c ? [{ h, c, pago: !!pago }] : [];
    })
    .sort((a, b) => (a.h.fecha < b.h.fecha ? 1 : a.h.fecha > b.h.fecha ? -1 : 0));
  if (suyos.length === 0) return null;
  const mes = fechas.inicioDeMes(hoy);
  const cobrado = sumar(
    suyos.filter((x) => x.pago && x.h.fecha >= mes).map((x) => x.h.base.replace('-', '')),
  );
  return (
    <Seccion
      titulo="Lo último"
      pie={
        Number(cobrado) > 0
          ? `Este mes te han pagado ${textoMonto(cobrado, moneda, { decimales: false })}.`
          : undefined
      }
    >
      {suyos.slice(0, CUANTOS).map(({ h, c, pago }, k) => (
        <View key={h.id}>
          {k ? <Divisor sangria={70} /> : null}
          <Fila
            icono={pago ? 'arrow-down' : 'arrow-up'}
            titulo={pago ? `${corto(c.nombre)} te pagó` : `Le prestaste a ${corto(c.nombre)}`}
            subtitulo={[fechas.relativa(h.fecha, hoy), h.nombre || null]
              .filter(Boolean)
              .join(' · ')}
            valor={
              <Monto
                valor={h.base.replace('-', '')}
                moneda={moneda}
                tipo={pago ? 'entrada' : 'neutro'}
                decimales={false}
              />
            }
            alPresionar={() => router.push(`/movimiento/${h.id}`)}
          />
        </View>
      ))}
    </Seccion>
  );
}
