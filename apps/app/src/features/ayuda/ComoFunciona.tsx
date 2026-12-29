// "Cómo funciona": cuatro láminas que enseñan la app con la app, no con párrafos. Sale una vez al
// terminar el registro y se puede volver a ver desde Ayuda.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanResponder, View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { FondoPanel } from '@/ui/cinta';
import { Barra, Boton, FichaIcono, Texto } from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { Aparece, useConteo } from '@/ui/movimiento';
import { useTema } from '@/ui/tema';

const LAMINAS: { titulo: string; texto: string; dibujo: () => ReactNode }[] = [
  {
    titulo: 'Anótalo como lo dirías',
    texto: 'Escríbelo, díctalo o toma una foto de la factura. Koontar pone la categoría.',
    dibujo: () => <DibujoAnotar />,
  },
  {
    titulo: 'Lo que puedes gastar',
    texto: 'Lo que tienes, menos lo que ya está comprometido, hasta que vuelvas a cobrar.',
    dibujo: () => <DibujoPuedes />,
  },
  {
    titulo: 'Tu banco se anota solo',
    texto: 'Sube el estado de cuenta y revisa. Se lee en tu equipo: el archivo no se envía.',
    dibujo: () => <DibujoBanco />,
  },
  {
    titulo: 'Junta para lo que quieres',
    texto: 'Ponle nombre y fecha. Te decimos cuánto apartar y si vas a tiempo.',
    dibujo: () => <DibujoMeta />,
  },
];

export function ComoFunciona({ alCerrar, final }: { alCerrar: () => void; final?: string }) {
  const t = useTema();
  const [i, setI] = useState(0);
  const lamina = LAMINAS[i]!;
  const ultima = i === LAMINAS.length - 1;
  const ir = (n: number) => {
    if (n < 0 || n >= LAMINAS.length) return;
    hapticos.toque();
    setI(n);
  };
  const gestos = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 40) ir(i + (g.dx < 0 ? 1 : -1));
    },
  });
  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo="Cómo funciona"
      pie={
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          {i > 0 ? (
            <Boton
              etiqueta="Atrás"
              tamano="lg"
              variante="secundario"
              alPresionar={() => ir(i - 1)}
            />
          ) : null}
          <View style={{ flex: 1 }}>
            <Boton
              ancho
              tamano="lg"
              etiqueta={ultima ? (final ?? 'Entendido') : 'Siguiente'}
              llamado={ultima}
              alPresionar={ultima ? alCerrar : () => ir(i + 1)}
            />
          </View>
        </View>
      }
    >
      <View {...gestos.panHandlers} style={{ gap: t.esp.lg }}>
        <View
          accessibilityElementsHidden
          style={{
            height: 208,
            borderRadius: t.radio.xl,
            overflow: 'hidden',
            justifyContent: 'center',
            padding: t.esp.lg,
            backgroundColor: t.c.superficieAlt,
          }}
        >
          <Aparece key={i} sube={14}>
            {lamina.dibujo()}
          </Aparece>
        </View>
        <Aparece key={`t${i}`} sube={6} retraso={80} estilo={{ gap: 6, minHeight: 104 }}>
          <Texto rol="titulo" rolAccesible="header" equilibrado>
            {lamina.titulo}
          </Texto>
          <Texto tono="suave">{lamina.texto}</Texto>
        </Aparece>
        <View
          accessibilityLabel={`Lámina ${i + 1} de ${LAMINAS.length}`}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}
        >
          {LAMINAS.map((_, k) => (
            <View
              key={k}
              style={{
                width: k === i ? 26 : 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: k === i ? t.c.primario : t.c.bordeFuerte,
              }}
            />
          ))}
        </View>
      </View>
    </Hoja>
  );
}

function Ficha({ children }: { children: ReactNode }) {
  const t = useTema();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: t.radio.lg,
        backgroundColor: t.c.superficie,
        boxShadow: t.sombra.tarjeta,
      }}
    >
      {children}
    </View>
  );
}

