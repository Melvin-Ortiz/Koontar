// Cierre de mes: el resumen del mes, lo que falta revisar y cerrar o reabrir. Un mes cerrado
// no admite cambios en sus movimientos hasta que se reabre.
import { aMensaje, comparar, esCero, fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { Balance } from '@/features/analisis/Balance';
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
  Reparto,
  useGuia,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { BarrasHorizontales } from '@/ui/graficos';
import { Parejas } from '@/ui/Parejas';
import { Icono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { CambiosDelMes } from '@/features/plan/CambiosDelMes';
import { useCierre, useCierres } from '@/features/plan/datos';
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
  const ayuda = useGuia(GUIAS.cierreMes, 'cerrar el mes');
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

  // Quien empezó este mes no tiene nada que cerrar del anterior.
  const sinNada = !c && terminado && r.movimientos === 0 && r.por_confirmar === 0;
  const estado = sinNada ? (
    <Tarjeta>
      <EstadoVacio
        compacto
        icono="calendar"
        titulo={`Nada que cerrar en ${nombre.toLowerCase()}`}
        texto="No anotaste movimientos ese mes. Cuando termine uno con movimientos, aquí lo repasas y lo cierras."
        accion={{
          etiqueta: `Ir a ${nombrePeriodo(actual).toLowerCase()}`,
          alPresionar: () => setPeriodo(actual),
        }}
      />
    </Tarjeta>
  ) : (
    <Tarjeta tono={c ? 'suave' : 'superficie'}>
      <View style={{ gap: t.esp.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
          <Icono
            nombre={c ? 'lock' : terminado ? 'seal-check' : 'hourglass'}
            tamano={24}
            color={c ? t.c.exito : t.c.textoSuave}
          />
          <View style={{ flexShrink: 1 }}>
            <Texto rol="cuerpoFuerte">
              {c ? 'Mes cerrado' : terminado ? 'Listo para cerrar' : 'Todavía no termina'}
            </Texto>
          </View>
          {ayuda.boton}
          <View style={{ flex: 1 }} />
          <Insignia etiqueta={c ? 'Cerrado' : 'Abierto'} tono={c ? 'exito' : 'neutro'} />
        </View>
        {ayuda.panel}
        {c ? (
          <>
            <Texto rol="apoyo" tono="suave">
              Lo cerraste el{' '}
              {fechaLarga(fechas.hoyEn(espacio.zona_horaria, new Date(c.cerrado_en)))}. Sus
              movimientos ya no se pueden registrar, editar ni borrar.
            </Texto>
            {c.reflexion?.nota ? (
              <View style={{ gap: 4 }}>
                <Texto rol="apoyo" tono="suave">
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
            <Texto rol="apoyo" tono="suave">
              Al cerrarlo, sus movimientos quedan fijos.
            </Texto>
            <Campo
              etiqueta="Una nota para ti (opcional)"
              value={nota}
              onChangeText={setNota}
              multiline
              maxLength={500}
              placeholder="Gasté de más en salidas"
            />
            <Boton
              icono="lock"
              etiqueta={`Cerrar ${nombre.toLowerCase()}`}
              alPresionar={() => abrir('cerrar')}
            />
          </>
        ) : (
          <Texto rol="apoyo" tono="suave">
            Se puede cerrar desde el {fechaLarga(fechas.sumarDias(hasta, 1))}.
          </Texto>
        )}
      </View>
    </Tarjeta>
  );

  const numeros = (
    <Seccion titulo={`Resumen de ${nombre.toLowerCase()}`} sinCaja>
      <Tarjeta>
        <View style={{ gap: t.esp.lg }}>
          <Balance entro={r.ingresos} salio={r.gastos} moneda={moneda} />
          {completa ? (
            <Reparto>
              <Kpi
                etiqueta="Gastos fijos"
                valor={<Monto valor={r.fijos} moneda={moneda} decimales={false} />}
              />
              <Kpi
                etiqueta="Gastos del día a día"
                valor={<Monto valor={r.flexibles} moneda={moneda} decimales={false} />}
              />
              <Kpi etiqueta="Movimientos" valor={String(r.movimientos)} />
            </Reparto>
          ) : null}
          {r.movimientos === 0 ? (
            <Texto rol="apoyo" tono="suave">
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
          icono="check-circle"
          titulo={`${r.por_confirmar} por confirmar`}
          subtitulo="No cuentan hasta que los confirmes."
          alPresionar={() =>
            router.push({ pathname: '/movimientos', params: { por_confirmar: '1' } })
          }
        />
      ) : (
        <Fila icono="check-circle" titulo="Nada por confirmar" />
      )}
      <Divisor sangria={70} />
      <Fila
        icono="bank"
        titulo="Compara tus saldos"
        alPresionar={() => router.push('/patrimonio')}
      />
      <Divisor sangria={70} />
      <Fila
        icono="list"
        titulo="Repasa tus movimientos"
        alPresionar={() => router.push({ pathname: '/movimientos', params: { desde, hasta } })}
      />
    </Seccion>
  );

  return (
    <Pantalla
      alRefrescar={() => void Promise.all([resumen.refetch(), cierre.refetch()])}
      refrescando={resumen.isRefetching}
    >
      <Cabecera titulo="Cierre de mes" volver />
      {navegador}
      {v.doble && !sinNada ? (
        <Parejas
          partes={[7, 5]}
          minimoDerecha={300}
          izquierda={[
            estado,
            numeros,
            <EnQueSeFue key="categorias" categoriasResumen={r.categorias} />,
          ]}
          derecha={[
            pendientes,
            <SePasaron key="pasaron" periodo={periodo} />,
            <CambiosDelMes key="cambios" periodo={periodo} />,
            completa ? <MesesCerrados key="cerrados" alElegir={setPeriodo} /> : null,
          ]}
        />
      ) : (
        <>
          {estado}
          {sinNada ? null : numeros}
          {sinNada ? null : pendientes}
          {sinNada ? null : <EnQueSeFue categoriasResumen={r.categorias} />}
          {sinNada ? null : <SePasaron periodo={periodo} />}
          {sinNada ? null : <CambiosDelMes periodo={periodo} />}
          {completa ? <MesesCerrados alElegir={setPeriodo} /> : null}
        </>
      )}

      {confirmar ? (
        <Hoja
          corta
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
              <Texto rol="apoyo" tono="suave">
                Puedes reabrirlo después.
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

/** En qué se fue el dinero y qué categorías se pasaron del presupuesto. */
function EnQueSeFue({
  categoriasResumen,
}: {
  categoriasResumen: { categoria_id: string; tipo: 'gasto' | 'ingreso'; total: string }[];
}) {
  const { moneda } = useEspacio();
  const cats = useCategorias();
  const porId = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c])), [cats.data]);
  const gastos = categoriasResumen
    .filter((c) => c.tipo === 'gasto' && !esCero(c.total))
    .slice(0, 6);
  if (gastos.length === 0) return null;
  return (
    <Seccion titulo="En qué se fue" sinCaja>
      <Tarjeta>
        <BarrasHorizontales
          formato={(m) => textoMonto(m, moneda, { decimales: false })}
          filas={gastos.map((g) => ({
            clave: g.categoria_id,
            nombre: porId.get(g.categoria_id)?.nombre ?? 'Categoría',
            valor: g.total,
            categoria: porId.get(g.categoria_id)?.icono ?? 'tag',
          }))}
        />
      </Tarjeta>
    </Seccion>
  );
}

function SePasaron({ periodo }: { periodo: string }) {
  const { moneda } = useEspacio();
  const cats = useCategorias();
  const presupuesto = usePresupuesto(inicioPeriodo(periodo));
  const porId = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c])), [cats.data]);
  const pasadas = (presupuesto.data?.lineas ?? []).filter(
    (l) => comparar(l.disponible, '0') < 0 && !esCero(l.planificado),
  );
  if (pasadas.length === 0) return null;
  return (
    <Seccion titulo="Se pasaron del presupuesto">
      {pasadas.map((l, i) => (
        <View key={l.categoria_id}>
          {i > 0 ? <Divisor sangria={70} /> : null}
          <Fila
            icono={porId.get(l.categoria_id)?.icono ?? 'tag'}
            titulo={porId.get(l.categoria_id)?.nombre ?? 'Categoría'}
            subtitulo={`Pusiste ${textoMonto(l.planificado, moneda, { decimales: false })} y gastaste ${textoMonto(l.gastado, moneda, { decimales: false })}`}
            valor={<Monto valor={l.disponible} moneda={moneda} decimales={false} tipo="peligro" />}
          />
        </View>
      ))}
    </Seccion>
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
          {i > 0 ? <Divisor sangria={70} /> : null}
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
