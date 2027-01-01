// El camino de una meta: una barra por mes, desde lo que ya tienes hasta lo que quieres juntar.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { View } from 'react-native';

import { Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const ALTO = { telefono: 132, ancho: 176 };
/** Con más meses, cada barra junta varios: así siempre se cuentan de un vistazo. */
const BARRAS = 12;

export function CaminoMeta({
  objetivo,
  llevas,
  fecha,
  hoy,
  moneda,
}: {
  objetivo: TextoMonto | null;
  llevas: TextoMonto;
  fecha: Fecha | null;
  hoy: Fecha;
  moneda: string;
}) {
  const t = useTema();
  const alto = useVentana().grande ? ALTO.ancho : ALTO.telefono;
  const meses =
    fecha && fecha > hoy ? Math.max(1, Math.round(fechas.diasEntre(hoy, fecha) / 30.4)) : 6;
  const n = Math.min(BARRAS, meses);
  const real = !!objetivo && !!fecha && fecha > hoy;
  const meta = objetivo ? Number(aCentavos(objetivo)) : 1;
  const base = objetivo ? Math.min(1, Number(aCentavos(llevas)) / meta) : 0;
  const altura = (i: number) => base + ((1 - base) * i) / n;
  const medio = objetivo
    ? textoMonto(deCentavos((aCentavos(objetivo) + aCentavos(llevas)) / 2n), moneda, {
        decimales: false,
      })
    : null;
  const mitad = fecha ? fechas.sumarDias(hoy, Math.round(fechas.diasEntre(hoy, fecha) / 2)) : null;
  return (
    <View
      accessible
      accessibilityLabel={
        real
          ? `De ${textoMonto(llevas, moneda, { decimales: false })} hoy a ${textoMonto(objetivo, moneda, { decimales: false })} en ${fechas.nombreMes(fecha)}.`
          : 'Escribe cuánto quieres juntar y para cuándo.'
      }
      style={{ gap: 10 }}
    >
      <View style={{ height: alto, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {Array.from({ length: n + 1 }, (_, i) => {
          const ultima = i === n;
          return (
            <View
              key={i}
              style={{
                flex: 1,
                height: Math.max(8, Math.round(alto * altura(i))),
                borderRadius: 7,
                backgroundColor: !real
                  ? t.c.control
                  : ultima
                    ? t.c.exito
                    : i === 0
                      ? t.c.bordeFuerte
                      : t.c.primario,
                opacity: !real ? 0.7 : ultima || i === 0 ? 1 : 0.45 + (0.5 * i) / n,
              }}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Punta arriba="Hoy" abajo={textoMonto(llevas, moneda, { decimales: false })} />
        {real && mitad && n >= 4 ? (
          <Punta arriba={fechas.nombreMes(mitad)} abajo={medio!} lado="center" />
        ) : null}
        <Punta
          arriba={fecha ? fechas.nombreMes(fecha) : 'Sin fecha'}
          abajo={objetivo ? textoMonto(objetivo, moneda, { decimales: false }) : 'Tu meta'}
          lado="right"
          fuerte={real}
        />
      </View>
    </View>
  );
}

function Punta({
  arriba,
  abajo,
  lado = 'left',
  fuerte,
}: {
  arriba: string;
  abajo: string;
  lado?: 'left' | 'center' | 'right';
  fuerte?: boolean;
}) {
  return (
    <View
      style={{
        flexShrink: 1,
        alignItems: lado === 'left' ? 'flex-start' : lado === 'right' ? 'flex-end' : 'center',
      }}
    >
      <Texto rol="nota" tono="suave" alinear={lado} lineas={1}>
        {arriba}
      </Texto>
      <Texto
        rol="etiqueta"
        alinear={lado}
        tono={fuerte ? 'exito' : 'normal'}
        estilo={{ fontVariant: ['tabular-nums'] }}
      >
        {abajo}
      </Texto>
    </View>
  );
}
