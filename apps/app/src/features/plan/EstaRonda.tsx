// La ronda que se está recogiendo: cuánto se ha juntado, para quién es y quién falta por pagar.
import { fechas, multiplicar, ORGANIZADOR, restar } from '@koontar/core';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import type { San } from '@/lib/tipos';
import { Barra, Insignia, Kpi, Reparto, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';

export function EstaRonda({
  san,
  ronda,
  pagos,
  nombre,
  alAbrir,
}: {
  san: San;
  ronda: { ronda: number; fecha: string; recibe: number };
  pagos: readonly { ronda: number; turno: number }[];
  nombre: (turno: number) => string;
  alAbrir: () => void;
}) {
  const t = useTema();
  const { moneda, hoy } = useEspacio();
  // Quien organiza no paga su propia ronda.
  const todos = Array.from({ length: san.participantes }, (_, k) => k + 1).filter(
    (n) => !(ronda.recibe === ORGANIZADOR && san.organizo && n === san.mi_turno),
  );
  const pagaron = new Set(pagos.filter((p) => p.ronda === ronda.ronda).map((p) => p.turno));
  const van = todos.filter((n) => pagaron.has(n)).length;
  const meta = multiplicar(san.cuota, String(todos.length));
  const junto = multiplicar(san.cuota, String(van));
  const quien =
    ronda.recibe === san.mi_turno ? 'Te toca a ti' : `Le toca a ${corto(nombre(ronda.recibe))}`;
  return (
    <Seccion
      titulo={`Ronda ${ronda.ronda}`}
      accion={{ etiqueta: 'Marcar pagos', alPresionar: alAbrir }}
      sinCaja
    >
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'space-between' }}>
        <Texto rol="apoyo" tono="suave">
          {`${quien}, ${fechas.relativa(ronda.fecha, hoy).toLowerCase()}.`}
        </Texto>
        <Barra
          valor={todos.length ? van / todos.length : 0}
          tono="entrada"
          alto={12}
          motiva
          etiqueta={`Pagaron ${van} de ${todos.length}`}
        />
        <Reparto>
          <Kpi
            etiqueta="Se ha juntado"
            valor={<Monto valor={junto} moneda={moneda} decimales={false} />}
          />
          <Kpi
            etiqueta="Falta"
            valor={<Monto valor={restar(meta, junto)} moneda={moneda} decimales={false} />}
          />
          <Kpi etiqueta="Pagaron" valor={`${van} de ${todos.length}`} />
        </Reparto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
          {todos.slice(0, 16).map((n) => (
            <Insignia
              key={n}
              icono={pagaron.has(n) ? 'check' : 'clock'}
              etiqueta={corto(nombre(n))}
              tono={pagaron.has(n) ? 'exito' : 'neutro'}
            />
          ))}
          {todos.length > 16 ? (
            <Insignia etiqueta={`y ${todos.length - 16} más`} tono="neutro" />
          ) : null}
        </View>
      </Tarjeta>
    </Seccion>
  );
}
