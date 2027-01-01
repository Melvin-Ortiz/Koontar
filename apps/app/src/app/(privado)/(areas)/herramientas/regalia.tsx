// Calculadora de regalía pascual (salario de Navidad) según el Código de Trabajo dominicano:
// la doceava parte del salario ordinario ganado en el año, pagada a más tardar el 20 de diciembre.
import { comparar, fechas, leerEntrada, regalia, type TextoMonto } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useEspacio } from '@/lib/espacio';
import {
  Aviso,
  Boton,
  Chips,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
  Enlace,
  Etiqueta,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { FichasIr } from '@/ui/fichas';
import { Apartado, Apartados, DosColumnas, PanelMonto } from '@/ui/formulario';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { limiteRegalia, mesesTrabajados } from '@/features/plan/logica';
import { fechaLarga } from '@/features/plan/ui';

type Modo = 'fijo' | 'parcial' | 'variable';

export default function Regalia() {
  const t = useTema();
  const v = useVentana();
  const { espacio, hoy, moneda } = useEspacio();
  const anio = fechas.partes(hoy).anio;
  const [modo, setModo] = useState<Modo>('fijo');
  const [salario, setSalario] = useState(espacio.salario_mensual ?? '');
  const [total, setTotal] = useState('');
  const [ingreso, setIngreso] = useState(fechas.crear(anio, 1, 1));
  const [sigo, setSigo] = useState(true);
  const [salida, setSalida] = useState(hoy);
  const [masLey, setMasLey] = useState(false);

  const s = leerEntrada(salario);
  const tot = leerEntrada(total);
  const ingresoOk = fechas.esFecha(ingreso.trim());
  const salidaOk = sigo || fechas.esFecha(salida.trim());
  const corte = sigo ? fechas.crear(anio, 12, 31) : salida.trim();
  const errFechas =
    modo !== 'parcial'
      ? undefined
      : !ingresoOk
        ? 'Elige la fecha en que entraste.'
        : !salidaOk
          ? 'Elige la fecha en que saliste.'
          : ingreso.trim() > corte
            ? 'La fecha de entrada tiene que ser antes de la de salida.'
            : fechas.partes(corte).anio !== anio
              ? `La fecha de salida tiene que ser de ${anio}.`
              : undefined;
  const meses =
    modo === 'fijo'
      ? 12
      : modo === 'parcial' && !errFechas
        ? mesesTrabajados(ingreso.trim(), corte)
        : null;

  const resultado =
    modo === 'variable'
      ? tot && comparar(tot, '0') > 0
        ? regalia(tot, 1)
        : null
      : s && comparar(s, '0') > 0 && meses !== null
        ? regalia(s, meses)
        : null;
  const limite = limiteRegalia(anio);
  const pasada = hoy > limite;

  const cambiarMonto = modo === 'variable' ? setTotal : setSalario;
  const escrito = modo === 'variable' ? total : salario;
  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={-5}
      titulo={modo === 'variable' ? `Lo que ganaste en ${anio}` : 'Tu salario mensual'}
      valor={escrito}
      alEscribir={cambiarMonto}
      moneda={moneda}
      error={escrito.trim() !== '' && !leerEntrada(escrito) ? 'Ese monto no es válido.' : undefined}
      efecto={{
        texto:
          modo === 'variable'
            ? 'De enero a diciembre, sin horas extra ni bonos.'
            : 'Antes de descuentos, sin horas extra ni bonos.',
      }}
    />
  );

  const formulario = (
    <View style={{ gap: t.esp.xl }}>
      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.anioTrabajo}>¿Cómo fue tu año en el trabajo?</Etiqueta>
        <Segmentado<Modo>
          etiqueta="Tipo de cálculo"
          valor={modo}
          ancho
          alCambiar={setModo}
          opciones={[
            { valor: 'fijo', etiqueta: 'Todo el año' },
            { valor: 'parcial', etiqueta: 'Una parte' },
            { valor: 'variable', etiqueta: 'Sueldo variable' },
          ]}
        />
      </View>

      {modo === 'parcial' ? (
        <View style={{ gap: t.esp.md }}>
          <CampoFecha
            etiqueta="Fecha en que entraste"
            obligatorio
            value={ingreso}
            onChangeText={setIngreso}
            ayuda={`Si entraste antes de ${anio}, deja el 1 de enero.`}
          />
          <View style={{ gap: 8 }}>
            <Texto rol="etiqueta" tono="suave">
              ¿Sigues trabajando ahí?
            </Texto>
            <Chips
              etiqueta="Sigues en ese trabajo"
              opciones={[
                { valor: 'si', etiqueta: 'Sí, sigo' },
                { valor: 'no', etiqueta: 'No, salí' },
              ]}
              activos={[sigo ? 'si' : 'no']}
              alCambiar={(x) => setSigo(x === 'si')}
            />
          </View>
          {!sigo ? (
            <CampoFecha
              etiqueta="Fecha en que saliste"
              obligatorio
              value={salida}
              onChangeText={setSalida}
              ayuda="También te toca si renunciaste o te despidieron."
            />
          ) : null}
          {errFechas ? (
            <Texto rol="nota" tono="peligro">
              {errFechas}
            </Texto>
          ) : meses !== null ? (
            <Texto rol="nota" tono="tenue">
              Trabajaste unos {String(meses).replace('.', ',')} meses en {anio}.
            </Texto>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const cuenta =
    modo === 'variable'
      ? `${textoMonto(tot, moneda)} ÷ 12`
      : meses === 12
        ? 'Un mes de salario.'
        : `${textoMonto(s, moneda)} × ${String(meses).replace('.', ',')} meses ÷ 12`;
  const plazo = pasada
    ? `Debían pagártela a más tardar el ${fechaLarga(limite)}.`
    : `Te la pagan a más tardar el ${fechaLarga(limite)}, ${fechas.plazo(limite, hoy)}.`;

  const resultadoTarjeta = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="apoyo" tono="sobreTintaSuave">
        Tu regalía pascual de {anio}
      </Texto>
      <Monto
        valor={resultado ?? '0'}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: t.c.sobreTinta }}
      />
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {cuenta}
      </Texto>
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {plazo}
      </Texto>
    </Tarjeta>
  );

  const ley = (
    <View style={{ gap: t.esp.md }}>
      <Texto rol="subtitulo" rolAccesible="header">
        Qué dice la ley
      </Texto>
      <Texto rol="cuerpo">
        Te toca la doceava parte de lo que ganaste en el año, a más tardar el 20 de diciembre.
      </Texto>
      {masLey ? (
        <>
          <Texto rol="cuerpo">Si entraste o saliste en el año, te toca lo proporcional.</Texto>
          <Texto rol="cuerpo">No paga impuesto. Horas extra y bonos no cuentan.</Texto>
          <Texto rol="cuerpo">El tope es de cinco salarios mínimos; aquí no se aplica.</Texto>
          <Texto rol="nota" tono="tenue">
            Código de Trabajo, artículos 219 al 222. ¿Te pagan menos? El Ministerio de Trabajo
            orienta gratis.
          </Texto>
        </>
      ) : null}
      <Enlace
        etiqueta={masLey ? 'Ver menos' : 'Leer más'}
        icono={masLey ? 'caret-up' : 'caret-down'}
        alPresionar={() => setMasLey((x) => !x)}
      />
    </View>
  );

  const cabecera = (
    <Cabecera
      titulo="Regalía pascual"
      subtitulo={v.amplia ? 'Lo que te toca por ley cada diciembre' : undefined}
      volver
    />
  );
  if (v.grande)
    return (
      <Pantalla>
        {cabecera}
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {monto(false)}
              <Apartados>
                {formulario}
                {ley}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                <View style={{ gap: t.esp.md }}>
                  <Texto rol="apoyo" tono="suave">{`Tu regalía de ${anio}`}</Texto>
                  <Texto rol="cifraHeroe" tono={resultado ? 'normal' : 'tenue'}>
                    {textoMonto(resultado ?? '0', moneda)}
                  </Texto>
                  <Texto rol="apoyo" tono="suave">
                    {resultado ? cuenta : 'La doceava parte de lo que ganaste en el año.'}
                  </Texto>
                  <Texto rol="apoyo">{plazo}</Texto>
                </View>
                <Apartado titulo="Cuando la recibas">
                  <FichasIr
                    alto={132}
                    fichas={[
                      {
                        icono: 'plus-circle',
                        titulo: 'Registrarla',
                        detalle: 'Entra como ingreso, ya con su monto.',
                        alPresionar: () => registrar(resultado),
                      },
                      {
                        icono: 'target',
                        titulo: 'Apartarla para una meta',
                        detalle: 'Antes de que se vaya en diciembre.',
                        alPresionar: () => router.push('/plan'),
                      },
                      {
                        icono: 'credit-card',
                        titulo: 'Bajar una deuda',
                        detalle: 'Mira cuál te conviene pagar primero.',
                        alPresionar: () => router.push('/deudas'),
                      },
                      {
                        icono: 'calculator',
                        titulo: 'Ver tu sueldo neto',
                        detalle: 'Lo que te llega después de descuentos.',
                        alPresionar: () => router.push('/herramientas/sueldo'),
                      },
                    ]}
                  />
                </Apartado>
              </Apartados>
            </Tarjeta>
          }
        />
      </Pantalla>
    );

  return (
    <Pantalla>
      {cabecera}
      {monto(true)}
      {formulario}
      {resultado ? resultadoTarjeta : null}
      <Acciones monto={resultado} />
      <Tarjeta>{ley}</Tarjeta>
    </Pantalla>
  );
}

const registrar = (monto: TextoMonto | null) =>
  router.push({
    pathname: '/registrar',
    params: {
      tipo: 'ingreso',
      descripcion: 'Regalía pascual',
      ...(monto ? { monto } : {}),
    },
  });

/** Mientras no hay cálculo, lo principal es escribir el salario: nada compite con eso. */
function Acciones({ monto }: { monto: TextoMonto | null }) {
  const t = useTema();
  const v = useVentana();
  return (
    <View style={{ gap: t.esp.md }}>
      <Aviso titulo="¿Ya la recibiste?">Anótala como ingreso.</Aviso>
      <View
        style={{
          flexDirection: v.amplia ? 'row' : 'column',
          flexWrap: v.amplia ? 'wrap' : 'nowrap',
          gap: t.esp.sm,
        }}
      >
        <Boton
          ancho={!v.amplia}
          variante={monto ? 'primario' : 'secundario'}
          icono="plus-circle"
          etiqueta="Registrar la regalía"
          alPresionar={() => registrar(monto)}
        />
        <Boton
          ancho={!v.amplia}
          variante="fantasma"
          icono="target"
          etiqueta="Ver mis metas"
          alPresionar={() => router.push('/plan')}
        />
      </View>
    </View>
  );
}
