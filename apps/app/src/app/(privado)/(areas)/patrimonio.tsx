// Patrimonio: lo que tienes menos lo que debes, en moneda base. Su evolución, las cuentas
// agrupadas (disponible, deudas, ahorro e inversión, bienes) y un resumen del plan para
// salir de deudas. En escritorio, dos columnas.
import { esCero, fechas, leerEntrada, negar } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Accesos } from '@/features/patrimonio/Accesos';
import { leerPlanDeudas, useTasasCuentas } from '@/features/patrimonio/datos';
import {
  agrupar,
  compararEstrategias,
  deudasDelPlan,
  ICONO_TIPO,
  juntarTarjetas,
  monto,
  montoONulo,
  NOMBRE_TIPO,
  patrimonioNeto,
  textoMeses,
  variacion,
  type Grupo,
} from '@/features/patrimonio/logica';
import { useCuentas, useIndicadores, useInstituciones, usePatrimonio } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import type { CuentaConSaldo } from '@/lib/tipos';
import {
  Aviso,
  Boton,
  BotonIcono,
  Divisor,
  Enlace,
  Esqueleto,
  Fila,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, simbolo, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { GraficoLinea } from '@/ui/graficos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);

export default function Patrimonio() {
  const t = useTema();
  const v = useVentana();
  const { moneda } = useEspacio();
  const cuentas = useCuentas();
  const ind = useIndicadores();
  const [verArchivadas, setVerArchivadas] = useState(false);

  const nueva = () => router.push('/cuenta/nueva');
  const cabecera = (
    <Cabecera
      titulo="Patrimonio"
      subtitulo="Lo que tienes menos lo que debes"
      acciones={
        v.amplia ? (
          <Boton etiqueta="Nueva cuenta" icono="plus" tamano="sm" alPresionar={nueva} />
        ) : (
          <BotonIcono icono="plus" etiqueta="Nueva cuenta" alPresionar={nueva} />
        )
      }
    />
  );

  const grupos = useMemo(() => agrupar(cuentas.data ?? []), [cuentas.data]);

  if (cuentas.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={170} radio={t.radio.xl} />
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={220} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (cuentas.isError) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoError error={cuentas.error} alReintentar={() => void cuentas.refetch()} />
      </Pantalla>
    );
  }
  if (cuentas.data.length === 0) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoVacio
          ilustracion="vacio-patrimonio"
          titulo="Agrega tus cuentas para ver tu patrimonio"
          texto="Empieza por tu efectivo y tu cuenta de banco. Luego suma tarjetas, préstamos, ahorros y bienes."
          accion={{ etiqueta: 'Agregar una cuenta', icono: 'plus', alPresionar: nueva }}
        />
      </Pantalla>
    );
  }

  const grupo = (clave: Grupo<CuentaConSaldo>['clave']) => grupos.find((g) => g.clave === clave);
  const faltaTasa = grupos.some((g) => g.faltaTasa);
  const refrescar = () => {
    void cuentas.refetch();
    void ind.refetch();
  };

  const izquierda = (
    <View style={{ gap: t.esp.xl, flex: v.grande ? 7 : undefined, minWidth: 0 }}>
      <Heroe ind={ind} />
      <Accesos />
      {faltaTasa ? (
        <Aviso
          tono="aviso"
          titulo="Falta la tasa de una moneda"
          accion={{ etiqueta: 'Ir a Ajustes', alPresionar: () => router.push('/ajustes' as never) }}
        >
          {`Las cuentas en otra moneda sin tasa no se suman al total en ${moneda}.`}
        </Aviso>
      ) : null}
      <Evolucion />
      {grupo('disponible') ? <BloqueGrupo g={grupo('disponible')!} /> : null}
      {grupo('ahorro') ? <BloqueGrupo g={grupo('ahorro')!} /> : null}
      {grupo('te_deben') ? <BloqueGrupo g={grupo('te_deben')!} /> : null}
      {!v.grande && grupo('deudas') ? <BloqueGrupo g={grupo('deudas')!} /> : null}
      {!v.grande && grupo('deudas') ? <ResumenPlan /> : null}
      {!v.grande && grupo('bienes') ? <BloqueGrupo g={grupo('bienes')!} /> : null}
    </View>
  );

  const derecha = (
    <View style={{ gap: t.esp.xl, flex: 5, minWidth: 320 }}>
      {grupo('deudas') ? (
        <>
          <BloqueGrupo g={grupo('deudas')!} />
          <ResumenPlan />
        </>
      ) : (
        <Seccion titulo="Deudas">
          <Fila
            icono="check-circle"
            titulo="No tienes deudas registradas"
            subtitulo="Si tienes una tarjeta o un préstamo, agrégalo para planear cómo salir."
            alPresionar={() =>
              router.push({ pathname: '/cuenta/nueva', params: { tipo: 'tarjeta' } })
            }
          />
        </Seccion>
      )}
      {grupo('bienes') ? <BloqueGrupo g={grupo('bienes')!} /> : null}
    </View>
  );

  return (
    <Pantalla alRefrescar={refrescar} refrescando={cuentas.isRefetching}>
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          {izquierda}
          {derecha}
        </View>
      ) : (
        izquierda
      )}
      <View style={{ alignItems: 'flex-start' }}>
        <Enlace
          etiqueta={verArchivadas ? 'Ocultar cuentas archivadas' : 'Ver cuentas archivadas'}
          icono={verArchivadas ? undefined : 'caret-down'}
          alPresionar={() => setVerArchivadas((x) => !x)}
        />
      </View>
      {verArchivadas ? <Archivadas /> : null}
    </Pantalla>
  );
}

