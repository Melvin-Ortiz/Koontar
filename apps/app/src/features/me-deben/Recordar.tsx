// Un recordatorio ya escrito para quien debe. Koontar no manda nada: se abre en WhatsApp o se copia,
// y lo envía la persona.
import { useState } from 'react';
import { Linking, Platform, Share, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Boton, Campo, Chips, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useEmergente } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { recordatorio } from './logica';

export function Recordar({ deben }: { deben: readonly CuentaConSaldo[] }) {
  const t = useTema();
  const v = useVentana();
  const { hoy } = useEspacio();
  const emergente = useEmergente();
  const [quien, setQuien] = useState<string | null>(null);
  const [escrito, setEscrito] = useState<{ id: string; texto: string } | null>(null);
  const c = deben.find((x) => x.id === quien) ?? deben[0];
  if (!c) return null;
  const propuesto = recordatorio({
    nombre: c.nombre,
    monto: textoMonto(c.saldo, c.moneda),
    fecha: c.fecha_vencimiento,
    hoy,
  });
  const texto = escrito?.id === c.id ? escrito.texto : propuesto;
  const copiar = async () => {
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(texto);
        emergente('Mensaje copiado');
      } else await Share.share({ message: texto });
    } catch {
      emergente('No se pudo copiar. Márcalo y cópialo a mano.', { error: true });
    }
  };
  return (
    <Seccion titulo="Recordárselo" sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md, justifyContent: 'space-between' }}>
        {deben.length > 1 ? (
          <Chips
            etiqueta="A quién"
            opciones={deben.slice(0, 6).map((x) => ({ valor: x.id, etiqueta: corto(x.nombre) }))}
            activos={[c.id]}
            alCambiar={setQuien}
          />
        ) : null}
        <Campo
          etiqueta="Mensaje"
          value={texto}
          onChangeText={(x) => setEscrito({ id: c.id, texto: x })}
          multiline
          // En el teléfono el mensaje ocupa más renglones: se lee entero antes de mandarlo.
          numberOfLines={v.amplia ? 2 : 4}
          maxLength={500}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
          <Boton
            etiqueta="Abrir en WhatsApp"
            icono="external"
            variante="secundario"
            deshabilitado={!texto.trim()}
            alPresionar={() =>
              void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`)
            }
          />
          <Boton
            etiqueta={Platform.OS === 'web' ? 'Copiar' : 'Compartir'}
            icono="copy"
            variante="fantasma"
            deshabilitado={!texto.trim()}
            alPresionar={() => void copiar()}
          />
        </View>
        <Texto rol="nota" tono="tenue">
          Lo mandas tú. Koontar no le escribe a nadie.
        </Texto>
      </Tarjeta>
    </Seccion>
  );
}
