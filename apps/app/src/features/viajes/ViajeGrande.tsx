// Un viaje en escritorio: su propio pase, con lo que queda y cuánto se puede gastar por día.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import type { Viaje } from '@/lib/tipos';
import { FondoPanel } from '@/ui/cinta';
import { Barra, Boton, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { TemaOscuro, useTema } from '@/ui/tema';

import { cuandoViaje, estadoViaje, rangoFechas } from './logica';

export function ViajeGrande({ v }: { v: Viaje }) {
  const t = useTema();
  return (
    <View
      style={{
        overflow: 'hidden',
        minHeight: 320,
        flexGrow: 1,
        borderRadius: t.radio.xl,
        boxShadow: t.sombra.tinta,
      }}
    >
      <FondoPanel tono="viaje" parejo />
      <TemaOscuro>
        <Cuerpo v={v} />
      </TemaOscuro>
    </View>
  );
}

function Cuerpo({ v }: { v: Viaje }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const e = estadoViaje(v, hoy);
  const abrir = () => {
    hapticos.toque();
    router.push(`/viaje/${v.id}` as never);
  };
  return (
    <View
      style={{ flexGrow: 1, justifyContent: 'space-between', padding: t.esp.xl, gap: t.esp.lg }}
    >
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Abrir el viaje ${v.nombre}`}
        onPress={abrir}
        style={{ gap: 4 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icono nombre="airplane" tamano={18} color={t.c.textoSuave} />
          <Texto rol="etiqueta" tono="suave">
            {cuandoViaje(e) ?? 'Terminado'}
          </Texto>
        </View>
        <Texto rol="display" lineas={2}>
          {v.nombre}
        </Texto>
        <Texto rol="apoyo" tono="suave">
          {rangoFechas(v.desde, v.hasta, hoy)}
        </Texto>
      </Pressable>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
          <View style={{ gap: 2 }}>
            <Texto rol="nota" tono="suave">
              {!e.queda ? 'Gastado' : e.pasado ? 'Te pasaste por' : 'Te quedan'}
            </Texto>
            <Monto
              valor={e.queda ? e.queda.replace('-', '') : v.gastado}
              moneda={v.moneda}
              rol="cifraGrande"
              decimales={false}
              tipo={e.pasado ? 'peligro' : 'neutro'}
            />
          </View>
          {e.porDia ? (
            <View style={{ gap: 2, alignItems: 'flex-end' }}>
              <Texto rol="nota" tono="suave">
                Por día
              </Texto>
              <Monto valor={e.porDia} moneda={v.moneda} rol="cifraGrande" decimales={false} />
            </View>
          ) : null}
        </View>
        {e.uso !== null ? (
          <View style={{ gap: 6 }}>
            <Barra
              valor={e.uso}
              tono={e.pasado ? 'peligro' : e.uso > 0.85 ? 'aviso' : 'primario'}
              etiqueta={`Usaste ${Math.round(e.uso * 100)} % del presupuesto`}
            />
            <Texto rol="nota" tono="suave">
              {`Gastaste ${textoMonto(v.gastado, v.moneda, { decimales: false })} de ${textoMonto(v.presupuesto!, v.moneda, { decimales: false })}`}
            </Texto>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {e.fase === 'antes' ? null : (
            <Boton
              tamano="sm"
              variante="secundario"
              icono="plus"
              etiqueta="Anotar un gasto"
              alPresionar={() =>
                router.push({ pathname: '/registrar', params: { viaje: v.id } } as never)
              }
            />
          )}
          <Boton tamano="sm" variante="secundario" etiqueta="Ver el viaje" alPresionar={abrir} />
        </View>
      </View>
    </View>
  );
}