// ------------------------------------------------------------------ patrimonio neto

function Heroe({ ind }: { ind: ReturnType<typeof useIndicadores> }) {
  const t = useTema();
  const v = useVentana();
  const { moneda, completa } = useEspacio();
  const hist = usePatrimonio(completa ? 12 : 6);
  if (ind.isPending) return <Esqueleto alto={170} radio={t.radio.xl} />;
  if (ind.isError)
    return <EstadoError error={ind.error} alReintentar={() => void ind.refetch()} enLinea />;
  const activos = monto(ind.data.activos);
  const pasivos = monto(ind.data.pasivos);
  const neto = patrimonioNeto(activos, pasivos);
  const negativo = neto.startsWith('-');
  const conDatos = hist.data ? conHistoria(hist.data) : [];
  const cambio = conDatos.length >= 2 ? variacion(conDatos) : null;
  return (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
        Tu patrimonio neto
      </Texto>
      <Monto
        valor={neto}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        decimales={false}
        estilo={{ color: negativo ? t.c.peligroSobreTinta : t.c.sobreTinta }}
      />
      {negativo ? (
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          Hoy debes más de lo que tienes. Un plan de deudas te ayuda a darle la vuelta.
        </Texto>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl, marginTop: t.esp.xs }}>
        <Desglose etiqueta="Lo que tienes" valor={activos} moneda={moneda} />
        <Desglose etiqueta="Lo que debes" valor={pasivos} moneda={moneda} menos />
      </View>
      {cambio && !esCero(cambio.cambio) && (completa || v.amplia) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <Icono
            nombre={cambio.cambio.startsWith('-') ? 'trend-down' : 'trend-up'}
            tamano={18}
            color={t.c.sobreTinta}
          />
          <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.9 }}>
            {`${cambio.cambio.startsWith('-') ? 'Bajó' : 'Subió'} ${textoMonto(abs(cambio.cambio), moneda, { decimales: false })} desde el cierre de ${fechas.nombreMes(cambio.desde)}`}
          </Texto>
        </View>
      ) : null}
    </Tarjeta>
  );
}

function Desglose({
  etiqueta,
  valor,
  moneda,
  menos,
}: {
  etiqueta: string;
  valor: string;
  moneda: string;
  menos?: boolean;
}) {
  return (
    <View style={{ gap: 2 }}>
      <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.75 }}>
        {etiqueta}
      </Texto>
      <Texto rol="cifra" tono="sobreTinta">
        {textoMonto(menos && !esCero(valor) ? negar(valor) : valor, moneda, { decimales: false })}
      </Texto>
    </View>
  );
}

/**
 * Quita los meses iniciales en cero: son de antes de que el espacio tuviera cuentas, no un
 * patrimonio de cero. Sin esto, una cuenta abierta hoy salía como "subió todo su saldo".
 */
