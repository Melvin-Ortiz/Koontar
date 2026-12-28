// Calculadora de sueldo neto en República Dominicana: del bruto mensual se descuentan AFP,
// SFS e ISR con las tasas del año (public.parametros_fiscales). Muestra el neto del mes y
// de cada quincena. Las tasas se revisan cada año.
import { aCentavos, deCentavos, fechas, leerEntrada, proporcion } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { calcularSueldo, leerParametros } from '@/features/analisis/logica';
import { useFiscales } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Aviso,
  Barra,
  Boton,
  Campo,
  Esqueleto,
  Kpi,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, simbolo } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

export default function CalculadoraSueldo() {
  const t = useTema();
  const v = useVentana();
  const { espacio, hoy, completa } = useEspacio();
  const anio = fechas.partes(hoy).anio;
  const fiscales = useFiscales('DO', anio);
  const [entrada, setEntrada] = useState(() =>
    espacio.salario_mensual ? String(espacio.salario_mensual) : '',
  );
  const moneda = 'DOP';
  const { formato } = useFormato(moneda);

  const bruto = leerEntrada(entrada);
  const parametros = useMemo(
    () => (fiscales.data ? leerParametros(fiscales.data.filas) : null),
    [fiscales.data],
  );
  const r = bruto && parametros && aCentavos(bruto) > 0n ? calcularSueldo(bruto, parametros) : null;
  const error =
    entrada.trim() !== '' && !bruto ? 'Escribe un monto válido, por ejemplo 35,000.' : undefined;

  const cabecera = (
    <Cabecera
      titulo="Sueldo neto"
      subtitulo="Lo que te llega después de los descuentos de ley"
      volver
    />
  );

  if (fiscales.isPending) {
    return (
      <Pantalla ancho="formulario">
        {cabecera}
        <Esqueleto alto={80} />
        <Esqueleto alto={240} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (fiscales.isError) {
    return (
      <Pantalla ancho="formulario">
        {cabecera}
        <EstadoError error={fiscales.error} alReintentar={() => void fiscales.refetch()} />
      </Pantalla>
    );
  }
  if (!parametros || fiscales.data.anio === null) {
    return (
      <Pantalla ancho="formulario">
        {cabecera}
        <EstadoVacio
          icono="calculator"
          titulo="No tenemos las tasas de este año"
          texto="Todavía no están cargadas las tasas de AFP, SFS e ISR. Vuelve a intentarlo más tarde."
          accion={{
            etiqueta: 'Reintentar',
            icono: 'undo',
            alPresionar: () => void fiscales.refetch(),
          }}
        />
      </Pantalla>
    );
  }
  const anioTasas = fiscales.data.anio;
  const fuente = fiscales.data.filas.find((f) => f.clave === 'isr_escala')?.fuente;

  const formulario = (
    <View style={{ gap: t.esp.lg }}>
      <Campo
        etiqueta="Sueldo bruto mensual"
        ayuda="Lo que dice tu contrato, antes de descuentos."
        value={entrada}
        onChangeText={setEntrada}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="35,000"
        error={error}
        sufijo={<Texto tono="tenue">{simbolo(moneda)}</Texto>}
      />
      {espacio.salario_mensual &&
      bruto !== null &&
      aCentavos(bruto) !== aCentavos(String(espacio.salario_mensual)) ? (
        <Boton
          variante="fantasma"
          tamano="sm"
          etiqueta="Usar mi salario guardado"
          alPresionar={() => setEntrada(String(espacio.salario_mensual))}
        />
      ) : null}
      <Aviso tono="info" titulo={`Tasas de ${anioTasas}`}>
        {`AFP ${parametros.afp} % y SFS ${parametros.sfs} % a cargo del empleado, e ISR con la escala anual de la DGII. Estas tasas se revisan cada año${anioTasas < anio ? `; aún no tenemos las de ${anio}, así que usamos las de ${anioTasas}` : ''}.`}
      </Aviso>
    </View>
  );

  const resultado = r ? (
    <View style={{ gap: t.esp.lg }}>
      <Tarjeta tono="tinta" estilo={{ gap: t.esp.sm, padding: t.esp.xl }}>
        <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
          Te llega al mes
        </Texto>
        <Monto
          valor={r.neto}
          moneda={moneda}
          rol="cifraHeroe"
          ajustar
          estilo={{ color: t.c.sobreTinta }}
        />
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {`Si cobras por quincena, unos ${formato(r.quincena, { decimales: true })} cada una.`}
        </Texto>
      </Tarjeta>
      <Seccion titulo="Descuentos del mes" sinCaja>
        <Tarjeta estilo={{ gap: t.esp.md }}>
          <Descuento nombre={`AFP (pensión), ${parametros.afp} %`} valor={r.afp} bruto={r.bruto} />
          <Descuento
            nombre={`SFS (seguro de salud), ${parametros.sfs} %`}
            valor={r.sfs}
            bruto={r.bruto}
          />
          <Descuento
            nombre="ISR (impuesto sobre la renta)"
            valor={r.isr}
            bruto={r.bruto}
            nota={
              aCentavos(r.isr) === 0n ? 'Tu sueldo está por debajo del monto exento.' : undefined
            }
          />
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: t.esp.xl,
              paddingTop: t.esp.sm,
              borderTopWidth: 1,
              borderTopColor: t.c.divisor,
            }}
          >
            <Kpi
              etiqueta="Total de descuentos"
              valor={<Monto valor={r.descuentos} moneda={moneda} />}
              nota={`${Math.round(proporcion(r.descuentos, r.bruto) * 1000) / 10} % del bruto`}
            />
            <Kpi etiqueta="Neto mensual" valor={<Monto valor={r.neto} moneda={moneda} />} />
            <Kpi
              etiqueta="Neto por quincena"
              valor={<Monto valor={r.quincena} moneda={moneda} />}
            />
            {completa ? (
              <Kpi
                etiqueta="Neto al año"
                valor={<Monto valor={multiplicarDoce(r.neto)} moneda={moneda} decimales={false} />}
                nota="Sin contar la regalía."
              />
            ) : null}
          </View>
        </Tarjeta>
      </Seccion>
      <Boton
        variante="secundario"
        icono="confetti"
        etiqueta="Calcular mi regalía"
        alPresionar={() => router.push('/herramientas/regalia')}
      />
    </View>
  ) : (
    <Tarjeta>
      <EstadoVacio
        compacto
        icono="calculator"
        titulo="Escribe tu sueldo bruto"
        texto="Verás al instante cuánto se descuenta de AFP, SFS e ISR y cuánto te llega."
      />
    </Tarjeta>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 5, minWidth: 0 }}>{formulario}</View>
          <View style={{ flex: 7, minWidth: 0 }}>{resultado}</View>
        </View>
      ) : (
        <>
          {formulario}
          {resultado}
        </>
      )}
      <Texto rol="nota" tono="tenue">
        {`Cálculo orientativo para empleados asalariados. No incluye otros descuentos de tu empresa (préstamos, cooperativa, seguro complementario).${fuente ? ` Fuente: ${fuente}.` : ''} Confírmalo con tu empleador o la DGII.`}
      </Texto>
    </Pantalla>
  );
}

function multiplicarDoce(m: string): string {
  return deCentavos(aCentavos(m) * 12n);
}

function Descuento({
  nombre,
  valor,
  bruto,
  nota,
}: {
  nombre: string;
  valor: string;
  bruto: string;
  nota?: string;
}) {
  const t = useTema();
  const p = proporcion(valor, bruto);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <View style={{ flex: 1 }}>
          <Texto rol="etiqueta">{nombre}</Texto>
        </View>
        <Monto valor={valor} moneda="DOP" tipo="salida" />
      </View>
      <Barra
        valor={p}
        alto={6}
        etiqueta={`${nombre}: ${Math.round(p * 1000) / 10} % del sueldo bruto`}
      />
      {nota ? (
        <Texto rol="nota" tono="tenue">
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}
