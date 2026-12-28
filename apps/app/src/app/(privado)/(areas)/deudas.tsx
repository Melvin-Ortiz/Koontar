// Plan para salir de deudas: las deudas con su tasa y su pago mínimo, la estrategia
// (avalancha o bola de nieve), un extra mensual, la fecha en que quedas libre y lo que
// pagas en intereses con cada estrategia, y lo que cuesta pagar solo el mínimo de la tarjeta.
import {
  comparar,
  costoDelMinimo,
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

import { guardarPlanDeudas, leerPlanDeudas, useTasasCuentas } from '@/features/patrimonio/datos';
import {
  compararEstrategias,
  deudasDelPlan,
  ICONO_TIPO,
  monto,
  NOMBRE_TIPO,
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
  avalancha:
    'Pagas el mínimo de todas y lo que sobra va a la deuda con la tasa más alta. Es la que menos intereses te cobra.',
  bola_de_nieve:
    'Pagas el mínimo de todas y lo que sobra va a la deuda más pequeña. Saldas una antes y eso da ánimo para seguir.',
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

  const cabecera = (
    <Cabecera titulo="Salir de deudas" subtitulo="Un plan con lo que debes hoy" volver />
  );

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
              ? `Tus deudas están en otra moneda y no hay tasa para pasarlas a ${moneda}. Agrégala en Ajustes.`
              : 'Si tienes una tarjeta, un préstamo o le debes a alguien, agrégalo y armamos el plan para salir.'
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
        <Texto rol="etiqueta" tono="sobreTinta" estilo={{ opacity: 0.8 }}>
          {elegido.libreEn ? 'Quedas libre de deudas en' : 'Con estos pagos'}
        </Texto>
        <Texto rol="cifraGrande" tono="sobreTinta">
          {elegido.libreEn
            ? fechas.nombreMes(elegido.libreEn).replace(/^./, (x) => x.toUpperCase())
            : 'No terminas de pagar'}
        </Texto>
        <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
          {elegido.libreEn
            ? `En ${textoMeses(elegido.meses)}, pagando ${textoMonto(sumar([comp.minimoTotal, extra]), moneda, { decimales: false })} al mes. Pagarías ${textoMonto(elegido.intereses, moneda, { decimales: false })} en intereses.`
            : 'Los intereses crecen más rápido que tus pagos. Sube el extra mensual para salir.'}
        </Texto>
        {sinExtra && sinExtra.libreEn && elegido.libreEn ? (
          <Texto rol="nota" tono="sobreTinta" estilo={{ opacity: 0.85 }}>
            {`Sin el extra saldrías en ${fechas.nombreMes(sinExtra.libreEn)}. El extra te ahorra ${textoMeses(Math.max(0, sinExtra.meses - elegido.meses))} y ${textoMonto(maximoCero(restar(sinExtra.intereses, elegido.intereses)), moneda, { decimales: false })} en intereses.`}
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
          etiqueta="Extra que puedes pagar cada mes"
          ayuda="Además de los mínimos. Aunque sea poco, acorta el camino."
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
        {!esCero(comp.ahorroAvalancha) ? (
          <Aviso
            tono="info"
            titulo={`La avalancha te ahorra ${textoMonto(comp.ahorroAvalancha, moneda, { decimales: false })} en intereses`}
          >
            {primeraVictoria(comp.bola) !== null &&
            primeraVictoria(comp.avalancha) !== null &&
            primeraVictoria(comp.bola)! < primeraVictoria(comp.avalancha)!
              ? `Con la bola de nieve saldas tu primera deuda en ${textoMeses(primeraVictoria(comp.bola)!)} en vez de ${textoMeses(primeraVictoria(comp.avalancha)!)}. Elige la que te ayude a no rendirte.`
              : 'Elige la que te ayude a no rendirte: lo importante es pagar cada mes.'}
          </Aviso>
        ) : (
          <Texto rol="nota" tono="tenue">
            {otro.libreEn ? 'Con tus deudas, las dos estrategias cuestan casi lo mismo.' : ''}
          </Texto>
        )}
      </Seccion>
    </View>
  );

  const lista = (
    <View style={{ gap: t.esp.xl }}>
      <Seccion
        titulo={`Orden de pago · ${NOMBRE_ESTRATEGIA[pref.estrategia]}`}
        pie={
          completa
            ? 'El mínimo de las tarjetas es un estimado: el porcentaje de la tarjeta (5 % si no lo pusiste) con un piso de RD$ 500. En préstamos se usa la cuota.'
            : undefined
        }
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
              <Divisor sangria={16} />
              <Fila
                icono={ICONO_TIPO[d.tipo]}
                titulo={`${i + 1}. ${d.nombre}`}
                subtitulo={[
                  d.tieneTasa ? `Tasa ${d.tasaAnual} %` : 'Sin tasa',
                  d.tieneMinimo
                    ? `mínimo ${textoMonto(d.minimo, moneda, { decimales: false })}`
                    : 'sin pago mensual',
                  NOMBRE_TIPO[d.tipo],
                ].join(' · ')}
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
          Sin la tasa se calculan sin intereses y el plan sale más corto de lo real.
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
          Solo recibe lo que sobre del extra. Si acordaste una cuota, agrégala en la cuenta.
        </Aviso>
      ) : null}
      {sinCambio.length > 0 ? (
        <Aviso tono="aviso" titulo="Hay deudas fuera del plan">
          {`${sinCambio.length === 1 ? 'Una deuda está' : `${sinCambio.length} deudas están`} en otra moneda sin tasa de cambio. Agrega la tasa en Ajustes para incluirlas.`}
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
          borderColor: elegida ? t.c.primario : t.c.borde,
          borderWidth: elegida ? 2 : 1,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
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
  const { hoy } = useEspacio();
  const tarjetas = (cuentas.data ?? [])
    .filter((c) => c.tipo === 'tarjeta' && monto(c.saldo).startsWith('-'))
    .map((c) => {
      const tasa = numero(c.tasa_anual);
      const deuda = abs(monto(c.saldo));
      return { c, deuda, r: tasa === null ? null : costoDelMinimo(deuda, tasa) };
    });
  if (tarjetas.length === 0) return null;
  return (
    <Seccion
      titulo="Si pagas solo el mínimo"
      pie="Calculado con un mínimo de intereses más 3 % de la deuda, con un piso de RD$ 500, como suelen calcularlo los bancos en RD."
    >
      {tarjetas.map(({ c, deuda, r }, i) => (
        <View key={c.id}>
          {i > 0 ? <Divisor sangria={16} /> : null}
          <Fila
            icono={r?.nunca ? 'warning' : 'hourglass'}
            titulo={c.nombre}
            subtitulo={
              !r
                ? 'Agrega la tasa de la tarjeta para calcularlo.'
                : r.nunca
                  ? 'Con el mínimo no terminas nunca: los intereses crecen más que el pago.'
                  : `Tardarías ${textoMeses(r.meses)}, hasta ${fechas.nombreMes(fechas.sumarMeses(hoy, r.meses))}, y pagarías ${textoMonto(r.intereses, c.moneda, { decimales: false })} en intereses.`
            }
            valor={<Monto valor={deuda} moneda={c.moneda} decimales={false} />}
            alPresionar={() => router.push(`/cuenta/${c.id}`)}
          />
        </View>
      ))}
    </Seccion>
  );
}
