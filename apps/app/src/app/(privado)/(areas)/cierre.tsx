// Cierre de mes: el resumen del mes, lo que falta revisar y cerrar o reabrir. Un mes cerrado
// no admite cambios en sus movimientos hasta que se reabre.
import { aMensaje, comparar, esCero, fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useAccion, useCategorias, usePresupuesto, useResumen } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Campo,
  Divisor,
  Esqueleto,
  Fila,
  Insignia,
  Kpi,
  MensajeError,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { BarrasHorizontales } from '@/ui/graficos';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { invalidarCierres, useCierre, useCierres } from '@/features/plan/datos';
import {
  finPeriodo,
  inicioPeriodo,
  moverPeriodo,
  nombrePeriodo,
  periodoDe,
} from '@/features/plan/logica';
import { fechaLarga, NavegadorMes } from '@/features/plan/ui';

export default function Cierre() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, completa, hoy, moneda } = useEspacio();
  const actual = periodoDe(hoy);
  const [periodo, setPeriodo] = useState(moverPeriodo(actual, -1));
  const desde = inicioPeriodo(periodo);
  const hasta = finPeriodo(periodo);
  const terminado = hasta < hoy;
  const nombre = nombrePeriodo(periodo);
  const resumen = useResumen(desde, hasta);
  const cierre = useCierre(periodo);
  const [confirmar, setConfirmar] = useState<null | 'cerrar' | 'reabrir'>(null);
  const [nota, setNota] = useState('');
  const [errorHoja, setErrorHoja] = useState<string | null>(null);
  const abrir = (x: 'cerrar' | 'reabrir') => {
    setErrorHoja(null);
    setConfirmar(x);
  };

  const cerrar = useAccion(() =>
    rpc('cerrar_mes', {
      p_espacio: espacio.id,
      p_periodo: desde,
      p_reflexion: nota.trim() ? { nota: nota.trim() } : {},
    }),
  );
  const reabrir = useAccion(() => rpc('reabrir_mes', { p_espacio: espacio.id, p_periodo: desde }));

  async function ejecutar() {
    const accion = confirmar;
    try {
      if (accion === 'cerrar') await cerrar.mutateAsync(undefined);
      else await reabrir.mutateAsync(undefined);
      invalidarCierres();
      setConfirmar(null);
      setNota('');
      emergente(
        accion === 'cerrar' ? `${nombre} quedó cerrado` : `${nombre} está abierto otra vez`,
      );
    } catch (e) {
      setErrorHoja(aMensaje(e));
    }
  }

  const navegador = (
    <View style={{ alignItems: v.amplia ? 'flex-start' : 'center' }}>
      <NavegadorMes
        periodo={periodo}
        alCambiar={(d) => setPeriodo((p) => moverPeriodo(p, d))}
        maximo={actual}
      />
    </View>
  );

  if (resumen.isPending || cierre.isPending) {
    return (
      <Pantalla>
        <Cabecera titulo="Cierre de mes" volver />
        {navegador}
        <Esqueleto alto={140} radio={t.radio.lg} />
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Pantalla>
    );
  }
  if (resumen.isError || cierre.isError) {
    return (
      <Pantalla>
        <Cabecera titulo="Cierre de mes" volver />
        {navegador}
        <EstadoError
          error={resumen.error ?? cierre.error}
          alReintentar={() => {
            void resumen.refetch();
            void cierre.refetch();
          }}
        />
      </Pantalla>
    );
  }
  const r = resumen.data;
  const c = cierre.data;
  const neto = comparar(r.neto, '0');

  const estado = (
    <Tarjeta tono={c ? 'suave' : 'superficie'}>
      <View style={{ gap: t.esp.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <Icono
            nombre={c ? 'lock' : terminado ? 'seal-check' : 'hourglass'}
            tamano={24}
            color={c ? t.c.exito : t.c.textoSuave}
          />
          <View style={{ flex: 1 }}>
            <Texto rol="cuerpoFuerte">
              {c
                ? `${nombre} está cerrado`
                : terminado
                  ? `${nombre} está listo para cerrar`
                  : `${nombre} todavía no termina`}
            </Texto>
          </View>
          <Insignia etiqueta={c ? 'Cerrado' : 'Abierto'} tono={c ? 'exito' : 'neutro'} />
        </View>
        {c ? (
          <>
            <Texto rol="etiqueta" tono="suave">
              Lo cerraste el{' '}
              {fechaLarga(fechas.hoyEn(espacio.zona_horaria, new Date(c.cerrado_en)))}. Sus
              movimientos ya no se pueden registrar, editar ni borrar.
            </Texto>
            {c.reflexion?.nota ? (
              <View style={{ gap: 4 }}>
                <Texto rol="etiqueta" tono="suave">
                  Lo que anotaste
                </Texto>
                <Texto rol="cuerpo">{c.reflexion.nota}</Texto>
              </View>
            ) : null}
            <Boton
              variante="secundario"
              icono="undo"
              etiqueta="Reabrir el mes"
              alPresionar={() => abrir('reabrir')}
            />
          </>
        ) : terminado ? (
          <>
            <Texto rol="etiqueta" tono="suave">
              Revisa el resumen y lo pendiente. Al cerrarlo, este mes queda fijo y tus reportes no
              cambian por error.
            </Texto>
            <Campo
              etiqueta="¿Qué aprendiste este mes? (opcional)"
              value={nota}
              onChangeText={setNota}
              multiline
              maxLength={500}
              placeholder="Gasté de más en salidas; el próximo mes pongo un límite."
            />
            <Boton
              icono="lock"
              etiqueta={`Cerrar ${nombre.toLowerCase()}`}
              alPresionar={() => abrir('cerrar')}
            />
          </>
        ) : (
          <Texto rol="etiqueta" tono="suave">
            Solo se cierran meses que ya terminaron. Podrás cerrar este a partir del{' '}
            {fechaLarga(fechas.sumarDias(hasta, 1))}.
          </Texto>
        )}
      </View>
    </Tarjeta>
  );

  const numeros = (
    <Seccion titulo={`Resumen de ${nombre.toLowerCase()}`} sinCaja>
      <Tarjeta>
        <View style={{ gap: t.esp.lg }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
            <Kpi
              etiqueta="Entró"
              valor={
                <Monto
                  valor={r.ingresos}
                  moneda={moneda}
                  tipo="entrada"
                  signo={false}
                  rol="cifraGrande"
                  decimales={false}
                />
              }
            />
            <Kpi
              etiqueta="Gastaste"
              valor={<Monto valor={r.gastos} moneda={moneda} rol="cifraGrande" decimales={false} />}
            />
            <Kpi
              etiqueta={neto < 0 ? 'Gastaste de más' : 'Te quedó'}
              valor={
                <Monto
                  valor={r.neto}
                  moneda={moneda}
                  rol="cifraGrande"
                  decimales={false}
                  tipo={neto < 0 ? 'peligro' : 'neutro'}
                />
              }
              nota={
                neto < 0
                  ? 'Saliste más de lo que entró.'
                  : neto > 0
                    ? 'Bien: entró más de lo que saliste.'
                    : undefined
              }
              tonoNota={neto < 0 ? 'peligro' : 'exito'}
            />
          </View>
          {completa ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.xl }}>
              <Kpi
                etiqueta="Gastos fijos"
                valor={<Monto valor={r.fijos} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Gastos variables"
                valor={<Monto valor={r.flexibles} moneda={moneda} decimales={false} />}
              />
              <Kpi etiqueta="Movimientos" valor={String(r.movimientos)} />
            </View>
          ) : null}
          {r.movimientos === 0 ? (
            <Texto rol="etiqueta" tono="suave">
              No registraste movimientos en este mes.
            </Texto>
          ) : null}
        </View>
      </Tarjeta>
    </Seccion>
  );

  const pendientes = (
    <Seccion titulo="Antes de cerrar">
      {r.por_confirmar > 0 ? (
        <Fila
          icono="warning"
          titulo={
            r.por_confirmar === 1
              ? '1 movimiento por confirmar'
              : `${r.por_confirmar} movimientos por confirmar`
          }
          subtitulo="Son pagos fijos que llegaron. Confírmalos para que cuenten en el mes correcto."
          fin={<Insignia etiqueta="Pendiente" tono="aviso" />}
          alPresionar={() =>
            router.push({ pathname: '/movimientos', params: { por_confirmar: '1' } })
          }
        />
      ) : (
        <Fila
          icono="check-circle"
          titulo="Nada por confirmar"
          subtitulo="Todos tus pagos fijos están confirmados."
        />
      )}
      <Divisor sangria={52} />
      <Fila
        icono="bank"
        titulo="Compara tus saldos con el banco"
        subtitulo="Si algo no cuadra, ajústalo antes de cerrar."
        alPresionar={() => router.push('/patrimonio')}
      />
      <Divisor sangria={52} />
      <Fila
        icono="list"
        titulo={`Revisa los movimientos de ${nombre.toLowerCase()}`}
        alPresionar={() => router.push({ pathname: '/movimientos', params: { desde, hasta } })}
      />
    </Seccion>
  );

  return (
    <Pantalla
      alRefrescar={() => void Promise.all([resumen.refetch(), cierre.refetch()])}
      refrescando={resumen.isRefetching}
    >
      <Cabecera titulo="Cierre de mes" subtitulo="Revisa cómo te fue y deja el mes fijo" volver />
      {navegador}
      {v.amplia ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 3, gap: t.esp.xl, minWidth: 0 }}>
            {estado}
            {numeros}
            {completa ? <Categorias periodo={periodo} categoriasResumen={r.categorias} /> : null}
          </View>
          <View style={{ flex: 2, gap: t.esp.xl, minWidth: 300 }}>
            {pendientes}
            {completa ? <MesesCerrados alElegir={setPeriodo} /> : null}
          </View>
        </View>
      ) : (
        <>
          {estado}
          {numeros}
          {pendientes}
          {completa ? <Categorias periodo={periodo} categoriasResumen={r.categorias} /> : null}
          {completa ? <MesesCerrados alElegir={setPeriodo} /> : null}
        </>
      )}

      {confirmar ? (
        <Hoja
          visible
          alCerrar={() => setConfirmar(null)}
          titulo={
            confirmar === 'cerrar'
              ? `¿Cerrar ${nombre.toLowerCase()}?`
              : `¿Reabrir ${nombre.toLowerCase()}?`
          }
          pie={
            <View style={{ gap: t.esp.sm }}>
              <MensajeError>{errorHoja}</MensajeError>
              <Boton
                etiqueta={confirmar === 'cerrar' ? 'Sí, cerrar el mes' : 'Sí, reabrir el mes'}
                icono={confirmar === 'cerrar' ? 'lock' : 'undo'}
                ancho
                tamano="lg"
                cargando={cerrar.isPending || reabrir.isPending}
                alPresionar={() => void ejecutar()}
              />
              <Boton
                etiqueta="Cancelar"
                variante="fantasma"
                ancho
                alPresionar={() => setConfirmar(null)}
              />
            </View>
          }
        >
          {confirmar === 'cerrar' ? (
            <>
              <Texto rol="cuerpo">
                Un mes cerrado no admite cambios: no podrás registrar, editar ni borrar movimientos
                con fecha de {nombre.toLowerCase()}.
              </Texto>
              <Texto rol="etiqueta" tono="suave">
                Así tu resumen y tus reportes de ese mes no cambian por error. Si después necesitas
                corregir algo, puedes reabrirlo.
              </Texto>
              {r.por_confirmar > 0 ? (
                <Aviso tono="aviso" titulo="Tienes movimientos por confirmar">
                  Los que sean de {nombre.toLowerCase()} no podrás confirmarlos con esa fecha
                  después de cerrar.
                </Aviso>
              ) : null}
            </>
          ) : (
            <Texto rol="cuerpo">
              Al reabrir {nombre.toLowerCase()} podrás volver a registrar, editar y borrar sus
              movimientos. Ciérralo de nuevo cuando termines.
            </Texto>
          )}
        </Hoja>
      ) : null}
    </Pantalla>
  );
}

