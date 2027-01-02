// Al lado de un movimiento, en escritorio: cuánto va en ese sitio, si este se salió de lo normal
// y los otros; o cómo están hoy las cuentas entre las que se movió.
import { fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { useMovimiento } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { Divisor, Esqueleto, Fila, Seccion, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Apartado, Apartados } from '@/ui/formulario';
import { GraficoBarras } from '@/ui/graficos';
import { useTema } from '@/ui/tema';

import { useHistoria } from '../historia/datos';
import { nombreComercio } from '../historia/nombre';
import { ICONO_TIPO } from '../patrimonio/logica';
import { contextoDe } from './contexto';
import { useCatalogos } from './FilaMovimiento';
import { resumir } from './logica';

const OTROS = 5;

export function ContextoMovimiento({ id }: { id: string }) {
  const t = useTema();
  const { hoy, moneda } = useEspacio();
  const historia = useHistoria();
  const q = useMovimiento(id);
  const cat = useCatalogos();
  const c = useMemo(
    () => (historia.data ? contextoDe(historia.data, id, hoy) : null),
    [historia.data, id, hoy],
  );
  if (historia.isPending || q.isPending || cat.cargando)
    return <Esqueleto alto={320} radio={t.radio.lg} />;
  const m = q.data;
  if (!m) return null;
  const d = (x: string) => textoMonto(x, moneda, { decimales: false });

  if (!c) {
    const r = resumir(m);
    const cuentas = [r.origen, r.destino].flatMap((x) => {
      const k = x ? cat.cuentas.get(x) : undefined;
      return k ? [k] : [];
    });
    if (cuentas.length === 0) return null;
    return (
      <Seccion titulo="Cómo están hoy esas cuentas">
        {cuentas.map((k, i) => (
          <View key={k.id}>
            {i > 0 ? <Divisor sangria={70} /> : null}
            <Fila
              icono={ICONO_TIPO[k.tipo]}
              titulo={k.nombre}
              valor={<Monto valor={k.saldo} moneda={k.moneda} />}
              alPresionar={() => router.push(`/cuenta/${k.id}` as never)}
            />
          </View>
        ))}
      </Seccion>
    );
  }

  const nombre = nombreComercio(m.comercio ?? m.descripcion ?? '');
  const gasto = m.tipo === 'gasto';
  const mas = c.frente === null ? null : Math.round(Math.abs(c.frente - 1) * 100);
  const lectura =
    c.veces === 1
      ? 'Es el primero en los últimos seis meses.'
      : mas === null
        ? `${c.veces} veces en los últimos seis meses.`
        : mas < 15
          ? `${c.veces} veces en los últimos seis meses. Este está en lo normal.`
          : `${c.veces} veces en los últimos seis meses. Este es un ${mas} % ${c.frente! > 1 ? 'más alto' : 'más bajo'} que los demás.`;
  return (
    <Seccion
      titulo={gasto ? `Cuánto va en ${corto(nombre)}` : `Cuánto ha entrado de ${corto(nombre)}`}
    >
      <Apartados>
        <View style={{ gap: t.esp.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
            <View style={{ gap: 2 }}>
              <Texto rol="nota" tono="suave">
                {gasto ? 'Llevas gastado' : 'Has recibido'}
              </Texto>
              <Texto rol="cifraGrande">{d(c.total)}</Texto>
            </View>
            {c.veces > 1 ? (
              <View style={{ gap: 2, alignItems: 'flex-end' }}>
                <Texto rol="nota" tono="suave">
                  Cada vez, en promedio
                </Texto>
                <Texto rol="cifraGrande">{d(c.promedio)}</Texto>
              </View>
            ) : null}
          </View>
          <Texto rol="apoyo" tono="suave">
            {lectura}
          </Texto>
        </View>
        {c.veces > 1 ? (
          <GraficoBarras
            alto={130}
            etiquetas={c.meses.map((x) => fechas.nombreMesCorto(x.mes))}
            largas={c.meses.map((x) => fechas.nombreMes(x.mes))}
            formato={d}
            series={[{ nombre: gasto ? 'Gastaste' : 'Recibiste', color: t.c.primario }]}
            valores={[c.meses.map((x) => x.total)]}
            resumen={`${corto(nombre)}, mes por mes. En total, ${d(c.total)}.`}
          />
        ) : null}
        {c.otros.length > 0 ? (
          <Apartado titulo="Los otros">
            <View style={{ marginHorizontal: -t.esp.lg }}>
              {c.otros.slice(0, OTROS).map((h, i) => (
                <View key={h.id}>
                  {i > 0 ? <Divisor sangria={t.esp.lg} /> : null}
                  <Fila
                    titulo={fechas.larga(h.fecha).replace(/^./, (x) => x.toUpperCase())}
                    valor={
                      <Monto
                        valor={h.importe.replace('-', '')}
                        moneda={cat.cuentas.get(h.cuentaId)?.moneda ?? moneda}
                      />
                    }
                    alPresionar={() => router.replace(`/movimiento/${h.id}` as never)}
                  />
                </View>
              ))}
            </View>
          </Apartado>
        ) : null}
      </Apartados>
    </Seccion>
  );
}