function FilaDibujo({
  icono,
  titulo,
  valor,
}: {
  icono: NombreIcono;
  titulo: string;
  valor: string;
}) {
  return (
    <Ficha>
      <FichaIcono nombre={icono} tamano={36} />
      <View style={{ flex: 1 }}>
        <Texto rol="etiqueta" lineas={1}>
          {titulo}
        </Texto>
      </View>
      <Texto rol="cifra">{valor}</Texto>
    </Ficha>
  );
}

const FRASE = '500 de comida';
function DibujoAnotar() {
  const t = useTema();
  const { moneda } = useEspacio();
  const [n, setN] = useState(t.movimientoReducido ? FRASE.length : 0);
  const listo = n >= FRASE.length;
  useEffect(() => {
    if (listo) return;
    const x = setTimeout(() => setN(n + 1), n === 0 ? 500 : 75);
    return () => clearTimeout(x);
  }, [n, listo]);
  return (
    <View style={{ gap: 14 }}>
      <Ficha>
        <Icono nombre="note-pencil" tamano={24} color={t.c.primario} />
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Texto rol="cuerpoFuerte">{FRASE.slice(0, n)}</Texto>
          {listo ? null : (
            <View style={{ width: 2, height: 22, marginLeft: 1, backgroundColor: t.c.primario }} />
          )}
        </View>
      </Ficha>
      <View style={{ minHeight: 62 }}>
        {listo ? (
          <Aparece retraso={250}>
            <FilaDibujo
              icono="basket"
              titulo="Colmado y comida"
              valor={`-${simbolo(moneda)} 500`}
            />
          </Aparece>
        ) : null}
      </View>
    </View>
  );
}

function DibujoPuedes() {
  const t = useTema();
  const { moneda } = useEspacio();
  const { valor } = useConteo(12450, 1300);
  return (
    <View
      style={{
        borderRadius: t.radio.xl,
        overflow: 'hidden',
        padding: t.esp.lg,
        gap: 4,
        backgroundColor: t.c.tinta,
      }}
    >
      <FondoPanel tono="inicio" />
      <Texto rol="nota" tono="sobreTintaSuave">
        Puedes gastar
      </Texto>
      <Texto rol="cifraGrande" tono="sobreTinta">
        {`${simbolo(moneda)} ${Math.round(valor).toLocaleString('en-US')}`}
      </Texto>
      <Texto rol="etiqueta" tono="sobreTinta">
        {`${simbolo(moneda)} 830 por día. Cobras en 15 días.`}
      </Texto>
    </View>
  );
}

function DibujoBanco() {
  const t = useTema();
  const { moneda } = useEspacio();
  const s = simbolo(moneda);
  const filas: [NombreIcono, string, string][] = [
    ['shopping-cart', 'Supermercado', `-${s} 2,840`],
    ['lightning', 'Luz', `-${s} 1,890`],
  ];
  return (
    <View style={{ gap: 10 }}>
      <View
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' }}
      >
        <Icono nombre="file-text" tamano={34} color={t.c.primario} />
        <Texto rol="etiqueta" tono="suave">
          Tu estado de cuenta
        </Texto>
      </View>
      {filas.map(([i, n, v], k) => (
        <Aparece key={n} retraso={350 + k * 260} sube={16}>
          <FilaDibujo icono={i} titulo={n} valor={v} />
        </Aparece>
      ))}
    </View>
  );
}

function DibujoMeta() {
  const { moneda } = useEspacio();
  const s = simbolo(moneda);
  const espera = useRef(0);
  const [parte, setParte] = useState(0.2);
  useEffect(() => {
    const x = setInterval(() => {
      espera.current += 1;
      setParte((p) => (p >= 0.8 ? p : p + 0.2));
    }, 700);
    return () => clearInterval(x);
  }, []);
  return (
    <Ficha>
      <View style={{ flex: 1, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <FichaIcono nombre="airplane" />
          <View style={{ flex: 1 }}>
            <Texto rol="cuerpoFuerte">Viaje en familia</Texto>
            <Texto rol="nota" tono="suave">
              {`${s} ${(Math.round(parte * 10) * 4500).toLocaleString('en-US')} de ${s} 45,000`}
            </Texto>
          </View>
        </View>
        <Barra valor={parte} tono="entrada" motiva etiqueta="Progreso" />
      </View>
    </Ficha>
  );
}
