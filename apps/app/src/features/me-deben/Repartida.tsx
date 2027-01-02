// Una cuenta repartida: la barra enseña qué pedazo es de cada uno y debajo va cuánto le toca.
import { aCentavos, type TextoMonto } from '@koontar/core';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Avatar, BotonIcono, Campo, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

type Parte = { nombre: string; monto: TextoMonto | null; escrito: string };

export function Repartida({
  total,
  mia,
  partes,
  iguales,
  moneda,
  alEscribir,
  alQuitar,
  firmes,
}: {
  total: TextoMonto | null;
  mia: TextoMonto | null;
  partes: readonly Parte[];
  iguales: boolean;
  moneda: string;
  alEscribir: (i: number, x: string) => void;
  alQuitar: (i: number) => void;
  /** Cuántas ya están agregadas; la que se está escribiendo no se edita ni se quita. */
  firmes: number;
}) {
  const t = useTema();
  const { perfil } = useEspacio();
  const colores = [t.c.primario, ...t.c.series.slice(1), ...t.c.series];
  const centavos = (m: TextoMonto | null) => (m ? Number(aCentavos(m)) : 0);
  const todo = centavos(total);
  const trozos = [mia, ...partes.map((p) => p.monto)].map(centavos);
  const vacia = partes.length === 0;
  const fila = (
    color: string,
    nombre: string,
    sub: string,
    monto: TextoMonto | null,
    i: number,
  ) => (
    <View
      key={`${nombre}-${i}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingVertical: iguales ? 0 : 6,
        borderTopWidth: i >= 0 ? 1 : 0,
        borderTopColor: t.c.divisor,
      }}
    >
      <Avatar nombre={nombre} tamano={34} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto rol="etiqueta" lineas={1}>
          {nombre}
        </Texto>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
          <Texto rol="nota" tono="suave">
            {sub}
          </Texto>
        </View>
      </View>
      {i >= 0 && !iguales && i < firmes ? (
        <View style={{ width: 150 }}>
          <Campo
            etiqueta={`Lo de ${nombre}`}
            sinEtiqueta
            moneda={moneda}
            value={partes[i]!.escrito}
            placeholder="0.00"
            onChangeText={(x) => alEscribir(i, x)}
          />
        </View>
      ) : (
        <Texto rol="cifra" tono={monto ? 'normal' : 'tenue'}>
          {monto ? textoMonto(monto, moneda) : '—'}
        </Texto>
      )}
      {i >= 0 && i < firmes ? (
        <View style={{ marginRight: -8 }}>
          <BotonIcono icono="x" etiqueta={`Quitar a ${nombre}`} alPresionar={() => alQuitar(i)} />
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          height: 14,
          borderRadius: 7,
          overflow: 'hidden',
          flexDirection: 'row',
          gap: 2,
          backgroundColor: t.c.control,
        }}
      >
        {todo > 0 && !vacia
          ? trozos.map((x, i) =>
              x > 0 ? (
                <View
                  key={i}
                  style={{ flex: x / todo, backgroundColor: colores[i % colores.length] }}
                />
              ) : null,
            )
          : null}
      </View>
      <View>
        {fila(
          colores[0]!,
          perfil?.nombre?.trim() || 'Tú',
          vacia ? 'Tú' : 'Tu parte',
          vacia ? total : mia,
          -1,
        )}
        {partes.map((p, i) =>
          fila(colores[(i + 1) % colores.length]!, p.nombre, 'Te debe', p.monto, i),
        )}
      </View>
      {vacia ? (
        <Texto rol="nota" tono="tenue">
          Por ahora la cuenta es toda tuya. Elige con quién la compartes.
        </Texto>
      ) : null}
    </View>
  );
}
