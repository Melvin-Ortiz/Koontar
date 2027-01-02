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
import { HorasExtra } from '@/features/analisis/HorasExtra';
import { Repartirlo } from '@/features/analisis/Repartirlo';
import { useFiscales } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Barra, Boton, Esqueleto, Kpi, Seccion, Tarjeta, Texto, Reparto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { Apartado, Apartados, DosColumnas, PanelMonto } from '@/ui/formulario';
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

  const guardado = espacio.salario_mensual ? String(espacio.salario_mensual) : null;
  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={4}
      titulo="Tu sueldo al mes"
      valor={entrada}
      alEscribir={setEntrada}
      moneda={moneda}
      error={error}
      efecto={{
        texto: r
          ? `Te descuentan ${formato(r.descuentos, { decimales: true })} al mes.`
          : 'Lo que dice tu contrato, antes de descuentos.',
      }}
    />
  );
  const usarGuardado =
    guardado && bruto !== null && aCentavos(bruto) !== aCentavos(guardado) ? (
      <Boton
        variante="fantasma"
        tamano="sm"
        etiqueta="Usar mi sueldo guardado"
        alPresionar={() => setEntrada(guardado)}
      />
    ) : null;
  const tasas = (
    <Texto rol="apoyo" tono="suave">
      {`Con las tasas de ${anioTasas}: AFP ${parametros.afp} %, SFS ${parametros.sfs} % e ISR de la DGII.`}
    </Texto>
  );

  /** Solo aparece si el sueldo pasa del tope: ahí el descuento deja de subir. */
  const notaTope = (tope: string | null) =>
    bruto && tope && comparar(bruto, tope) > 0
      ? `Se calcula hasta ${formato(tope)}, el tope de la TSS.`
      : undefined;

  const resultado = r ? (
    <View style={{ gap: t.esp.lg }}>
      <Tarjeta estilo={{ gap: 4, padding: t.esp.xl }}>
        <Texto rol="apoyo" tono="suave">
          Te llega al mes
        </Texto>
        <Monto valor={r.neto} moneda={moneda} rol="cifraHeroe" ajustar />
        <Texto tono="suave">{`${formato(r.quincena, { decimales: true })} por quincena`}</Texto>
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
            nota={aCentavos(r.isr) === 0n ? 'Con tu sueldo no te toca pagarlo.' : undefined}
          />
          <View style={{ borderTopWidth: 1, borderTopColor: t.c.divisor, paddingTop: t.esp.lg }}>
            <Reparto>
              <Kpi
                etiqueta="Total de descuentos"
                valor={<Monto valor={r.descuentos} moneda={moneda} />}
                nota={`${Math.round(proporcion(r.descuentos, r.bruto) * 1000) / 10} % de tu sueldo`}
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
      {aRegalia}
    </View>
  ) : null;

  // En escritorio el desglose está desde el principio: se ve qué se descuenta antes de escribir.
  const cero = '0.00';
  const cifras = r ?? {
    bruto: '1',
    afp: cero,
    sfs: cero,
    isr: cero,
    neto: cero,
    quincena: cero,
    descuentos: cero,
  };
  if (v.grande)
    return (
      <Pantalla>
        {cabecera}
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {monto(false)}
              <Apartados>
                <View style={{ gap: t.esp.lg }}>
                  <View style={{ flexDirection: 'row', gap: t.esp.lg }}>
                    <Cifra titulo="Te llega al mes" valor={cifras.neto} grande vacia={!r} />
                    <Cifra titulo="Por quincena" valor={cifras.quincena} grande vacia={!r} />
                  </View>
                  {usarGuardado}
                </View>
                <View style={{ gap: t.esp.md }}>
                  {tasas}
                  {nota}
                </View>
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                <Apartado titulo="Qué te descuentan" guia={GUIAS.descuentosSueldo}>
                  <View style={{ gap: t.esp.lg }}>
                    <Descuento
                      nombre={`AFP, tu pensión: ${parametros.afp} %`}
                      valor={cifras.afp}
                      bruto={cifras.bruto}
                      nota={
                        notaTope(parametros.topes.afp) ??
                        'Se guarda a tu nombre para cuando te retires.'
                      }
                    />
                    <Descuento
                      nombre={`SFS, tu seguro de salud: ${parametros.sfs} %`}
                      valor={cifras.sfs}
                      bruto={cifras.bruto}
                      nota={notaTope(parametros.topes.sfs) ?? 'Paga tu ARS y la de tu familia.'}
                    />
                    <Descuento
                      nombre="ISR, el impuesto sobre la renta"
                      valor={cifras.isr}
                      bruto={cifras.bruto}
                      nota={
                        r && aCentavos(r.isr) === 0n
                          ? 'Con tu sueldo no te toca pagarlo.'
                          : 'Mientras más ganas, mayor es la parte que pagas.'
                      }
                    />
                  </View>
                </Apartado>
                <View style={{ flexDirection: 'row', gap: t.esp.lg }}>
                  <Cifra
                    titulo="En total te descuentan"
                    valor={cifras.descuentos}
                    nota={
                      r
                        ? `${Math.round(proporcion(r.descuentos, r.bruto) * 1000) / 10} % de tu sueldo`
                        : undefined
                    }
                    vacia={!r}
                  />
                  <Cifra
                    titulo="Te llega al año"
                    valor={multiplicarDoce(cifras.neto)}
                    nota="Sin contar la regalía"
                    vacia={!r}
                  />
                </View>
                {aRegalia}
              </Apartados>
            </Tarjeta>
          }
        />
        <Parejas
          partes={[1, 1]}
          izquierda={[<HorasExtra key="horas" bruto={r ? r.bruto : null} />]}
          derecha={[<Repartirlo key="repartir" neto={r ? r.neto : null} />]}
        />
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario">
      {cabecera}
      {monto(true)}
      {usarGuardado}
      {resultado}
      {r ? <HorasExtra bruto={r.bruto} /> : null}
      {r ? <Repartirlo neto={r.neto} /> : null}
      {tasas}
      {nota}
    </Pantalla>
  );
}

function Cifra({
  titulo,
  valor,
  nota,
  grande,
  vacia,
}: {
  titulo: string;
  valor: string;
  nota?: string;
  grande?: boolean;
  vacia: boolean;
}) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Texto rol="apoyo" tono="suave">
        {titulo}
      </Texto>
      <Texto rol={grande ? 'cifraGrande' : 'cifra'} tono={vacia ? 'tenue' : 'normal'}>
        {textoMonto(valor, 'DOP', { decimales: !grande })}
      </Texto>
      {nota ? (
        <Texto rol="nota" tono="tenue">
          {nota}
        </Texto>
      ) : null}
    </View>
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
