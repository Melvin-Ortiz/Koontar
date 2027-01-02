// A tu medida: todo lo que Koontar puede hacer por la persona. Arriba lo que más le serviría ahora;
// al lado, lo que ya hace. No es una lista de pendientes: nada está en rojo ni dice que falta.
import { router } from 'expo-router';
import { View } from 'react-native';

import { useMejoras } from '@/features/medida/datos';
import type { Mejora } from '@/features/medida/logica';
import {
  Boton,
  Divisor,
  Esqueleto,
  FichaIcono,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { Parejas } from '@/ui/Parejas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function ATuMedida() {
  const t = useTema();
  const v = useVentana();
  const lista = useMejoras();
  const cabecera = <Cabecera titulo="A tu medida" volver />;
  if (!lista)
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={180} radio={t.radio.lg} />
        <Esqueleto alto={260} radio={t.radio.lg} />
      </Pantalla>
    );
  const puede = lista.filter((m) => !m.hecha);
  const hechas = lista.filter((m) => m.hecha);
  const [primera, ...otras] = puede;

  const destacada = primera ? (
    <Destacada key="primera" m={primera} />
  ) : (
    <Tarjeta key="todo" tono="tinta" panel="inicio" estilo={{ padding: t.esp.xl, gap: t.esp.sm }}>
      <Texto rol="titulo" tono="sobreTinta">
        Koontar está a tu medida
      </Texto>
      <Texto tono="sobreTinta">Ya hace por ti todo lo que sabe hacer.</Texto>
    </Tarjeta>
  );
  const mas =
    otras.length > 0 ? (
      <Seccion
        key="mas"
        titulo="También puede"
        pie="Cuando quieras. Koontar funciona igual sin esto."
      >
        {otras.map((m, k) => (
          <View key={m.id}>
            {k ? <Divisor sangria={70} /> : null}
            <Fila
              icono={m.icono}
              titulo={m.titulo}
              subtitulo={m.porque}
              alPresionar={() => router.push(m.ruta as never)}
            />
          </View>
        ))}
      </Seccion>
    ) : null;
  const ya =
    hechas.length > 0 ? (
      <Seccion key="ya" titulo="Ya lo hace por ti">
        {hechas.map((m, k) => (
          <View key={m.id}>
            {k ? <Divisor sangria={54} /> : null}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.esp.md,
                paddingHorizontal: t.esp.lg,
                minHeight: 52,
              }}
            >
              <Icono nombre="check-circle" tamano={24} color={t.c.exito} />
              <Texto estilo={{ flex: 1, minWidth: 0 }}>{m.ya}</Texto>
            </View>
          </View>
        ))}
      </Seccion>
    ) : null;

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
      {cabecera}
      {v.grande ? (
        <Parejas izquierda={[destacada, mas]} derecha={[ya]} />
      ) : (
        <>
          {destacada}
          {mas}
          {ya}
        </>
      )}
    </Pantalla>
  );
}

function Destacada({ m }: { m: Mejora }) {
  const t = useTema();
  return (
    <Tarjeta estilo={{ gap: t.esp.lg, padding: t.esp.xl, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.lg }}>
        <FichaIcono nombre={m.icono} tono="primario" tamano={56} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto rol="titulo" rolAccesible="header">
            {m.titulo}
          </Texto>
          <Texto tono="suave">{m.porque}</Texto>
        </View>
      </View>
      <View style={{ alignItems: 'flex-start' }}>
        <Boton etiqueta={m.accion} llamado alPresionar={() => router.push(m.ruta as never)} />
      </View>
    </Tarjeta>
  );
}
