// El viaje que se está creando, como un pase de abordar: cada dato que se escribe aparece aquí.
import { aCentavos, deCentavos, fechas, type Fecha, type TextoMonto } from '@koontar/core';
import { View } from 'react-native';

import { FondoPanel } from '@/ui/cinta';
import { Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Icono } from '@/ui/iconos';
import { TemaOscuro, useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Datos = {
  nombre: string;
  desde: Fecha;
  hasta: Fecha;
  hoy: Fecha;
  dias: number | null;
  presupuesto: TextoMonto | null;
  moneda: string;
  /** El presupuesto en la moneda principal, ya escrito. */
  enBase: string | null;
};

export function PaseViaje(p: Datos) {
  const t = useTema();
  const v = useVentana();
  return (
    <View
      style={{
        overflow: 'hidden',
        minHeight: v.grande ? 300 : 200,
        borderTopLeftRadius: v.grande ? t.radio.lg : t.radio.xl,
        borderTopRightRadius: v.grande ? t.radio.lg : t.radio.xl,
        borderBottomLeftRadius: v.grande ? 0 : t.radio.xl,
        borderBottomRightRadius: v.grande ? 0 : t.radio.xl,
      }}
    >
      <FondoPanel tono="viaje" parejo />
      <TemaOscuro>
        <Cuerpo {...p} />
      </TemaOscuro>
    </View>
  );
}

function Cuerpo({ nombre, desde, hasta, hoy, dias, presupuesto, moneda, enBase }: Datos) {
  const t = useTema();
  const v = useVentana();
  const fecha = (f: Fecha) => (fechas.esFecha(f) ? fechas.corta(f, hoy) : '—');
  const porDia =
    presupuesto && dias
      ? textoMonto(deCentavos(aCentavos(presupuesto) / BigInt(dias)), moneda, { decimales: false })
      : null;
  const falta = fechas.esFecha(desde) ? fechas.diasEntre(hoy, desde) : 0;
  return (
    <View
      style={{
        flexGrow: 1,
        justifyContent: 'space-between',
        gap: t.esp.lg,
        padding: v.amplia ? t.esp.xl : t.esp.lg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icono nombre="airplane" tamano={18} color={t.c.textoSuave} />
        <Texto rol="etiqueta" tono="suave">
          {falta > 0 ? `Sales en ${falta} ${falta === 1 ? 'día' : 'días'}` : 'Tu viaje'}
        </Texto>
      </View>
      <Texto rol={v.amplia ? 'display' : 'titulo'} tono={nombre ? 'normal' : 'suave'} lineas={2}>
        {nombre || 'Tu destino'}
      </Texto>
      <View style={{ gap: t.esp.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Dato rotulo="Sales" valor={fecha(desde)} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: t.c.bordeFuerte }} />
            <Texto rol="nota" tono="suave">
              {dias ? `${dias} ${dias === 1 ? 'día' : 'días'}` : 'Revisa las fechas'}
            </Texto>
            <View style={{ flex: 1, height: 1, backgroundColor: t.c.bordeFuerte }} />
          </View>
          <Dato rotulo="Regresas" valor={fecha(hasta)} derecha />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Dato
            rotulo="Presupuesto"
            valor={
              presupuesto ? textoMonto(presupuesto, moneda, { decimales: false }) : 'Sin límite'
            }
            nota={enBase ? `Unos ${enBase}` : undefined}
          />
          <Dato rotulo="Por día" valor={porDia ?? '—'} derecha />
        </View>
      </View>
    </View>
  );
}

function Dato({
  rotulo,
  valor,
  nota,
  derecha,
}: {
  rotulo: string;
  valor: string;
  nota?: string;
  derecha?: boolean;
}) {
  const lado = derecha ? 'right' : 'left';
  return (
    <View style={{ gap: 2, alignItems: derecha ? 'flex-end' : 'flex-start' }}>
      <Texto rol="nota" tono="suave" alinear={lado}>
        {rotulo}
      </Texto>
      <Texto rol="cifra" alinear={lado}>
        {valor}
      </Texto>
      {nota ? (
        <Texto rol="nota" tono="suave" alinear={lado}>
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}
