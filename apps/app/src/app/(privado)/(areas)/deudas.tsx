// Plan para salir de deudas: las deudas con su tasa y su pago mínimo, la estrategia
// (avalancha o bola de nieve), un extra mensual, la fecha en que quedas libre y lo que
// pagas en intereses con cada estrategia, y lo que cuesta pagar solo el mínimo de la tarjeta.
import {
  comparar,
  costoDelMinimo,
  pisoDelMinimo,
  esCero,
  fechas,
  leerEntrada,
  planDeSalida,
  restar,
  sumar,
  type Estrategia,
  type ResultadoPlan,
} from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { guardarPlanDeudas, leerPlanDeudas, useTasasCuentas } from '@/features/patrimonio/datos';
import {
  compararEstrategias,
  deudasDelPlan,
  ICONO_TIPO,
  monto,
  numero,
  textoMeses,
} from '@/features/patrimonio/logica';
import { useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import {
  Aviso,
  Boton,
  Campo,
  Chips,
  Divisor,
  Esqueleto,
  Fila,
  Insignia,
  Kpi,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const EXPLICACION: Record<Estrategia, string> = {
  avalancha: 'Primero la tasa más alta. Pagas menos intereses.',
  bola_de_nieve: 'Primero la más pequeña. Saldas una pronto.',
};

const NOMBRE_ESTRATEGIA: Record<Estrategia, string> = {
  avalancha: 'Avalancha',
  bola_de_nieve: 'Bola de nieve',
};

const RAPIDOS = ['0', '1000', '2500', '5000', '10000'];

const abs = (m: string) => (m.startsWith('-') ? m.slice(1) : m);

export default function Deudas() {
  const t = useTema();
  const v = useVentana();
  const { espacio, hoy, moneda, completa } = useEspacio();
  const cuentas = useCuentas();
  const tasas = useTasasCuentas();
  const [pref, setPref] = useState(() => leerPlanDeudas(espacio.id));

  const cambiarPref = (c: Partial<typeof pref>) =>
    setPref((x) => {
      const nuevo = { ...x, ...c };
      guardarPlanDeudas(espacio.id, nuevo);
      return nuevo;
    });

  const extraLeido = pref.extra.trim() === '' ? '0.00' : leerEntrada(pref.extra);
  const extraValido = extraLeido !== null && !extraLeido.startsWith('-');
  const extra = extraValido ? extraLeido : '0.00';

  const datos = useMemo(() => {
    if (!cuentas.data || !tasas.data) return null;
    const r = deudasDelPlan(cuentas.data, (id) => tasas.data.get(id) ?? null);
    if (r.deudas.length === 0) return { ...r, comp: null, sinExtra: null };
    const comp = compararEstrategias(r.deudas, extra, hoy);
    const sinExtra = esCero(extra) ? null : planDeSalida(r.deudas, pref.estrategia, '0', hoy);
    return { ...r, comp, sinExtra };
  }, [cuentas.data, tasas.data, extra, hoy, pref.estrategia]);

  const cabecera = <Cabecera titulo="Salir de deudas" volver />;

  if (cuentas.isPending || tasas.isPending) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={200} radio={t.radio.lg} />
        <Esqueleto alto={160} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (cuentas.isError || tasas.isError) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoError
          error={cuentas.error ?? tasas.error}
          alReintentar={() => {
            void cuentas.refetch();
            void tasas.refetch();
          }}
        />
      </Pantalla>
    );
  }
  if (!datos || !datos.comp) {
    return (
      <Pantalla>
        {cabecera}
        <EstadoVacio
          ilustracion="vacio-deudas"
          titulo={
            datos && datos.sinCambio.length > 0
              ? 'Falta la tasa de cambio de tus deudas'
              : 'No tienes deudas pendientes'
          }
          texto={
            datos && datos.sinCambio.length > 0
              ? `Agrega en Ajustes la tasa a ${moneda}.`
              : 'Agrega lo que debes y armamos el plan.'
          }
          accion={{
            etiqueta: 'Agregar una deuda',
            icono: 'plus',
            alPresionar: () =>
              router.push({ pathname: '/cuenta/nueva', params: { tipo: 'tarjeta' } }),
          }}
        />
      </Pantalla>
    );
  }

  const { deudas, sinCambio, comp, sinExtra } = datos;
  const elegido = pref.estrategia === 'avalancha' ? comp.avalancha : comp.bola;
  const otro = pref.estrategia === 'avalancha' ? comp.bola : comp.avalancha;
  const ordenadas = elegido.orden.map((id) => deudas.find((d) => d.id === id)!).filter(Boolean);
  const saldadaEn = new Map(elegido.porDeuda.map((x) => [x.id, x.mesSaldada]));
  const total = sumar(deudas.map((d) => d.saldo));
  const sinTasa = deudas.filter((d) => !d.tieneTasa);
  const sinMinimo = deudas.filter((d) => !d.tieneMinimo);
  const primera = ordenadas[0];

  const controles = (
    <View style={{ gap: t.esp.xl }}>
      <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
        <Texto rol="etiqueta" tono="sobreTintaSuave">
          {elegido.libreEn ? 'Quedas libre de deudas en' : 'Con estos pagos'}
        </Texto>
        <Texto rol="cifraGrande" tono="sobreTinta">
          {elegido.libreEn
            ? fechas.nombreMes(elegido.libreEn).replace(/^./, (x) => x.toUpperCase())
            : 'No terminas de pagar'}
        </Texto>
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {elegido.libreEn
            ? `${textoMeses(elegido.meses)} pagando ${textoMonto(sumar([comp.minimoTotal, extra]), moneda, { decimales: false })}. Intereses: ${textoMonto(elegido.intereses, moneda, { decimales: false })}.`
            : 'Sube el extra mensual para salir.'}
        </Texto>
        {sinExtra && sinExtra.libreEn && elegido.libreEn ? (
          <Texto rol="nota" tono="sobreTintaSuave">
            {`El extra te ahorra ${textoMeses(Math.max(0, sinExtra.meses - elegido.meses))} y ${textoMonto(maximoCero(restar(sinExtra.intereses, elegido.intereses)), moneda, { decimales: false })}.`}
          </Texto>
        ) : null}
      </Tarjeta>

      <View style={{ gap: t.esp.sm }}>
        <Texto rol="subtitulo" rolAccesible="header">
          Estrategia
        </Texto>
        <Segmentado
          etiqueta="Estrategia para pagar las deudas"
          valor={pref.estrategia}
          ancho={v.amplia}
          alCambiar={(estrategia) => cambiarPref({ estrategia })}
          opciones={[
            { valor: 'avalancha', etiqueta: 'Avalancha', icono: 'percent' },
            { valor: 'bola_de_nieve', etiqueta: 'Bola de nieve', icono: 'trophy' },
          ]}
        />
        <Texto rol="etiqueta" tono="suave">
          {EXPLICACION[pref.estrategia]}
        </Texto>
      </View>

      <View style={{ gap: t.esp.sm }}>
        <Campo
          etiqueta="Extra que puedes pagar cada mes (opcional)"
          moneda={moneda}
          guia={GUIAS.extraDeuda}

          value={pref.extra}
          onChangeText={(x) => cambiarPref({ extra: x })}
          keyboardType="decimal-pad"
          placeholder="0"
          error={extraValido ? undefined : 'Escribe un monto válido, sin signo.'}
        />
        <Chips
          etiqueta="Montos rápidos de extra"
          opciones={RAPIDOS.map((x) => ({
            valor: x,
            etiqueta: x === '0' ? 'Sin extra' : textoMonto(x, moneda, { decimales: false }),
          }))}
          activos={RAPIDOS.filter((x) => comparar(x, extra) === 0)}
          alCambiar={(x) => cambiarPref({ extra: x === '0' ? '' : x })}
        />
      </View>

      <Seccion titulo="Compara las dos estrategias" sinCaja>
        <View style={{ flexDirection: v.amplia ? 'row' : 'column', gap: t.esp.md }}>
          <ResultadoEstrategia
            nombre="avalancha"
            r={comp.avalancha}
            elegida={pref.estrategia === 'avalancha'}
            moneda={moneda}
            alElegir={() => cambiarPref({ estrategia: 'avalancha' })}
          />
          <ResultadoEstrategia
            nombre="bola_de_nieve"
            r={comp.bola}
            elegida={pref.estrategia === 'bola_de_nieve'}
            moneda={moneda}
            alElegir={() => cambiarPref({ estrategia: 'bola_de_nieve' })}
          />
        </View>
        {/* Unos pesos en años de pagos no deciden nada: se cuentan desde el 1 % de los intereses. */}
        {Number(comp.ahorroAvalancha) >= Number(comp.bola.intereses) * 0.01 &&
        !esCero(comp.ahorroAvalancha) ? (
          <Aviso
            tono="info"
            titulo={`La avalancha te ahorra ${textoMonto(comp.ahorroAvalancha, moneda, { decimales: false })}`}
          >
            {primeraVictoria(comp.bola) !== null &&
            primeraVictoria(comp.avalancha) !== null &&
            primeraVictoria(comp.bola)! < primeraVictoria(comp.avalancha)!
              ? `La bola de nieve salda tu primera deuda en ${textoMeses(primeraVictoria(comp.bola)!)}, no en ${textoMeses(primeraVictoria(comp.avalancha)!)}.`
              : 'Elige la que te anime a seguir.'}
          </Aviso>
        ) : (
          <Texto rol="nota" tono="tenue">
            {otro.libreEn ? 'Las dos te cuestan casi lo mismo.' : ''}
          </Texto>
        )}
      </Seccion>
    </View>
  );

  const lista = (
    <View style={{ gap: t.esp.xl }}>
      <Seccion
        titulo={`Orden de pago · ${NOMBRE_ESTRATEGIA[pref.estrategia]}`}
        pie={completa ? 'El mínimo de las tarjetas es estimado.' : undefined}
      >
        <Fila
          titulo="Debes en total"
          icono="scales"
          valor={<Monto valor={total} moneda={moneda} decimales={false} />}
        />
        {ordenadas.map((d, i) => {
          const mes = saldadaEn.get(d.id);
          return (
            <View key={d.id}>
              <Divisor sangria={70} />
              <Fila
                icono={ICONO_TIPO[d.tipo]}
                titulo={`${i + 1}. ${d.nombre}`}
                subtitulo={[
                  d.tieneTasa ? `Tasa ${d.tasaAnual} %` : 'Falta la tasa',
                  !v.amplia
                    ? null
                    : d.tieneMinimo
                      ? `mínimo ${textoMonto(d.minimo, moneda, { decimales: false })}`
                      : 'sin pago mensual',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                valor={<Monto valor={d.saldo} moneda={moneda} decimales={false} />}
                valorSub={
                  mes
                    ? `Saldada en ${fechas.nombreMesCorto(fechas.sumarMeses(hoy, mes))} ${fechas.partes(fechas.sumarMeses(hoy, mes)).anio}`
                    : undefined
                }
                etiquetaAccesible={`${i + 1}. ${d.nombre}: debes ${textoMonto(d.saldo, moneda)}${mes ? `, saldada en ${fechas.nombreMes(fechas.sumarMeses(hoy, mes))}` : ''}`}
                alPresionar={() => router.push(`/cuenta/${d.id}`)}
              />
            </View>
          );
        })}
      </Seccion>
      {primera ? (
        <Boton
          etiqueta={`Pagar ${primera.nombre}`}
          icono="hand-coins"
          ancho={!v.amplia}
          alPresionar={() =>
            router.push({
              pathname: '/registrar',
              params: { tipo: 'pago_deuda', destino: primera.id },
            })
          }
        />
      ) : null}
      {sinTasa.length > 0 ? (
        <Aviso
          tono="aviso"
          titulo={
            sinTasa.length === 1
              ? `A ${sinTasa[0]!.nombre} le falta la tasa`
              : `A ${sinTasa.length} deudas les falta la tasa`
          }
          accion={{
            etiqueta: 'Completar la tasa',
            alPresionar: () => router.push(`/cuenta/${sinTasa[0]!.id}`),
          }}
        >
          Sin la tasa, el plan sale más corto de lo real.
        </Aviso>
      ) : null}
      {sinMinimo.length > 0 ? (
        <Aviso
          tono="info"
          titulo={
            sinMinimo.length === 1
              ? `${sinMinimo[0]!.nombre} no tiene pago mensual`
              : `${sinMinimo.length} deudas no tienen pago mensual`
          }
          accion={{
            etiqueta: 'Agregar el pago mensual',
            alPresionar: () => router.push(`/cuenta/${sinMinimo[0]!.id}`),
          }}
        >
          Si acordaste una cuota, agrégala.
        </Aviso>
      ) : null}
      {sinCambio.length > 0 ? (
        <Aviso tono="aviso" titulo="Hay deudas fuera del plan">
          {`${sinCambio.length === 1 ? 'Una deuda no suma' : `${sinCambio.length} deudas no suman`}: falta la tasa de cambio.`}
        </Aviso>
      ) : null}
      <CostoMinimo />
    </View>
  );

  return (
    <Pantalla alRefrescar={() => void cuentas.refetch()} refrescando={cuentas.isRefetching}>
      {cabecera}
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 6, minWidth: 0 }}>{controles}</View>
          <View style={{ flex: 5, minWidth: 320 }}>{lista}</View>
        </View>
      ) : (
        <>
          {controles}
          {lista}
        </>
      )}
    </Pantalla>
  );
}

