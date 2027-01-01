// Lo que acompaña al cuadro mientras no hay nada escrito: lo que más se anota, para repetirlo con
// un toque; cómo se entiende una frase, con las categorías y cuentas de la persona; y qué más vale.
import { fechas } from '@koontar/core';
import { useMemo } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Divisor, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { FichasElegir } from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import type { ContextoAnotar } from './borrador';
import { entender } from './entender';
import { fraseDe, loQueMasAnotas } from './frecuentes';
import { comoDictar } from './voz';

const VARIOS = 'ayer 500 de comida, 200 de pasaje y 1,300 de gasolina';
const MAS: { icono: NombreIcono; que: string; ejemplo: string }[] = [
  { icono: 'money', que: 'Lo que recibes', ejemplo: 'me pagaron 25,000 de la quincena' },
  { icono: 'transfer', que: 'Entre tus cuentas', ejemplo: 'pasé 5,000 de la nómina al ahorro' },
  { icono: 'hand-coins', que: 'Lo que prestas', ejemplo: 'le presté 1,500 a Rosa' },
];

/** null si todavía no hay nada que se repita. */
export function useFrecuentes(ctx: ContextoAnotar | null) {
  return useMemo(() => (ctx ? loQueMasAnotas(ctx.historia, ctx.hoy) : []), [ctx]);
}

export function LoQueMasAnotas({
  ctx,
  alSumar,
}: {
  ctx: ContextoAnotar;
  alSumar: (frase: string) => void;
}) {
  const v = useVentana();
  const { moneda } = useEspacio();
  const lista = useFrecuentes(ctx);
  return (
    <FichasElegir
      etiqueta="Lo que más anotas"
      columnas={v.amplia ? 2 : 1}
      accion
      opciones={lista.map((f) => ({
        valor: f.nombre,
        titulo: f.nombre,
        detalle: textoMonto(f.monto, moneda, { decimales: false }),
        icono: (ctx.categorias.find((c) => c.id === f.categoriaId)?.icono ??
          'receipt') as NombreIcono,
      }))}
      elegidas={[]}
      alElegir={(n) => alSumar(fraseDe(lista.find((f) => f.nombre === n)!))}
    />
  );
}

/** Una frase y lo que sale de ella, leída de verdad. */
export function Muestra({ ctx, alUsar }: { ctx: ContextoAnotar; alUsar: (t: string) => void }) {
  const t = useTema();
  const leido = useMemo(() => entender(VARIOS, ctx, (n) => `muestra-${n}`), [ctx]);
  const filas = leido.tipo === 'borradores' ? leido.borradores : [];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Probar con este ejemplo: ${VARIOS}`}
      onPress={() => {
        hapticos.toque();
        alUsar(VARIOS);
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
      <Texto rol="cuerpo">{`“${VARIOS}”`}</Texto>
      <Divisor />
      {filas.map((b) => {
        const c = ctx.categorias.find((x) => x.id === b.categoriaId);
        const cuenta = ctx.cuentas.find((x) => x.id === b.cuentaId);
        return (
          <View key={b.solicitud} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icono
              nombre={(c?.icono ?? 'receipt') as NombreIcono}
              tamano={22}
              color={t.c.textoSuave}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="etiqueta" lineas={1}>
                {b.descripcion}
              </Texto>
              <Texto rol="nota" tono="suave" lineas={1}>
                {[c?.nombre, cuenta?.nombre, fechas.corta(b.fecha, ctx.hoy)]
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

export function TambienEntiende({ alUsar }: { alUsar: (t: string) => void }) {
  const t = useTema();
  return (
    <View style={{ gap: 4 }}>
      {MAS.map((e) => (
        <Pressable
          key={e.que}
          accessibilityRole="button"
          accessibilityLabel={`${e.que}. Probar con: ${e.ejemplo}`}
          onPress={() => {
            hapticos.toque();
            alUsar(e.ejemplo);
          }}
          style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            minHeight: 54,
            marginHorizontal: -10,
            paddingHorizontal: 10,
            borderRadius: t.radio.md,
            backgroundColor: hovered || pressed ? t.c.fondo : 'transparent',
          })}
        >
          <Icono nombre={e.icono} tamano={22} color={t.c.textoSuave} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto rol="etiqueta">{e.que}</Texto>
            <Texto rol="nota" tono="suave">{`“${e.ejemplo}”`}</Texto>
          </View>
          <Icono nombre="caret-right" tamano={16} color={t.c.textoTenue} peso="bold" />
        </Pressable>
      ))}
    </View>
  );
}

export function NotaPrivacidad() {
  return (
    <Texto rol="nota" tono="tenue">
      {Platform.OS === 'web' && comoDictar() === 'navegador'
        ? 'Nada se guarda sin tu confirmación, y las fotos no se guardan. La voz la convierte tu navegador.'
        : 'Nada se guarda sin tu confirmación, y las fotos no se guardan.'}
    </Texto>
  );
}
