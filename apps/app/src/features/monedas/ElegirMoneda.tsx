// La lista de monedas: primero las que la persona usa, luego las demás del catálogo.
import { View } from 'react-native';

import { useMonedasEnUso } from '@/features/ajustes/tasa';
import { primeroLoUltimo, useRecientes } from '@/features/historia/recientes';
import { useMonedas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Divisor, Fila, Seccion, Texto } from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

export function ElegirMoneda({
  visible,
  alCerrar,
  elegida,
  alElegir,
  primero = [],
  titulo = 'Moneda',
}: {
  visible: boolean;
  alCerrar: () => void;
  elegida: string;
  alElegir: (moneda: string) => void;
  primero?: string[];
  titulo?: string;
}) {
  const t = useTema();
  const { moneda } = useEspacio();
  const enUso = useMonedasEnUso();
  const catalogo = useMonedas();
  const nombres = new Map((catalogo.data ?? []).map((m) => [m.codigo, m.nombre]));
  const { ultimos } = useRecientes();
  const tuyas = [...new Set([...primero, moneda, ...primeroLoUltimo(enUso, ultimos, (m) => m)])];
  const demas = [...nombres.keys()].filter((m) => !tuyas.includes(m));

  const bloque = (lista: string[]) => (
    <Seccion>
      {lista.map((m, i) => (
        <View key={m}>
          {i > 0 ? <Divisor sangria={76} /> : null}
          <Fila
            inicio={
              <View style={{ width: 48 * t.escalaLetra }}>
                <Texto rol="cuerpoFuerte" tono="suave">
                  {simbolo(m)}
                </Texto>
              </View>
            }
            titulo={nombres.get(m) ?? m}
            subtitulo={m}
            seleccionada={m === elegida}
            flecha={false}
            fin={
              m === elegida ? <Icono nombre="check" tamano={20} color={t.c.primario} /> : undefined
            }
            alPresionar={() => alElegir(m)}
          />
        </View>
      ))}
    </Seccion>
  );

  return (
    <Hoja visible={visible} alCerrar={alCerrar} titulo={titulo}>
      {bloque(tuyas)}
      {demas.length > 0 ? bloque(demas) : null}
    </Hoja>
  );
}
