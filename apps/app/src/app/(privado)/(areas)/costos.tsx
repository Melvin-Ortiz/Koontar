// Lo que te cobra el banco: comisiones, intereses, mora, seguros e impuestos a las
// transferencias, sacados de los movimientos. Cuánto suman, en qué, en qué cuenta y qué hacer.
import { corto } from '@/lib/nombres';
import type { NombreIcono } from '@/ui/iconos';
import { comparar, esCero, fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { useCostos } from '@/features/costos/datos';
import { consejos, NOMBRE_COSTO, resumir, type TipoCosto } from '@/features/costos/logica';
import { nombreConcepto } from '@/features/historia/nombre';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { useEspacio } from '@/lib/espacio';
import { Divisor, Esqueleto, Fila, Seccion, Segmentado, Tarjeta, Texto } from '@/ui/componentes';
import { Monto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { Puntos, type Punto } from '@/ui/fichas';
import { Apartado, Apartados, DosColumnas } from '@/ui/formulario';
import { BarrasHorizontales, GraficoBarras } from '@/ui/graficos';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const ICONO: Record<TipoCosto, NombreIcono> = {
  interes: 'percent',
  comision: 'bank',
  impuesto: 'receipt',
  mora: 'warning',
  seguro: 'shield-check',
};

const QUE_BUSCAMOS: readonly Punto[] = (
  [
    ['interes', 'Lo que pagas por financiar la tarjeta o un préstamo.'],
    ['comision', 'Manejo de cuenta, renovación, cajeros de otro banco.'],
    ['impuesto', 'El 0.15 % que se cobra al transferir a otros.'],
    ['mora', 'Por pagar tarde o pasarte de lo que había.'],
    ['seguro', 'Los que vienen pegados a tu tarjeta o préstamo.'],
  ] as const
).map(([tipo, texto]) => ({ icono: ICONO[tipo], titulo: NOMBRE_COSTO[tipo], texto }));

type Periodo = 'mes' | 'anio' | 'doce';

export default function Costos() {
  const t = useTema();
  const v = useVentana();
  const { hoy, moneda } = useEspacio();
  const { formato } = useFormato(moneda);
  const cat = useCatalogos();
  const q = useCostos();
  const [periodo, setPeriodo] = useState<Periodo>('anio');

  const cabecera = (
    <Cabecera
      titulo="Lo que te cobra el banco"

      volver={() => (router.canGoBack() ? router.back() : router.replace('/analisis'))}
    />
  );
  if (q.error) {
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        <EstadoError error={q.error} alReintentar={q.reintentar} />
      </Pantalla>
    );
  }
  if (q.cargando) {
    return (
      <Pantalla>
        {cabecera}
        <Esqueleto alto={150} radio={t.radio.xl} />
        <Esqueleto alto={240} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (q.costos.length === 0) {
    const vacio = (
      <EstadoVacio
        icono="bank"
        titulo="No vemos cobros de tu banco"
        texto="Salen solos cuando traes tus estados de cuenta."
        accion={{
          etiqueta: 'Traer del banco',
          icono: 'upload',
          alPresionar: () => router.push('/importar'),
        }}
      />
    );
    if (v.grande)
      return (
        <Pantalla>
          {cabecera}
          <DosColumnas
            izquierda={
              <Tarjeta estilo={{ flexGrow: 1, justifyContent: 'center' }}>{vacio}</Tarjeta>
            }
            derecha={
              <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
                <Apartados>
                  <Apartado titulo="Qué buscamos por ti">
                    <Puntos puntos={QUE_BUSCAMOS} />
                  </Apartado>
                </Apartados>
              </Tarjeta>
            }
          />
        </Pantalla>
      );
    return (
      <Pantalla ancho="lectura">
        {cabecera}
        {vacio}
      </Pantalla>
    );
  }

  const mes = fechas.inicioDeMes(hoy);
  const desde =
    periodo === 'mes'
      ? mes
      : periodo === 'anio'
        ? `${hoy.slice(0, 4)}-01-01`
        : fechas.sumarMeses(mes, -11);
  const meses: string[] = [];
  for (let m = desde; m <= mes; m = fechas.sumarMeses(m, 1)) meses.push(m);
  const lista = q.costos.filter((c) => c.fecha >= desde);
  const r = resumir(lista, meses);
  const mayor = r.porTipo[0];

  const heroe = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="apoyo" tono="sobreTintaSuave">
        {periodo === 'mes'
          ? `En ${fechas.nombreMes(hoy)}`
          : periodo === 'anio'
            ? `En lo que va de ${hoy.slice(0, 4)}`
            : 'En los últimos 12 meses'}
      </Texto>
      <Monto
        valor={r.total}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        estilo={{ color: t.c.sobreTinta }}
      />
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {lista.length === 0
          ? 'Nada en este tiempo.'
          : `${lista.length === 1 ? '1 cargo' : `${lista.length} cargos`}. Lo más alto: ${NOMBRE_COSTO[mayor!.tipo].toLowerCase()}, ${formato(mayor!.total)}.`}
      </Texto>
    </Tarjeta>
  );

  const grafico =
    meses.length > 1 && lista.length > 0 ? (
      <Seccion titulo="Mes por mes" sinCaja>
        <Tarjeta>
          <GraficoBarras
            etiquetas={meses.map((m) => fechas.nombreMesCorto(m))}
            largas={meses.map((m) => fechas.nombreMes(m))}
            formato={(m) => formato(m)}
            series={[{ nombre: 'Te cobró', color: t.c.primario }]}
            valores={[r.porMes.map((x) => (comparar(x.total, '0') > 0 ? x.total : '0'))]}
            resumen={`Lo que cobró el banco cada mes. En total, ${formato(r.total)}.`}
          />
        </Tarjeta>
      </Seccion>
    ) : null;

  const enQue =
    r.porTipo.filter((x) => comparar(x.total, '0') > 0).length > 0 ? (
      <Seccion titulo="En qué" sinCaja>
        <Tarjeta>
          <BarrasHorizontales
            formato={(m) => formato(m)}
            filas={r.porTipo
              .filter((x) => comparar(x.total, '0') > 0)
              .map((x) => ({
                clave: x.tipo,
                nombre: NOMBRE_COSTO[x.tipo],
                valor: x.total,
                nota: x.veces === 1 ? '1 vez' : `${x.veces} veces`,
                categoria: ICONO[x.tipo],
              }))}
          />
        </Tarjeta>
      </Seccion>
    ) : null;

  const porCuenta =
    r.porCuenta.length > 1 ? (
      <Seccion titulo="En qué cuenta">
        {r.porCuenta.map((x) => (
          <Fila
            key={x.cuentaId}
            icono="wallet"
            titulo={cat.cuentas.get(x.cuentaId)?.nombre ?? 'Una cuenta'}
            valor={<Monto valor={x.total} moneda={moneda} />}
          />
        ))}
      </Seccion>
    ) : null;

  const ideas = consejos(lista);
  const pagarMenos =
    ideas.length > 0 ? (
      <Seccion titulo="Para pagar menos" sinCaja>
        <Tarjeta estilo={{ gap: t.esp.lg }}>
          {ideas.map((i) => (
            <View key={i.titulo} style={{ gap: 2 }}>
              <Texto rol="cuerpoFuerte">{i.titulo}</Texto>
              <Texto tono="suave">{i.texto}</Texto>
            </View>
          ))}
        </Tarjeta>
      </Seccion>
    ) : null;

  const cargos =
    lista.length > 0 ? (
      <Seccion titulo="Los cargos">
        <ListaPaginas
          key={periodo}
          que="cargos"
          items={lista}
          porPagina={8}
          pintar={(c, primero) => (
            <View key={c.id}>
              {primero ? null : <Divisor sangria={70} />}
              <Fila
                icono={ICONO[c.tipo]}
                titulo={nombreConcepto(c.nombre)}
                subtitulo={`${fechas.corta(c.fecha, hoy)} · ${corto(cat.cuentas.get(c.cuentaId)?.nombre ?? NOMBRE_COSTO[c.tipo])}`}
                valor={
                  <Monto
                    valor={c.base}
                    moneda={moneda}
                    tipo={comparar(c.base, '0') < 0 ? 'entrada' : 'neutro'}
                  />
                }
                alPresionar={() => router.push(`/movimiento/${c.id}`)}
              />
            </View>
          )}
        />
      </Seccion>
    ) : null;

  return (
    <Pantalla>
      {cabecera}
      <Segmentado
        etiqueta="Periodo"
        valor={periodo}
        ancho={!v.amplia}
        alCambiar={(p) => {
          setPeriodo(p);
        }}
        opciones={[
          { valor: 'mes', etiqueta: 'Este mes' },
          { valor: 'anio', etiqueta: 'Este año' },
          { valor: 'doce', etiqueta: '12 meses' },
        ]}
      />
      {v.grande ? (
        <Parejas
          partes={[7, 5]}
          izquierda={[heroe, grafico, cargos]}
          derecha={[enQue, pagarMenos, porCuenta]}
        />
      ) : (
        <>
          {heroe}
          {esCero(r.total) ? null : enQue}
          {pagarMenos}
          {grafico}
          {porCuenta}
          {cargos}
        </>
      )}
    </Pantalla>
  );
}
