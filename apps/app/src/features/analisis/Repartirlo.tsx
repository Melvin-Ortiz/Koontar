// Una manera de repartir el sueldo (50, 30 y 20) al lado de cómo se fue el mes pasado.
import { aCentavos, deCentavos, fechas, proporcion } from '@koontar/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useResumen } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Barra, Boton, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

const PARTES = [
  { clave: 'fijos', titulo: 'Lo necesario', nota: 'Casa, comida, transporte', parte: 50n },
  { clave: 'flexibles', titulo: 'Tus gustos', nota: 'Salidas, compras, antojos', parte: 30n },
  { clave: 'neto', titulo: 'Ahorro y deudas', nota: 'Tu fondo, tus metas', parte: 20n },
] as const;

export function Repartirlo({ neto }: { neto: string | null }) {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const mes = fechas.inicioDeMes(fechas.sumarMeses(hoy, -1));
  const q = useResumen(mes, fechas.finDeMes(mes));
  // La comparación solo vale en pesos: la calculadora es del sueldo dominicano.
  const antes = moneda === 'DOP' && q.data && Number(q.data.ingresos) > 0 ? q.data : null;
  const base = neto ?? '0.00';
  return (
    <Seccion titulo="Cómo repartirlo" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.lg, justifyContent: 'space-between' }}>
        {PARTES.map((p) => {
          const toca = deCentavos((aCentavos(base) * p.parte) / 100n);
          const fue = antes ? antes[p.clave] : null;
          const suyo = fue && antes ? Math.max(0, proporcion(fue, antes.ingresos)) : null;
          const mal =
            suyo !== null &&
            (p.clave === 'neto' ? suyo * 100 < Number(p.parte) : suyo * 100 > Number(p.parte));
          return (
            <View key={p.clave} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texto>{`${p.titulo}, ${p.parte} %`}</Texto>
                  <Texto rol="nota" tono="suave">
                    {p.nota}
                  </Texto>
                </View>
                <Monto valor={toca} moneda="DOP" decimales={false} />
              </View>
              <Barra
                valor={suyo ?? Number(p.parte) / 100}
                tono={mal ? 'aviso' : 'exito'}
                alto={6}
                etiqueta={
                  suyo === null
                    ? `${p.parte} % de tu sueldo`
                    : `El mes pasado, ${Math.round(suyo * 100)} % de lo que entró`
                }
              />
              {fue && suyo !== null ? (
                <Texto rol="nota" tono={mal ? 'aviso' : 'tenue'}>
                  {`En ${fechas.nombreMes(mes).split(' ')[0]!.toLowerCase()} fue el ${Math.round(suyo * 100)} %: ${textoMonto(fue, 'DOP', { decimales: false })}.`}
                </Texto>
              ) : null}
            </View>
          );
        })}
        <Boton
          variante="secundario"
          icono="target"
          etiqueta="Ponerle límite a mis gastos"
          alPresionar={() => router.push('/plan')}
        />
      </Tarjeta>
    </Seccion>
  );
}
