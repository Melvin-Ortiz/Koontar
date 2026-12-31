// Calculadora de sueldo neto en República Dominicana: del bruto mensual se descuentan AFP,
// SFS e ISR con las tasas del año (public.parametros_fiscales). Muestra el neto del mes y
// de cada quincena. Las tasas se revisan cada año.
import { aCentavos, comparar, deCentavos, fechas, leerEntrada, proporcion } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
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
  Reparto,
} from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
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
          texto="Vuelve a intentarlo más tarde."
          accion={{
            etiqueta: 'Reintentar',
            icono: 'repeat',
            alPresionar: () => void fiscales.refetch(),
          }}
        />
      </Pantalla>
    );
  }
  const anioTasas = fiscales.data.anio;
  const fuente = fiscales.data.filas
    .find((f) => f.clave === 'isr_escala')
    ?.fuente?.replace(/\s*\([^)]*\)\s*$/, '');

  const aRegalia = (
    <Boton
      variante="secundario"
      icono="confetti"
      etiqueta="Calcular mi regalía"
      alPresionar={() => router.push('/herramientas/regalia')}
    />
  );
  const nota = (
    <Texto rol="nota" tono="tenue">
      {`Cálculo orientativo, sin otros descuentos de tu empresa.${fuente ? ` Fuente: ${fuente}.` : ''}`}
    </Texto>
  );

  const formulario = (
    <View style={{ gap: t.esp.lg }}>
      <Campo
        etiqueta="Sueldo bruto mensual"
        moneda={moneda}
        obligatorio
        guia={GUIAS.sueldo}
        ayuda="Antes de descuentos."
        value={entrada}
        onChangeText={setEntrada}
        placeholder="0.00"
        error={error}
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
        {`AFP ${parametros.afp} %, SFS ${parametros.sfs} % e ISR de la DGII${anioTasas < anio ? `, con las tasas de ${anioTasas}` : ''}.`}
      </Aviso>
      {v.grande ? (
        <>
          {r ? aRegalia : null}
          {nota}
        </>
      ) : null}
    </View>
  );

  /** Solo aparece si el sueldo pasa del tope: ahí el descuento deja de subir. */
  const notaTope = (tope: string | null) =>
    bruto && tope && comparar(bruto, tope) > 0
      ? `Se calcula hasta ${formato(tope)}, el tope de la TSS.`
      : undefined;

  const resultado = r ? (
    <View style={{ gap: t.esp.lg }}>
      <Tarjeta tono="tinta" estilo={{ gap: t.esp.sm, padding: t.esp.xl }}>
        <Texto rol="apoyo" tono="sobreTintaSuave">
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
          {`${formato(r.quincena, { decimales: true })} por quincena`}
        </Texto>
      </Tarjeta>
      <Seccion titulo="Descuentos del mes" guia={GUIAS.descuentosSueldo} sinCaja>
        <Tarjeta estilo={{ gap: t.esp.md }}>
          <Descuento
            nombre={`AFP (pensión), ${parametros.afp} %`}
            valor={r.afp}
            bruto={r.bruto}
            nota={notaTope(parametros.topes.afp)}
          />
          <Descuento
            nombre={`SFS (seguro de salud), ${parametros.sfs} %`}
            valor={r.sfs}
            bruto={r.bruto}
            nota={notaTope(parametros.topes.sfs)}
          />
          <Descuento
            nombre="ISR (impuesto sobre la renta)"
            valor={r.isr}
            bruto={r.bruto}
            nota={aCentavos(r.isr) === 0n ? 'Tu sueldo está exento.' : undefined}
          />
          <View style={{ borderTopWidth: 1, borderTopColor: t.c.divisor, paddingTop: t.esp.lg }}>
            <Reparto>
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
                  valor={
                    <Monto valor={multiplicarDoce(r.neto)} moneda={moneda} decimales={false} />
                  }
                  nota="Sin contar la regalía."
                />
              ) : null}
            </Reparto>
          </View>
        </Tarjeta>
      </Seccion>
      {v.grande ? null : aRegalia}
    </View>
  ) : (
    <Tarjeta>
      <EstadoVacio
        compacto
        icono="calculator"
        titulo="Escribe tu sueldo bruto"
        texto="Verás cuánto te llega."
      />
    </Tarjeta>
  );

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      {cabecera}
      {v.grande ? (
        <Parejas partes={[1, 1]} izquierda={[formulario]} derecha={[resultado]} />
      ) : (
        <>
          {formulario}
          {resultado}
        </>
      )}
      {v.grande ? null : nota}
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
          <Texto rol="apoyo">{nombre}</Texto>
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