function conHistoria<T extends { patrimonio: string }>(serie: readonly T[]): T[] {
  const i = serie.findIndex((x) => !esCero(monto(x.patrimonio)));
  return i < 0 ? [] : serie.slice(i);
}

function Evolucion() {
  const t = useTema();
  const { moneda, completa } = useEspacio();
  const meses = completa ? 12 : 6;
  const q = usePatrimonio(meses);
  if (q.isPending) return <Esqueleto alto={220} radio={t.radio.lg} />;
  if (q.isError)
    return <EstadoError error={q.error} alReintentar={() => void q.refetch()} enLinea />;
  const serie = conHistoria(q.data);
  if (serie.length < 2)
    return (
      <Seccion titulo="Evolución" sinCaja>
        <Tarjeta>
          <Texto rol="etiqueta" tono="suave">
            Al cerrar tu primer mes verás aquí cómo cambia tu patrimonio de un mes a otro.
          </Texto>
        </Tarjeta>
      </Seccion>
    );
  const puntos = serie.map((x) => monto(x.patrimonio));
  const primero = puntos[0]!;
  const ultimo = puntos[puntos.length - 1]!;
  const resumen = `Tu patrimonio pasó de ${textoMonto(primero, moneda, { decimales: false })} en ${fechas.nombreMes(serie[0]!.mes)} a ${textoMonto(ultimo, moneda, { decimales: false })} hoy.`;
  return (
    <Seccion titulo={`Evolución · últimos ${meses} meses`} sinCaja>
      <Tarjeta estilo={{ gap: t.esp.md }}>
        <GraficoLinea
          puntos={puntos}
          etiquetas={serie.map((x) => fechas.nombreMesCorto(x.mes))}
          resumen={resumen}
          cero
        />
        <Texto rol="nota" tono="suave">
          {resumen}
        </Texto>
      </Tarjeta>
    </Seccion>
  );
}

// ------------------------------------------------------------------ grupos

const NOTA_GRUPO: Record<Grupo<CuentaConSaldo>['clave'], string> = {
  disponible: 'Efectivo, cuentas corrientes y de ahorro.',
  deudas: 'Tarjetas, préstamos y otras deudas.',
  ahorro: 'Certificados, inversiones y SAN.',
  te_deben: 'Lo que prestaste o pagaste por otros.',
  bienes: 'Lo que tienes y vale dinero.',
};

