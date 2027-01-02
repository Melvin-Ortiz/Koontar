// Cómo se usa Anótalo: qué decir, qué pegar y cómo tomar la foto. Los ejemplos no son un dibujo: se
// leen de verdad, con las cuentas y categorías de la persona, y al tocarlos se prueban.
import { fechas } from '@koontar/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Divisor, Segmentado, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { LEE_PDF } from '../importar/entorno';
import type { ContextoAnotar } from './borrador';
import { entender } from './entender';
import { comoDictar } from './voz';

type Como = 'decir' | 'pegar' | 'factura';
type Consejo = { icono: NombreIcono; titulo: string; texto: string; ejemplo?: string };

/** Como se le cuenta a alguien, con saludo y todo: así se ve que no hay que hablarle raro. */
const NOTA = 'Mira, hoy gasté 500 en el colmado, 200 de pasaje y le presté 1,500 a Rosa';
const DECIR: Consejo[] = [
  {
    icono: 'repeat',
    titulo: 'Si te equivocas, sigue hablando',
    texto: '“500 de comida, no, perdón, 600”',
    ejemplo: '500 de comida, no, perdón, 600',
  },
  {
    icono: 'calendar',
    titulo: 'Di el día y la cuenta, si quieres',
    texto: '“ayer 800 de farmacia con la tarjeta”',
    ejemplo: 'ayer 800 de farmacia con la tarjeta',
  },
  {
    icono: 'money',
    titulo: 'También lo que recibes o mueves',
    texto: '“me pagaron 25,000 y pasé 5,000 al ahorro”',
    ejemplo: 'me pagaron 25,000 y pasé 5,000 al ahorro',
  },
];

const AVISO = 'Banco Popular: consumo de RD$450.00 en FARMACIA con tu tarjeta 1234';
const PEGAR: Consejo[] = [
  {
    icono: 'note',
    titulo: 'Una lista tuya',
    texto: 'De tus notas o de un chat, una cosa por línea',
    ejemplo: 'pan 100\nleche 90\npasaje 70',
  },
  {
    icono: 'envelope',
    titulo: 'Varios mensajes del banco juntos',
    texto: 'SMS, notificaciones o correos, uno debajo del otro',
  },
  {
    icono: 'bank',
    titulo: 'Un pedazo de tu estado de cuenta',
    texto: 'Lo reconocemos y lo importamos completo',
  },
];

const FACTURA: Consejo[] = [
  {
    icono: 'receipt',
    titulo: 'No solo facturas',
    texto: 'También recibos, cotizaciones, luz y teléfono, o una lista a mano',
  },
  {
    icono: 'sun',
    titulo: 'Completa, con luz y sin moverte',
    texto: 'Torcida o con sombra la arreglamos; borrosa, no',
  },
  {
    icono: 'file-text',
    titulo: 'Con código QR, mejor',
    texto: 'Traemos los datos exactos de la DGII',
  },
];