function maximoCero(m: string) {
  return m.startsWith('-') ? '0.00' : m;
}

function primeraVictoria(r: ResultadoPlan): number | null {
  return r.porDeuda.length ? Math.min(...r.porDeuda.map((x) => x.mesSaldada)) : null;
}

function ResultadoEstrategia({
  nombre,
  r,
  elegida,
  moneda,
  alElegir,
}: {
  nombre: Estrategia;
  r: ResultadoPlan;
  elegida: boolean;
  moneda: string;
  alElegir: () => void;
}) {
  const t = useTema();
  return (
    <View style={{ flex: 1 }}>
      <Tarjeta
        alPresionar={elegida ? undefined : alElegir}
        etiqueta={`Elegir ${NOMBRE_ESTRATEGIA[nombre]}`}
        estilo={{
          gap: t.esp.md,
          borderColor: elegida ? t.c.primario : 'transparent',
          borderWidth: 2,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: t.esp.sm,
          }}
        >
          <Texto rol="cuerpoFuerte">{NOMBRE_ESTRATEGIA[nombre]}</Texto>
          {elegida ? <Insignia etiqueta="Tu elección" tono="primario" /> : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.lg }}>
          <Kpi
            etiqueta="Libre en"
            valor={r.libreEn ? fechas.nombreMes(r.libreEn) : 'Nunca'}
            nota={r.libreEn ? textoMeses(r.meses) : 'Sube el extra'}
            tonoNota={r.libreEn ? undefined : 'peligro'}
          />
          <Kpi
            etiqueta="Intereses"
            valor={
              r.libreEn ? (
                <Monto valor={r.intereses} moneda={moneda} decimales={false} />
              ) : (
                'Sin fin'
              )
            }
            nota={r.libreEn ? 'En total' : 'Crecen cada mes'}
          />
        </View>
      </Tarjeta>
    </View>
  );
}

