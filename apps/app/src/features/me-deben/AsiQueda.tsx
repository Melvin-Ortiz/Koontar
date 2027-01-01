// Un préstamo antes y después: lo que te debe esa persona sube y tu cuenta baja lo mismo.
import { View } from 'react-native';

import { Texto } from '@/ui/componentes';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

export type Cambio = { icono: NombreIcono; nombre: string; antes: string; despues: string | null };

export function AsiQueda({ cambios, nota }: { cambios: readonly Cambio[]; nota: string }) {
  const t = useTema();
  return (
    <View style={{ gap: 8 }}>
      {cambios.map((c) => (
        <View
          key={c.nombre}
          style={{
            gap: 6,
            padding: 14,
            borderRadius: t.radio.md,
            backgroundColor: t.c.fondo,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icono nombre={c.icono} tamano={18} color={t.c.textoSuave} />
            <Texto rol="nota" tono="suave" lineas={1}>
              {c.nombre}
            </Texto>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <Texto rol="cifra" tono="suave">
              {c.antes}
            </Texto>
            <Icono nombre="arrow-right" tamano={16} color={t.c.textoTenue} />
            <Texto rol="cifra" tono={c.despues ? 'normal' : 'tenue'}>
              {c.despues ?? 'Escribe el monto'}
            </Texto>
          </View>
        </View>
      ))}
      <Texto rol="nota" tono="tenue">
        {nota}
      </Texto>
    </View>
  );
}