export function GuiaAnotar({ ctx, alUsar }: { ctx: ContextoAnotar; alUsar: (t: string) => void }) {
  const t = useTema();
  const v = useVentana();
  const [como, setComo] = useState<Como>('decir');
  const opciones: { valor: Como; etiqueta: string }[] = [
    { valor: 'decir', etiqueta: comoDictar() ? 'Dictar' : 'Escribir' },
    { valor: 'pegar', etiqueta: 'Pegar' },
    ...(LEE_PDF ? [{ valor: 'factura' as const, etiqueta: 'Foto' }] : []),
  ];
  const pila =
    v.amplia && Platform.OS === 'web'
      ? ({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' } as object)
      : undefined;
  const partes: Record<Como, ReactNode> = {
    decir: (
      <>
        <Dicho
          titulo="Cuéntalo como en una nota de voz"
          texto="Di cuánto fue y en qué. Varios a la vez salen separados."
        />
        <Muestra frase={NOTA} ctx={ctx} alUsar={alUsar} />
        <Consejos de={DECIR} alUsar={alUsar} />
      </>
    ),
    pegar: (
      <>
        <Dicho
          titulo="Copia el mensaje de tu banco y pégalo"
          texto="Sacamos el monto, el comercio, la fecha y la cuenta."
        />
        <Muestra frase={AVISO} ctx={ctx} alUsar={alUsar} />
        <Consejos de={PEGAR} alUsar={alUsar} />
      </>
    ),
    factura: (
      <>
        <Dicho
          titulo="Una foto, y lo anotamos por ti"
          texto="Se lee en tu equipo: la foto no se envía ni se guarda."
        />
        <DibujoFactura />
        <Consejos de={FACTURA} alUsar={alUsar} />
      </>
    ),
  };
  return (
    <View style={{ gap: t.esp.lg }}>
      <Segmentado
        etiqueta="Cómo anotarlo"
        ancho
        opciones={opciones}
        valor={como}
        alCambiar={setComo}
      />
      <View style={pila}>
        {opciones.map(({ valor }) =>
          // Las tres ocupan el mismo sitio: al cambiar de una a otra la tarjeta no crece ni encoge.
          pila || valor === como ? (
            <View
              key={valor}
              aria-hidden={valor !== como}
              style={[
                { gap: t.esp.lg, minWidth: 0 },
                pila && ({ gridArea: '1 / 1' } as object),
                valor !== como && ({ visibility: 'hidden' } as object),
              ]}
            >
              {partes[valor]}
            </View>
          ) : null,
        )}
      </View>
    </View>
  );
}

function Dicho({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="subtitulo" rolAccesible="header">
        {titulo}
      </Texto>
      <Texto rol="apoyo" tono="suave">
        {texto}
      </Texto>
    </View>
  );
}

/** Una frase y lo que sale de ella, leída de verdad. */
function Muestra({
  frase,
  ctx,
  alUsar,
}: {
  frase: string;
  ctx: ContextoAnotar;
  alUsar: (t: string) => void;
}) {
  const t = useTema();
  const { amplia } = useVentana();
  const leido = useMemo(() => entender(frase, ctx, (n) => `muestra-${n}`), [frase, ctx]);
  const filas = leido.tipo === 'borradores' ? leido.borradores : [];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Probar con este ejemplo: ${frase}`}
      onPress={() => {
        hapticos.toque();
        alUsar(frase);
      }}
      style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
        borderRadius: t.radio.md,
        borderWidth: 1,
        borderColor: hovered || pressed ? t.c.primario : 'transparent',
        backgroundColor: t.c.fondo,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 12,
      })}
    >
      <Texto rol="cuerpo">{`“${frase}”`}</Texto>
      <Divisor />
      {filas.map((b) => {
        const c = ctx.categorias.find((x) => x.id === b.categoriaId);
        const cuenta = ctx.cuentas.find((x) => x.id === b.cuentaId);
        const debe = b.tipo === 'me_deben';
        return (
          <View key={b.solicitud} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icono
              nombre={debe ? 'hand-coins' : ((c?.icono ?? 'receipt') as NombreIcono)}
              tamano={22}
              color={t.c.textoSuave}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="etiqueta" lineas={1}>
                {b.descripcion}
              </Texto>
              <Texto rol="nota" tono="suave" lineas={1}>
                {[
                  debe ? 'Te lo deben' : c?.nombre,
                  // En un teléfono no cabe entera, y cortada no dice nada.
                  amplia ? cuenta?.nombre : null,
                  b.fecha === ctx.hoy ? 'Hoy' : fechas.corta(b.fecha, ctx.hoy),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Texto>
            </View>
            <Monto valor={b.monto} moneda={b.moneda} decimales={false} />
          </View>
        );
      })}
    </Pressable>
  );
}

/** Lo que conviene saber; si trae un ejemplo, se toca y se prueba. */
function Consejos({ de, alUsar }: { de: readonly Consejo[]; alUsar: (t: string) => void }) {
  const t = useTema();
  return (
    <View style={{ gap: 4 }}>
      {de.map((c) => {
        const cuerpo = (
          <>
            <Icono nombre={c.icono} tamano={22} color={t.c.textoSuave} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="etiqueta">{c.titulo}</Texto>
              <Texto rol="nota" tono="suave">
                {c.texto}
              </Texto>
            </View>
          </>
        );
        const caja = {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          minHeight: 54,
          paddingVertical: 6,
        } as const;
        if (!c.ejemplo)
          return (
            <View key={c.titulo} style={caja}>
              {cuerpo}
            </View>
          );
        const ejemplo = c.ejemplo;
        return (
          <Pressable
            key={c.titulo}
            accessibilityRole="button"
            accessibilityLabel={`${c.titulo}. Probar con: ${ejemplo.replace(/\n/g, ', ')}`}
            onPress={() => {
              hapticos.toque();
              alUsar(ejemplo);
            }}
            style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
              ...caja,
              marginHorizontal: -10,
              paddingHorizontal: 10,
              borderRadius: t.radio.md,
              backgroundColor: hovered || pressed ? t.c.fondo : 'transparent',
            })}
          >
            {cuerpo}
            <Icono nombre="caret-right" tamano={16} color={t.c.textoTenue} peso="bold" />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Una factura entera dentro del marco de la cámara, con el total a la vista. */
function DibujoFactura() {
  const t = useTema();
  const raya = (ancho: number, alto = 5, fuerte = false) => (
    <View
      style={{
        width: ancho,
        height: alto,
        borderRadius: 3,
        backgroundColor: fuerte ? t.c.primario : t.c.control,
      }}
    />
  );
  const renglon = (a: number, b: number, fuerte = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      {raya(a, fuerte ? 8 : 5, fuerte)}
      {raya(b, fuerte ? 8 : 5, fuerte)}
    </View>
  );
  return (
    <View
      accessible={false}
      aria-hidden
      style={{
        alignItems: 'center',
        paddingVertical: 18,
        borderRadius: t.radio.md,
        backgroundColor: t.c.fondo,
      }}
    >
      <View style={{ width: 168, height: 172, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={168} height={172} style={{ position: 'absolute' }}>
          <Path
            d="M2 24V10a8 8 0 0 1 8-8h14M144 2h14a8 8 0 0 1 8 8v14M166 148v14a8 8 0 0 1-8 8h-14M24 170H10a8 8 0 0 1-8-8v-14"
            stroke={t.c.primario}
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <View
          style={{
            width: 118,
            paddingHorizontal: 12,
            paddingVertical: 14,
            gap: 9,
            borderRadius: 6,
            backgroundColor: t.c.superficie,
            boxShadow: t.sombra.tarjeta,
          }}
        >
          <View style={{ alignItems: 'center', gap: 5 }}>
            {raya(62, 7)}
            {raya(40)}
          </View>
          <Divisor />
          {renglon(44, 22)}
          {renglon(34, 18)}
          {renglon(50, 22)}
          <Divisor />
          {renglon(30, 34, true)}
        </View>
      </View>
    </View>
  );
}