function BloqueGrupo({ g }: { g: Grupo<CuentaConSaldo> }) {
  const t = useTema();
  const { moneda, completa } = useEspacio();
  const inst = useInstituciones('DO');
  const deudas = g.clave === 'deudas';
  return (
    <View style={{ gap: t.esp.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: t.esp.md,
          minHeight: 32,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {g.titulo}
          </Texto>
          {completa ? (
            <Texto rol="nota" tono="tenue">
              {NOTA_GRUPO[g.clave]}
            </Texto>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Texto rol="nota" tono="tenue">
            {deudas ? 'Debes en total' : 'Total'}
          </Texto>
          <Monto valor={deudas ? abs(g.total) : g.total} moneda={moneda} decimales={false} />
        </View>
      </View>
      <Seccion>
        {juntarTarjetas(g.cuentas).map(({ cuenta: c, lados }, i) => {
          const saldo = monto(c.saldo);
          const valorado = c.tipo === 'bien' || c.tipo === 'inversion';
          const mostrado = deudas ? abs(saldo) : valorado ? monto(c.valor) : saldo;
          const base = montoONulo(c.valor_base);
          const institucion = inst.data?.find((x) => x.id === c.institucion_id)?.nombre;
          const sub = [
            NOMBRE_TIPO[c.tipo],
            institucion,
            deudas && !saldo.startsWith('-') && !esCero(saldo) ? 'saldo a favor' : null,
            c.principal ? 'principal' : null,
            lados.length ? [c, ...lados].map((x) => simbolo(x.moneda)).join(' y ') : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <View key={c.id}>
              {i > 0 ? <Divisor sangria={16} /> : null}
              <Fila
                icono={ICONO_TIPO[c.tipo]}
                titulo={c.nombre}
                subtitulo={sub}
                valor={<Monto valor={mostrado} moneda={c.moneda} />}
                valorSub={
                  lados.length
                    ? lados.map((x) => textoMonto(abs(monto(x.saldo)), x.moneda)).join(' · ')
                    : c.moneda !== moneda
                      ? base
                        ? textoMonto(abs(base), moneda, { decimales: false })
                        : 'sin tasa'
                      : undefined
                }
                etiquetaAccesible={`${c.nombre}, ${sub}, ${deudas ? 'debes ' : ''}${textoMonto(mostrado, c.moneda)}`}
                alPresionar={() => router.push(`/cuenta/${c.id}`)}
              />
            </View>
          );
        })}
      </Seccion>
    </View>
  );
}

// ------------------------------------------------------------------ plan de deudas

function ResumenPlan() {
  const t = useTema();
  const { espacio, hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const tasas = useTasasCuentas();
  const resultado = useMemo(() => {
    if (!cuentas.data || !tasas.data) return null;
    const { deudas } = deudasDelPlan(cuentas.data, (id) => tasas.data.get(id) ?? null);
    if (deudas.length === 0) return null;
    const pref = leerPlanDeudas(espacio.id);
    const extra = leerEntrada(pref.extra) ?? '0.00';
    const comp = compararEstrategias(deudas, extra.startsWith('-') ? '0.00' : extra, hoy);
    return { comp, pref, extra, sinTasa: deudas.filter((d) => !d.tieneTasa).length };
  }, [cuentas.data, tasas.data, espacio.id, hoy]);

  if (tasas.isPending) return <Esqueleto alto={140} radio={t.radio.lg} />;
  if (!resultado) return null;
  const { comp, pref, extra } = resultado;
  const plan = pref.estrategia === 'avalancha' ? comp.avalancha : comp.bola;
  return (
    <Tarjeta
      alPresionar={() => router.push('/deudas')}
      etiqueta="Abrir el plan para salir de deudas"
      estilo={{ gap: t.esp.md }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <Icono nombre="flag" tamano={24} color={t.c.primario} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto rol="cuerpoFuerte">Plan para salir de deudas</Texto>
          <Texto rol="nota" tono="suave">
            {plan.libreEn
              ? `Pagando ${textoMonto(comp.minimoTotal, moneda, { decimales: false })}${esCero(extra) ? '' : ` más ${textoMonto(extra, moneda, { decimales: false })} de extra`} al mes, sales de deudas en ${fechas.nombreMes(plan.libreEn)} (${textoMeses(plan.meses)}).`
              : 'Con los pagos de ahora no terminas de pagar. Mira cómo cambiarlo.'}
          </Texto>
        </View>
        <Icono nombre="caret-right" tamano={18} color={t.c.textoTenue} />
      </View>
      {plan.libreEn ? (
        <Texto rol="nota" tono="tenue">
          {`Pagarías ${textoMonto(plan.intereses, moneda, { decimales: false })} en intereses. Con un extra cada mes, sales antes y pagas menos.`}
        </Texto>
      ) : null}
      {resultado.sinTasa > 0 ? (
        <Texto rol="nota" tono="aviso">
          {resultado.sinTasa === 1
            ? 'A una deuda le falta la tasa de interés; el cálculo la toma sin intereses.'
            : `A ${resultado.sinTasa} deudas les falta la tasa de interés; el cálculo las toma sin intereses.`}
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

// ------------------------------------------------------------------ archivadas

function Archivadas() {
  const t = useTema();
  const q = useCuentas(true);
  if (q.isPending) return <Esqueleto alto={80} radio={t.radio.lg} />;
  if (q.isError)
    return <EstadoError error={q.error} alReintentar={() => void q.refetch()} enLinea />;
  const lista = q.data.filter((c) => c.archivada_en);
  return (
    <Seccion
      titulo="Cuentas archivadas"
      pie="No cuentan en tu patrimonio. Su historial se conserva."
    >
      {lista.length === 0 ? (
        <Fila icono="archive" titulo="No tienes cuentas archivadas" />
      ) : (
        lista.map((c, i) => (
          <View key={c.id}>
            {i > 0 ? <Divisor sangria={16} /> : null}
            <Fila
              icono={ICONO_TIPO[c.tipo]}
              titulo={c.nombre}
              subtitulo={NOMBRE_TIPO[c.tipo]}
              alPresionar={() => router.push(`/cuenta/${c.id}`)}
            />
          </View>
        ))
      )}
    </Seccion>
  );
}
