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
  Campo,
  Chips,
  Segmentado,
  Tarjeta,
  Texto,
  CampoFecha,
  Enlace,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla } from '@/ui/estructura';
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

  const formulario = (
    <View style={{ gap: t.esp.xl }}>
      <View style={{ gap: 8 }}>
        <Texto rol="etiqueta" tono="suave">
          ¿Cómo fue tu año en el trabajo?
        </Texto>
        <Segmentado<Modo>
          etiqueta="Tipo de cálculo"
          valor={modo}
          ancho={v.amplia}
          alCambiar={setModo}
          opciones={[
            { valor: 'fijo', etiqueta: 'Todo el año' },
            { valor: 'parcial', etiqueta: 'Una parte' },
            { valor: 'variable', etiqueta: 'Sueldo variable' },
          ]}
        />
      </View>

      {modo === 'variable' ? (
        <Campo
          etiqueta={`Lo que ganaste en ${anio}`}
          moneda={moneda}
          obligatorio
          guia={GUIAS.ganadoAnio}
          value={total}
          onChangeText={setTotal}
          keyboardType="decimal-pad"
          placeholder="0.00"
          ayuda="De enero a diciembre, sin horas extra ni bonos."
          error={total.trim() !== '' && !tot ? 'Ese monto no es válido.' : undefined}
        />
      ) : (
        <Campo
          etiqueta="Tu salario mensual"
          moneda={moneda}
          obligatorio
          guia={GUIAS.sueldo}
          value={salario}
          onChangeText={setSalario}
          keyboardType="decimal-pad"
          placeholder="0.00"
          ayuda="Antes de descuentos."
          error={salario.trim() !== '' && !s ? 'Ese monto no es válido.' : undefined}
        />
      )}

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

  const resultadoTarjeta = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="etiqueta" tono="sobreTintaSuave">
        Tu regalía pascual de {anio}
      </Texto>
      {resultado ? (
        <Monto
          valor={resultado}
          moneda={moneda}
          rol="cifraHeroe"
          ajustar
          estilo={{ color: t.c.sobreTinta }}
        />
      ) : (
        <Texto rol="cifraGrande" tono="sobreTinta">
          {modo === 'variable' ? 'Escribe lo que ganaste' : 'Escribe tu salario'}
        </Texto>
      )}
      {resultado ? (
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {modo === 'variable'
            ? `${textoMonto(tot, moneda)} ÷ 12`
            : meses === 12
              ? 'Un mes de salario.'
              : `${textoMonto(s, moneda)} × ${String(meses).replace('.', ',')} meses ÷ 12`}
        </Texto>
      ) : null}
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {pasada
          ? `Debían pagártela a más tardar el ${fechaLarga(limite)}.`
          : `Te la pagan a más tardar el ${fechaLarga(limite)}, ${fechas.plazo(limite, hoy)}.`}
      </Texto>
    </Tarjeta>
  );

  const ley = (
    <Tarjeta>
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
    </Tarjeta>
  );

  return (
    <Pantalla>
      <Cabecera titulo="Regalía pascual" volver />
      {v.doble ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {formulario}
            {ley}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {resultadoTarjeta}
            <Acciones monto={resultado} />
          </View>
        </View>
      ) : (
        <>
          {resultadoTarjeta}
          {formulario}
          <Acciones monto={resultado} />
          {ley}
        </>
      )}
    </Pantalla>
  );
}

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
          alPresionar={() =>
            router.push({
              pathname: '/registrar',
              params: {
                tipo: 'ingreso',
                descripcion: 'Regalía pascual',
                ...(monto ? { monto } : {}),
              },
            })
          }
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