/** Vista completa: en qué se fue el dinero y qué categorías se pasaron del presupuesto. */
function Categorias({
  periodo,
  categoriasResumen,
}: {
  periodo: string;
  categoriasResumen: { categoria_id: string; tipo: 'gasto' | 'ingreso'; total: string }[];
}) {
  const t = useTema();
  const { moneda } = useEspacio();
  const cats = useCategorias();
  const presupuesto = usePresupuesto(inicioPeriodo(periodo));
  const porId = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c])), [cats.data]);
  const gastos = categoriasResumen
    .filter((c) => c.tipo === 'gasto' && !esCero(c.total))
    .slice(0, 6);
  const pasadas = (presupuesto.data?.lineas ?? []).filter(
    (l) => comparar(l.disponible, '0') < 0 && !esCero(l.planificado),
  );
  if (gastos.length === 0) return null;
  return (
    <>
      <Seccion titulo="En qué se fue" sinCaja>
        <Tarjeta>
          <BarrasHorizontales
            moneda={moneda}
            formato={(m) => textoMonto(m, moneda, { decimales: false })}
            filas={gastos.map((g) => ({
              clave: g.categoria_id,
              nombre: porId.get(g.categoria_id)?.nombre ?? 'Categoría',
              valor: g.total,
              icono: (
                <Icono
                  nombre={porId.get(g.categoria_id)?.icono ?? 'tag'}
                  tamano={18}
                  color={t.c.textoSuave}
                />
              ),
            }))}
          />
        </Tarjeta>
      </Seccion>
      {pasadas.length > 0 ? (
        <Seccion titulo="Se pasaron del presupuesto">
          {pasadas.map((l, i) => (
            <View key={l.categoria_id}>
              {i > 0 ? <Divisor sangria={52} /> : null}
              <Fila
                icono={porId.get(l.categoria_id)?.icono ?? 'tag'}
                titulo={porId.get(l.categoria_id)?.nombre ?? 'Categoría'}
                subtitulo={`Asignaste ${textoMonto(l.planificado, moneda, { decimales: false })} y gastaste ${textoMonto(l.gastado, moneda, { decimales: false })}`}
                valor={
                  <Monto valor={l.disponible} moneda={moneda} decimales={false} tipo="peligro" />
                }
              />
            </View>
          ))}
        </Seccion>
      ) : null}
    </>
  );
}

function MesesCerrados({ alElegir }: { alElegir: (periodo: string) => void }) {
  const { espacio } = useEspacio();
  const q = useCierres();
  if (!q.data || q.data.length === 0) return null;
  return (
    <Seccion titulo="Meses cerrados">
      {q.data.slice(0, 12).map((c, i) => (
        <View key={c.periodo}>
          {i > 0 ? <Divisor sangria={52} /> : null}
          <Fila
            icono="lock"
            titulo={nombrePeriodo(periodoDe(c.periodo))}
            subtitulo={`Cerrado el ${fechaLarga(fechas.hoyEn(espacio.zona_horaria, new Date(c.cerrado_en)))}`}
            alPresionar={() => alElegir(periodoDe(c.periodo))}
          />
        </View>
      ))}
    </Seccion>
  );
}
