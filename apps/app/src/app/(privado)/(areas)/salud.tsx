// Salud financiera en detalle: el puntaje, qué mide cada una de las cinco dimensiones,
// cómo te va en cada una y la acción sugerida para ganar los puntos que faltan.
import { calcularSalud, type Dimension } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { estaBien, GUIA_SALUD, TEXTO_CONFIANZA, TEXTO_NIVEL } from '@/features/analisis/salud';
import { useIndicadores } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Aviso,
  Barra,
  Boton,
  Esqueleto,
  Insignia,
  Kpi,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, Pantalla } from '@/ui/estructura';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { rejilla, useVentana } from '@/ui/ventana';

export default function SaludFinanciera() {
  const t = useTema();
  const v = useVentana();
  const { moneda, completa } = useEspacio();
  const ind = useIndicadores();
  const { formato } = useFormato(moneda);
  const [ancho, setAncho] = useState(0);
  const cabecera = (
    <Cabecera titulo="Salud financiera" subtitulo="Qué mide tu puntaje y cómo subirlo" volver />
  );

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
      <Tarjeta tono="tinta" estilo={{ gap: t.esp.md, padding: v.amplia ? t.esp.xxl : t.esp.xl }}>
        <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
          Tu puntaje
        </Texto>
        {s.confianza === 'baja' ? (
          // Sin un mes con movimientos, un número sería inventado: se dice qué falta.
          <>
            <Texto rol="titulo" tono="sobreTinta">
              Aún sin puntaje
            </Texto>
            <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
              Anota tus ingresos y gastos de este mes y te damos tu primer puntaje.
            </Texto>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: t.esp.md }}>
              <Texto rol="cifraHeroe" tono="sobreTinta">
                {String(s.score)}
              </Texto>
              <Texto tono="sobreTinta" estilo={{ paddingBottom: 8, opacity: 0.9 }}>
                {`de 100 · ${nivel.titulo}`}
              </Texto>
            </View>
            <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
              {s.siguientePaso
                ? `Donde más puedes ganar: ${s.siguientePaso.nombre.toLowerCase()}, con ${s.siguientePaso.maximo - s.siguientePaso.puntos} puntos por ganar.`
                : 'Tienes todos los puntos que se pueden ganar.'}
            </Texto>
            <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.75 }}>
              {TEXTO_CONFIANZA[s.confianza]}
            </Texto>
          </>
        )}
      </Tarjeta>

      {s.confianza === 'baja' ? (
        <Aviso
          tono="info"
          titulo="Cómo se calcula"
          accion={{ etiqueta: 'Anotar un gasto', alPresionar: () => router.push('/registrar') }}
        >
          El puntaje se basa en tus últimos tres meses. Mientras más anotes, más preciso será.
        </Aviso>
      ) : null}

      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.lg }}
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      >
        {orden.map((dim) => (
          <View key={dim.clave} style={{ width: columnas > 1 && ancho > 0 ? celda : '100%' }}>
            <TarjetaDimension d={dim} />
          </View>
        ))}
      </View>

      {completa ? (
        <Seccion
          titulo="De dónde salen las cifras"
          sinCaja
          pie="Promedios de los últimos tres meses completos, en tu moneda principal."
        >
          <Tarjeta>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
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
                etiqueta="Cuotas al mes"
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
            </View>
          </Tarjeta>
        </Seccion>
      ) : null}

      <Texto rol="nota" tono="tenue">
        El puntaje es una guía para ordenar tus finanzas, no una evaluación de crédito. Los bancos
        usan otros datos.
      </Texto>
    </Pantalla>
  );
}

function TarjetaDimension({ d }: { d: Dimension }) {
  const t = useTema();
  const g = GUIA_SALUD[d.clave];
  const bien = estaBien(d);
  const proporcion = d.maximo > 0 ? d.puntos / d.maximo : 0;
  return (
    <Tarjeta estilo={{ gap: t.esp.md, height: '100%' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
        <Icono nombre={g.icono} tamano={24} color={t.c.textoSuave} />
        <View style={{ flex: 1 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {d.nombre}
          </Texto>
        </View>
        <Insignia etiqueta={bien ? 'Bien' : 'Por mejorar'} tono={bien ? 'exito' : 'aviso'} />
      </View>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Texto rol="etiqueta" tono="suave">
            Puntos
          </Texto>
          <Texto rol="cifra">{`${d.puntos} de ${d.maximo}`}</Texto>
        </View>
        <Barra
          valor={proporcion}
          tono={bien ? 'exito' : 'aviso'}
          etiqueta={`${d.nombre}: ${d.puntos} de ${d.maximo} puntos`}
        />
      </View>
      <Texto rol="cuerpoFuerte">{d.frase}</Texto>
      <Texto tono="suave">{g.explicacion}</Texto>
      <View style={{ gap: 4 }}>
        <Texto rol="etiqueta">{bien ? 'Para mantenerlo' : 'Qué hacer'}</Texto>
        <Texto tono="suave">{bien ? g.bien : g.mejorar}</Texto>
      </View>
      <Boton
        variante={bien ? 'secundario' : 'primario'}
        tamano="sm"
        etiqueta={g.accion.etiqueta}
        icono="arrow-right"
        alPresionar={() =>
          router.push(
            (g.accion.params
              ? { pathname: g.accion.ruta, params: g.accion.params }
              : g.accion.ruta) as never,
          )
        }
      />
    </Tarjeta>
  );
}
