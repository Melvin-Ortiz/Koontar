// Un viaje de un vistazo: lo que queda, la barra y cuánto por día. Sale en Viajes y en Inicio.
import { router } from 'expo-router';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import type { Viaje } from '@/lib/tipos';
import { Barra, Tarjeta, Texto, Reparto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import { estadoViaje, rangoFechas } from './logica';

export function TarjetaViaje({ v }: { v: Viaje }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const e = estadoViaje(v, hoy);
  const abs = (m: string) => m.replace('-', '');
  const cuando =
    e.fase === 'antes'
      ? `Sales en ${e.dias} ${e.dias === 1 ? 'día' : 'días'}`
      : e.fase === 'durante'
        ? e.dias === 1
          ? 'Último día'
          : `Quedan ${e.dias} días`
        : rangoFechas(v.desde, v.hasta, hoy);
  return (
    <Tarjeta
      alPresionar={() => router.push(`/viaje/${v.id}` as never)}
      etiqueta={`Abrir el viaje ${v.nombre}`}
      estilo={{ gap: t.esp.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Icono nombre="airplane" tamano={22} color={t.c.primario} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" lineas={2}>
            {v.nombre}
          </Texto>
        </View>
        <Texto rol="etiqueta" tono="suave">
          {cuando}
        </Texto>
      </View>
      <Reparto>
        <View style={{ gap: 2 }}>
          <Texto rol="etiqueta" tono={e.pasado ? 'peligro' : 'suave'}>
            {!e.queda ? 'Gastado' : e.pasado ? 'Te pasaste por' : 'Te quedan'}
          </Texto>
          <Monto
            valor={e.queda ? abs(e.queda) : v.gastado}
            moneda={v.moneda}
            rol="cifraGrande"
            decimales={false}
            tipo={e.pasado ? 'peligro' : 'neutro'}
          />
        </View>
        {e.porDia ? (
          <View style={{ gap: 2 }}>
            <Texto rol="etiqueta" tono="suave">
              Por día
            </Texto>
            <Monto valor={e.porDia} moneda={v.moneda} rol="cifraGrande" decimales={false} />
          </View>
        ) : null}
      </Reparto>
      {e.uso !== null ? (
        <Barra
          valor={e.uso}
          tono={e.pasado ? 'peligro' : e.uso > 0.85 ? 'aviso' : 'primario'}
          etiqueta={`Usaste ${Math.round(e.uso * 100)} % del presupuesto`}
        />
      ) : null}
    </Tarjeta>
  );
}
