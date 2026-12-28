// Calculadora de regalía pascual (salario de Navidad) según el Código de Trabajo dominicano:
// la doceava parte del salario ordinario ganado en el año, pagada a más tardar el 20 de diciembre.
import { comparar, fechas, leerEntrada, regalia } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import { Aviso, Boton, Campo, Chips, Segmentado, Tarjeta, Texto } from '@/ui/componentes';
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
  const { espacio, completa, hoy, moneda } = useEspacio();
  const anio = fechas.partes(hoy).anio;
  const [modo, setModo] = useState<Modo>('fijo');
  const [salario, setSalario] = useState(espacio.salario_mensual ?? '');
  const [total, setTotal] = useState('');
  const [ingreso, setIngreso] = useState(fechas.crear(anio, 1, 1));
  const [sigo, setSigo] = useState(true);
  const [salida, setSalida] = useState(hoy);

  const s = leerEntrada(salario);
  const tot = leerEntrada(total);
  const ingresoOk = fechas.esFecha(ingreso.trim());
  const salidaOk = sigo || fechas.esFecha(salida.trim());
  const corte = sigo ? fechas.crear(anio, 12, 31) : salida.trim();
  const errFechas =
    modo !== 'parcial'
      ? undefined
      : !ingresoOk
        ? 'Escribe la fecha de entrada así: AAAA-MM-DD.'
        : !salidaOk
          ? 'Escribe la fecha de salida así: AAAA-MM-DD.'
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
            { valor: 'parcial', etiqueta: 'Entré o salí este año' },
            { valor: 'variable', etiqueta: 'Mi sueldo cambia' },
          ]}
        />
      </View>

      {modo === 'variable' ? (
        <Campo
          etiqueta={`Lo que ganaste en ${anio} (${moneda})`}
          value={total}
          onChangeText={setTotal}
          keyboardType="decimal-pad"
          placeholder="0.00"
          ayuda="Suma tu salario ordinario de enero a diciembre, sin horas extra ni bonificaciones. Si el año no ha terminado, incluye lo que te falta por cobrar."
          error={total.trim() !== '' && !tot ? 'Ese monto no es válido.' : undefined}
        />
      ) : (
        <Campo
          etiqueta={`Tu salario mensual (${moneda})`}
          value={salario}
          onChangeText={setSalario}
          keyboardType="decimal-pad"
          placeholder="0.00"
          ayuda="El salario bruto del contrato, antes de descuentos. Si cobras por quincena, suma las dos."
          error={salario.trim() !== '' && !s ? 'Ese monto no es válido.' : undefined}
        />
      )}

      {modo === 'parcial' ? (
        <View style={{ gap: t.esp.md }}>
          <Campo
            etiqueta="Fecha en que entraste (AAAA-MM-DD)"
            value={ingreso}
            onChangeText={setIngreso}
            maxLength={10}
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
            <Campo
              etiqueta="Fecha en que saliste (AAAA-MM-DD)"
              value={salida}
              onChangeText={setSalida}
              maxLength={10}
              ayuda="Aunque hayas renunciado o te hayan despedido, te toca la parte proporcional."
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
      <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
        Tu regalía pascual de {anio}
      </Texto>
      {resultado ? (
        <Monto
          valor={resultado}
          moneda={moneda}
          rol="cifraHeroe"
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
              ? 'Un mes de salario, porque trabajaste todo el año.'
              : `${textoMonto(s, moneda)} × ${String(meses).replace('.', ',')} meses ÷ 12`}
        </Texto>
      ) : null}
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {pasada
          ? `Debían pagártela a más tardar el ${fechaLarga(limite)}.`
          : `Te la deben pagar a más tardar el ${fechaLarga(limite)} (${fechas.plazo(limite, hoy)}).`}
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
          El Código de Trabajo (artículos 219 al 222) obliga a pagar el salario de Navidad, que
          todos conocemos como regalía pascual: la doceava parte (1/12) del salario ordinario que
          ganaste en el año.
        </Texto>
        <Texto rol="cuerpo">
          Si trabajaste todo el año con el mismo sueldo, equivale a un mes de salario. Si entraste o
          saliste durante el año, te toca la parte proporcional a lo que ganaste, aunque hayas
          renunciado o te hayan despedido.
        </Texto>
        <Texto rol="cuerpo">Se paga a más tardar el 20 de diciembre.</Texto>
        {completa ? (
          <>
            <Texto rol="cuerpo">
              Se calcula sobre el salario ordinario: las horas extra y las bonificaciones no
              cuentan. No paga impuesto sobre la renta.
            </Texto>
            <Texto rol="cuerpo">
              La ley pone un tope de cinco salarios mínimos. Este cálculo no lo aplica porque el
              salario mínimo cambia según el sector y el tamaño de la empresa.
            </Texto>
          </>
        ) : null}
        <Texto rol="nota" tono="tenue">
          Este cálculo es una guía. Si tu empleador te paga menos o no te paga, puedes consultar
          gratis en el Ministerio de Trabajo.
        </Texto>
      </View>
    </Tarjeta>
  );

  return (
    <Pantalla>
      <Cabecera titulo="Regalía pascual" subtitulo="Cuánto te toca de salario de Navidad" volver />
      {v.amplia ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {formulario}
            {ley}
          </View>
          <View style={{ flex: 1, gap: t.esp.xl, minWidth: 0 }}>
            {resultadoTarjeta}
            <Acciones />
          </View>
        </View>
      ) : (
        <>
          {resultadoTarjeta}
          {formulario}
          <Acciones />
          {ley}
        </>
      )}
    </Pantalla>
  );
}

function Acciones() {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.md }}>
      <Aviso titulo="¿Ya la recibiste?">
        Anótala como ingreso para que cuente en tu mes y decide a qué metas va una parte.
      </Aviso>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
        <Boton
          icono="plus-circle"
          etiqueta="Registrar la regalía"
          alPresionar={() => router.push({ pathname: '/registrar', params: { tipo: 'ingreso' } })}
        />
        <Boton
          variante="secundario"
          icono="target"
          etiqueta="Ver mis metas"
          alPresionar={() => router.push('/plan')}
        />
      </View>
    </View>
  );
}
