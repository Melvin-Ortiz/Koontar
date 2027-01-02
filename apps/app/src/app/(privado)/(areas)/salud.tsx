// Salud financiera en detalle: el puntaje, qué mide cada una de las cinco dimensiones,
// cómo te va en cada una y la acción sugerida para ganar los puntos que faltan.
import { calcularSalud, type Dimension } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { Medidor } from '@/ui/graficos';
import { useFormato } from '@/features/analisis/formato';
import {
  estaBien,
  GUIA_SALUD,
  TEXTO_CONFIANZA,
  TEXTO_FALTA,
  TEXTO_NIVEL,
} from '@/features/analisis/salud';
import { useIndicadores } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Barra,
  Boton,
  Esqueleto,
  Kpi,
  Seccion,
  Tarjeta,
  Texto,
  FichaIcono,
  Divisor,
  Fila,
  Reparto,
  useGuia,
} from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { rejilla, useVentana } from '@/ui/ventana';

export default function SaludFinanciera() {
  const t = useTema();
  const ayuda = useGuia(GUIAS.puntaje, 'tu puntaje', t.c.sobreTintaSuave);
  const v = useVentana();
  const { moneda, completa } = useEspacio();
  const ind = useIndicadores();
  const { formato } = useFormato(moneda);
  const [ancho, setAncho] = useState(0);
  const cabecera = <Cabecera titulo="Salud financiera" volver />;

  if (ind.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={160} radio={t.radio.xl} />
        <Esqueleto alto={140} radio={t.radio.lg} />
        <Esqueleto alto={140} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (ind.isError) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoError error={ind.error} alReintentar={() => void ind.refetch()} />
      </Pantalla>
    );
  }
  const d = ind.data;
  const s = calcularSalud(d);
  const nivel = TEXTO_NIVEL[s.nivel];
  // Primero lo que más puntos tiene por ganar.
  const orden = [...s.dimensiones].sort((a, b) => b.maximo - b.puntos - (a.maximo - a.puntos));
  const { columnas, celda } = rejilla(Math.max(ancho, 280), 340, t.esp.lg, 2);

  return (
    <Pantalla alRefrescar={() => void ind.refetch()} refrescando={ind.isRefetching}>
      {cabecera}
      <Tarjeta
        tono="tinta"
        centrada
        estilo={{ gap: t.esp.md, padding: v.amplia ? t.esp.xxl : t.esp.xl }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Texto rol="apoyo" tono="sobreTintaSuave">
            Tu puntaje
          </Texto>
          {ayuda.boton}
        </View>
        {ayuda.panel}
        {s.confianza === 'baja' ? (
          // Sin un mes con movimientos, un número sería inventado: se dice qué falta.
          <>
            <Texto rol="titulo" tono="sobreTinta">
              Aún sin puntaje
            </Texto>
            <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
              {TEXTO_FALTA[s.falta ?? 'mes']}
            </Texto>
          </>
        ) : (
          <>
            <Medidor
              valor={s.score}
              color={t.c.cinta[2]}
              pista={t.c.tinta}
              etiqueta={`Puntaje ${s.score} de 100, ${nivel.titulo}`}
            >
              <Texto rol="cifraHeroe" tono="sobreTinta">
                {String(s.score)}
              </Texto>
              <Texto rol="etiqueta" tono="sobreTinta">
                {nivel.titulo}
              </Texto>
            </Medidor>
            <Texto tono="sobreTinta" alinear="center" equilibrado>
              {s.siguientePaso
                ? `${s.siguientePaso.nombre}: ${s.siguientePaso.maximo - s.siguientePaso.puntos} puntos por ganar`
                : 'Tienes todos los puntos.'}
            </Texto>
            <Texto rol="nota" tono="sobreTintaSuave" alinear="center">
              {TEXTO_CONFIANZA[s.confianza]}
            </Texto>
          </>
        )}
      </Tarjeta>

      {s.confianza === 'baja' ? (
        // Sin datos, "0 de 30" y "Bien" serían inventados: se dice qué se va a medir.
        <>
          <Boton
            etiqueta={s.falta === 'ingresos' ? 'Anotar un ingreso' : 'Anotar un gasto'}
            icono="plus"
            tamano="lg"
            ancho={!v.amplia}
            llamado
            alPresionar={() =>
              router.push(s.falta === 'ingresos' ? '/registrar?tipo=ingreso' : '/registrar')
            }
          />
          <Seccion titulo="Qué vamos a medir" pie="Suman 100 puntos.">
            {s.dimensiones.map((dim, k) => (
              <View key={dim.clave}>
                {k > 0 ? <Divisor sangria={70} /> : null}
                <Fila
                  icono={GUIA_SALUD[dim.clave].icono}
                  titulo={dim.nombre}
                  subtitulo={GUIA_SALUD[dim.clave].explicacion}
                  valor={String(dim.maximo)}
                />
              </View>
            ))}
          </Seccion>
        </>
      ) : (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.lg }}
          onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        >
          {orden.map((dim) => (
            <View
              key={dim.clave}
              style={{
                width: columnas > 1 && ancho > 0 ? celda : '100%',
              }}
            >
              <TarjetaDimension d={dim} />
            </View>
          ))}
          {columnas > 1 && ancho > 0 && orden.length % columnas !== 0 ? (
            <View style={{ width: celda }}>
              <PorGanar puntaje={s.score} dimensiones={orden} />
            </View>
          ) : null}
        </View>
      )}

      {completa && s.confianza !== 'baja' ? (
        <Seccion titulo="De dónde salen las cifras" sinCaja pie="Promedio de tres meses.">
          <Tarjeta>
            <Reparto>
              <Kpi
                etiqueta="Ingreso promedio"
                valor={<Monto valor={d.ingreso_promedio} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Gasto promedio"
                valor={<Monto valor={d.gasto_promedio} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Dinero disponible"
                valor={<Monto valor={d.liquido} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Fondo de emergencia"
                valor={<Monto valor={d.fondo_emergencia} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Cuotas y pagos mínimos"
                valor={<Monto valor={d.cuotas_mensuales} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Deudas"
                valor={<Monto valor={d.deuda_total} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Crédito usado"
                valor={<Monto valor={d.credito_usado} moneda={moneda} decimales={false} />}
                nota={`De ${formato(d.credito_limite)} de límite`}
              />
              <Kpi etiqueta="Meses con datos" valor={String(d.meses_con_datos)} />
            </Reparto>
          </Tarjeta>
        </Seccion>
      ) : null}

      <Texto rol="nota" tono="tenue">
        Es una guía, no una evaluación de crédito.
      </Texto>
    </Pantalla>
  );
}

/** A cuánto llega el puntaje con cada cosa que falta, de la que más suma a la que menos. */
function PorGanar({ puntaje, dimensiones }: { puntaje: number; dimensiones: Dimension[] }) {
  const t = useTema();
  const faltan = dimensiones.filter((d) => d.maximo > d.puntos).slice(0, 3);
  return (
    <Tarjeta estilo={{ gap: t.esp.md, height: '100%', justifyContent: 'space-between' }}>
      <Texto rol="cuerpoFuerte" rolAccesible="header">
        {faltan.length ? 'Hasta dónde puedes llegar' : 'Tienes todos los puntos'}
      </Texto>
      {faltan.map((d, k) => {
        const llega = puntaje + faltan.slice(0, k + 1).reduce((n, x) => n + x.maximo - x.puntos, 0);
        return (
          <View key={d.clave} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.esp.md }}>
              <Texto rol="apoyo">{k ? `Y con ${d.nombre}` : `Con ${d.nombre}`}</Texto>
              <Texto rol="cifra">{String(llega)}</Texto>
            </View>
            <Barra
              valor={llega / 100}
              tono="exito"
              alto={6}
              etiqueta={`Llegas a ${llega} de 100`}
            />
          </View>
        );
      })}
    </Tarjeta>
  );
}

/** Lo que está bien se resume en una línea; lo que puede subir trae qué hacer y su botón. */
function TarjetaDimension({ d }: { d: Dimension }) {
  const t = useTema();
  const g = GUIA_SALUD[d.clave];
  const bien = estaBien(d);
  const ir = () =>
    router.push(
      (g.accion.params
        ? { pathname: g.accion.ruta, params: g.accion.params }
        : g.accion.ruta) as never,
    );
  return (
    <Tarjeta estilo={{ gap: t.esp.md, height: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FichaIcono nombre={g.icono} tono={bien ? 'exito' : 'aviso'} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="cuerpoFuerte" rolAccesible="header">
            {d.nombre}
          </Texto>
          <Texto rol="nota" tono="suave">
            <Texto rol="nota" tono={bien ? 'exito' : 'aviso'}>
              {bien ? 'Bien. ' : 'Puede subir. '}
            </Texto>
            {d.frase}
          </Texto>
        </View>
        <Texto rol="cifra">{`${d.puntos} de ${d.maximo}`}</Texto>
      </View>
      <Barra
        valor={d.maximo > 0 ? d.puntos / d.maximo : 0}
        tono={bien ? 'exito' : 'aviso'}
        motiva
        etiqueta={`${d.nombre}: ${d.puntos} de ${d.maximo} puntos`}
      />
      {bien ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texto rol="apoyo">{g.mejorar}</Texto>
          </View>
          <Boton tamano="sm" etiqueta={g.accion.etiqueta} llamado alPresionar={ir} />
        </View>
      )}
    </Tarjeta>
  );
}
