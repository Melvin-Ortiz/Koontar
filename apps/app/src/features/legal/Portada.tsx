// El marco de las pantallas de antes de entrar: la escena de la marca y, al lado o debajo, lo que
// se pide.
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Texto } from '@/ui/componentes';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const ESCENA = require('../../../assets/escenas/entrar.webp');

/**
 * Teléfono y tableta: la escena arriba, a todo el ancho, y el formulario en una hoja que sube sobre
 * ella. Escritorio: el formulario a la izquierda y la escena a la derecha, a toda la altura, con el
 * mensaje en un bloque de color sólido (nunca texto sobre la foto).
 */
export function Portada({ children }: { children: ReactNode }) {
  const t = useTema();
  const v = useVentana();
  const ins = useSafeAreaInsets();
  const [altoHoja, setAltoHoja] = useState(0);
  if (!v.grande) {
    // La escena cede sitio al formulario: al entrar se ve hasta el botón, en cualquier teléfono.
    const comoda = Math.min(v.clase === 'tablet' ? 420 : 300, Math.max(200, v.alto * 0.34));
    const libre = altoHoja > 0 ? v.alto - altoHoja + 28 : comoda;
    const altoEscena = Math.round(Math.max(110, Math.min(comoda, libre)));
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: t.c.fondo }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={ESCENA}
          style={{ width: '100%', height: altoEscena }}
          contentFit="cover"
          contentPosition={{ top: '42%', left: '54%' }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <View
          style={{
            flexGrow: 1,
            marginTop: -28,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: t.c.fondo,
            alignItems: 'center',
            paddingHorizontal: t.esp.xl,
            paddingTop: t.esp.xl,
            paddingBottom: t.esp.xxl + ins.bottom,
          }}
        >
          <View
            onLayout={(e) =>
              setAltoHoja(e.nativeEvent.layout.height + t.esp.xl + t.esp.xxl + ins.bottom)
            }
            style={{ width: '100%', alignItems: 'center', gap: t.esp.xl }}
          >
            <View style={{ width: '100%', maxWidth: 420 }}>
              <Marca tamano={40} />
            </View>
            {children}
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.c.fondo }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, padding: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <Marca tamano={44} />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 32 }}
        >
          {children}
        </View>
      </ScrollView>
      <View style={{ flex: v.clase === 'ancho' ? 1.15 : 1, backgroundColor: t.c.tinta }}>
        <Image
          source={ESCENA}
          style={{ flex: 1 }}
          contentFit="cover"
          contentPosition={{ top: '45%', left: '58%' }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <View style={{ paddingHorizontal: 56, paddingVertical: 44, gap: 10 }}>
          <Texto rol="display" tono="sobreTinta" estilo={{ maxWidth: 520 }}>
            Cada decisión cuenta.
          </Texto>
          <Texto tono="sobreTinta" estilo={{ opacity: 0.88, maxWidth: 520 }}>
            Sabe cuánto te queda hasta cobrar.
          </Texto>
        </View>
      </View>
    </View>
  );
}