/** Lo que cuesta pagar solo el mínimo de cada tarjeta, en su moneda. */
function CostoMinimo() {
  const cuentas = useCuentas();
  const tarjetas = (cuentas.data ?? [])
    .filter((c) => c.tipo === 'tarjeta' && monto(c.saldo).startsWith('-'))
    .map((c) => {
      const tasa = numero(c.tasa_anual);
      const deuda = abs(monto(c.saldo));
      return {
        c,
        deuda,
        r: tasa === null ? null : costoDelMinimo(deuda, tasa, 3, pisoDelMinimo(c.moneda)),
      };
    });
  if (tarjetas.length === 0) return null;
  return (
    <Seccion
      titulo="Si pagas solo el mínimo"
      pie="Estimado con el mínimo que usan los bancos en RD."
    >
      {tarjetas.map(({ c, deuda, r }, i) => (
        <View key={c.id}>
          {i > 0 ? <Divisor sangria={70} /> : null}
          <Fila
            icono={r?.nunca ? 'warning' : 'hourglass'}
            titulo={c.nombre}
            subtitulo={
              !r
                ? 'Falta su tasa'
                : r.nunca
                  ? 'Con el mínimo no terminas nunca.'
                  : `${textoMeses(r.meses)} y ${textoMonto(r.intereses, c.moneda, { decimales: false })} en intereses.`
            }
            valor={<Monto valor={deuda} moneda={c.moneda} decimales={false} />}
            alPresionar={() => router.push(`/cuenta/${c.id}`)}
          />
        </View>
      ))}
    </Seccion>
  );
}
