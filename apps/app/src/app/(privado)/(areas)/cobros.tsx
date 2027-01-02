// Cobros fijos: lo que se cobra siempre, encontrado solo en los movimientos. Cuánto pesa al
// mes, qué subió, qué viene y qué dejó de llegar. Desde aquí se programa o se quita.
import { aCentavos, aMensaje, comparar, deCentavos, fechas, multiplicar } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useFormato } from '@/features/analisis/formato';
import { useCobros, useQuitarCobro, useRecuperarCobros } from '@/features/cobros/datos';
import { CalendarioPagos } from '@/features/cobros/CalendarioPagos';
import { totalAlMes, type CobroFijo } from '@/features/cobros/logica';
import { SiLosDejas } from '@/features/cobros/SiLosDejas';
import { useCatalogos } from '@/features/movimientos/FilaMovimiento';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { porPaginaDe } from '@/lib/paginas';
import {
  Aviso,
  Boton,
  Enlace,
  Esqueleto,
  Fila,
  Insignia,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Hoja, Pantalla, useEmergente } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const CADA: Record<CobroFijo['frecuencia'], string> = {
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
  anual: 'Cada año',
};
const AL_ANIO: Record<CobroFijo['frecuencia'], string> = {
  semanal: '52',
  quincenal: '24',
  mensual: '12',
  anual: '1',
};

/** Lo que cobra cada vez, en la moneda principal. */
function cadaVez(c: CobroFijo): string {
  return deCentavos((aCentavos(c.alMes) * 12n) / BigInt(AL_ANIO[c.frecuencia]));
}

/** Sin el año: el próximo cobro mensual nunca cae a más de unas semanas. */
const cuando = (f: string, hoy: string) =>
  Math.abs(fechas.diasEntre(hoy, f)) < 180 && fechas.diasEntre(hoy, f) > 1
    ? fechas.corta(f)
    : fechas.relativa(f, hoy);

/** La próxima fecha que todavía no pasó. */
function proximaDe(c: CobroFijo, hoy: string): string {
  let f = c.proxima;
  for (let i = 0; f < hoy && i < 60; i++) {
    f =
      c.frecuencia === 'quincenal' ? fechas.sumarDias(f, 15) : fechas.sumarPeriodo(f, c.frecuencia);
  }
  return f;
}

export default function Cobros() {
  const t = useTema();
  const v = useVentana();
  const { moneda, hoy } = useEspacio();
  const { formato } = useFormato(moneda);
  const q = useCobros();
  const recuperar = useRecuperarCobros();
  const emergente = useEmergente();
  const [abierto, setAbierto] = useState<string | null>(null);

  const cabecera = (
    <Cabecera
      titulo="Lo que se cobra solo"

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
        <Esqueleto alto={260} radio={t.radio.lg} />
      </Pantalla>
    );
  }

  const quitados =
    q.quitados > 0 ? (
      <View style={{ alignItems: 'flex-start' }}>
        <Enlace
          etiqueta={
            q.quitados === 1
              ? 'Volver a mostrar el que quitaste'
              : `Volver a mostrar los ${q.quitados} que quitaste`
          }
          icono="undo"
          alPresionar={() =>
            recuperar.mutate(undefined, {
              onError: (e) => emergente(aMensaje(e), { error: true }),
            })
          }
        />
      </View>
    ) : null;

  if (q.cobros.length === 0) {
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoVacio
          icono="repeat"
          titulo="Nada que se repita todavía"
          texto="Trae tus últimos estados de cuenta y salen de una vez."
          accion={{
            etiqueta: 'Traer del banco',
            icono: 'upload',
            alPresionar: () => router.push('/importar'),
          }}
          secundaria={{
            etiqueta: 'Agregar un pago fijo a mano',
            alPresionar: () => router.push({ pathname: '/recurrentes', params: { nuevo: '1' } }),
          }}
        />
        {quitados}
      </Pantalla>
    );
  }

  const activos = q.cobros.filter((c) => !c.parado);
  const suscripciones = activos.filter((c) => c.esSuscripcion);
  const otros = activos.filter((c) => !c.esSuscripcion);
  const parados = q.cobros.filter((c) => c.parado);
  const subieron = activos.filter((c) => c.cambio && comparar(c.cambio.ahora, c.cambio.antes) > 0);
  const total = totalAlMes(activos);
  const cual = q.cobros.find((c) => c.clave === abierto);
  const proximo = [...activos].sort((a, b) => (proximaDe(a, hoy) < proximaDe(b, hoy) ? -1 : 1))[0];

  const heroe = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.md }}>
      <Texto rol="apoyo" tono="sobreTintaSuave">
        Se te van al mes
      </Texto>
      <Monto
        valor={total}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        decimales={false}
        estilo={{ color: t.c.sobreTinta }}
      />
      <Texto tono="sobreTinta" estilo={{ opacity: 0.9 }}>
        {[
          `Son ${formato(multiplicar(total, '12'))} al año.`,
          proximo
            ? `Sigue ${corto(proximo.nombre)}, ${fechas.plazo(proximaDe(proximo, hoy), hoy)}.`
            : null,
        ]
          .filter(Boolean)
          .join('\n')}
      </Texto>
    </Tarjeta>
  );

  const grupo = (titulo: string, lista: CobroFijo[], pie?: string) =>
    lista.length > 0 ? (
      <Seccion titulo={titulo} pie={pie}>
        <ListaPaginas
          items={lista}
          porPagina={porPaginaDe(lista.length)}
          que="cobros"
          pintar={(c) => <FilaCobro key={c.clave} c={c} alAbrir={() => setAbierto(c.clave)} />}
        />
      </Seccion>
    ) : null;

  const aviso =
    subieron.length > 0 ? (
      <Aviso
        tono="aviso"
        titulo={
          subieron.length === 1
            ? `${corto(subieron[0]!.nombre)} te cobra más que antes`
            : `${subieron.length} te cobran más que antes`
        }
      >
        {subieron.length === 1
          ? `Pasó de ${textoMonto(subieron[0]!.cambio!.antes, moneda)} a ${textoMonto(subieron[0]!.cambio!.ahora, moneda)}.`
          : `${subieron.map((c) => corto(c.nombre)).join(', ')}.`}
      </Aviso>
    ) : null;

  const calendario = (
    <CalendarioPagos
      pagos={activos.map((c) => ({
        id: c.clave,
        nombre: c.nombre,
        // El calendario suma en la moneda principal: de lo que pesa al mes se vuelve a cada vez.
        monto: cadaVez(c),
        entra: false,
        frecuencia: c.frecuencia,
        proxima: proximaDe(c, hoy),
      }))}
      alAbrir={setAbierto}
    />
  );
  const dejar = <SiLosDejas cobros={activos} />;

  return (
    <Pantalla>
      {cabecera}
      {v.grande ? (
        <Parejas
          partes={[1, 1]}
          izquierda={[
            heroe,
            aviso,
            calendario,
            grupo('Ya no llegan', parados, 'Debían llegar y no los vemos.'),
            quitados,
          ]}
          derecha={[
            grupo('Suscripciones', suscripciones),
            grupo('Servicios y otros pagos', otros),
            dejar,
          ]}
        />
      ) : (
        <>
          {heroe}
          {aviso}
          {grupo('Suscripciones', suscripciones)}
          {grupo('Servicios y otros pagos', otros)}
          {calendario}
          {dejar}
          {grupo('Ya no llegan', parados, 'Debían llegar y no los vemos.')}
          {quitados}
        </>
      )}
      {cual ? (
        <DetalleCobro
          key={cual.clave}
          c={cual}
          sePuedeQuitar={q.sePuedeQuitar}
          alCerrar={() => setAbierto(null)}
        />
      ) : null}
    </Pantalla>
  );
}

function FilaCobro({ c, alAbrir }: { c: CobroFijo; alAbrir: () => void }) {
  const { hoy } = useEspacio();
  const cat = useCatalogos();
  const moneda = cat.cuentas.get(c.cuentaId)?.moneda ?? 'DOP';
  const categoria = c.categoriaId ? cat.categorias.get(c.categoriaId) : undefined;
  const subio = c.cambio && comparar(c.cambio.ahora, c.cambio.antes) > 0;
  return (
    <Fila
      unaLinea
      icono={
        categoria && categoria.sistema === null
          ? categoria.icono
          : c.esSuscripcion
            ? 'play-circle'
            : 'repeat'
      }
      titulo={c.nombre}
      subtitulo={
        c.parado
          ? `El último llegó el ${fechas.corta(c.ultima, hoy)}`
          : `${CADA[c.frecuencia]} · ${cuando(proximaDe(c, hoy), hoy)}`
      }
      valor={
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Monto valor={c.monto} moneda={moneda} />
          {c.parado ? null : subio ? (
            <Insignia etiqueta="Subió" tono="aviso" />
          ) : c.variable ? (
            <Texto rol="nota" tono="tenue">
              varía
            </Texto>
          ) : null}
        </View>
      }
      alPresionar={alAbrir}
    />
  );
}

function DetalleCobro({
  c,
  sePuedeQuitar,
  alCerrar,
}: {
  c: CobroFijo;
  sePuedeQuitar: boolean;
  alCerrar: () => void;
}) {
  const t = useTema();
  const { hoy } = useEspacio();
  const cat = useCatalogos();
  const emergente = useEmergente();
  const quitar = useQuitarCobro();
  const cuenta = cat.cuentas.get(c.cuentaId);
  const moneda = cuenta?.moneda ?? 'DOP';
  const { formato } = useFormato(moneda);
  const anual = c.variable ? null : multiplicar(c.monto, AL_ANIO[c.frecuencia]);
  const cambio = c.cambio;
  const diferencia = cambio ? aCentavos(cambio.ahora) - aCentavos(cambio.antes) : 0n;

  const programar = () => {
    alCerrar();
    router.push({
      pathname: '/recurrentes',
      params: {
        nuevo: '1',
        descripcion: c.nombre,
        monto: c.monto,
        cuenta: c.cuentaId,
        ...(c.categoriaId ? { categoria: c.categoriaId } : {}),
        frecuencia: c.frecuencia,
        proxima: proximaDe(c, hoy),
      },
    } as never);
  };
  const sacar = () =>
    quitar.mutate(
      { clave: c.clave, quitar: true },
      {
        onSuccess: () => {
          alCerrar();
          emergente(`${corto(c.nombre)} ya no sale en la lista`, {
            deshacer: () => quitar.mutate({ clave: c.clave, quitar: false }),
          });
        },
        onError: (e) => emergente(aMensaje(e), { error: true }),
      },
    );

  return (
    <Hoja
      corta
      visible
      alCerrar={alCerrar}
      titulo={c.nombre}
      pie={
        c.programado || c.parado ? undefined : (
          <Boton
            etiqueta="Programarlo"
            icono="calendar"
            ancho
            tamano="lg"
            alPresionar={programar}
          />
        )
      }
    >
      <View style={{ gap: t.esp.xs }}>
        <Monto valor={c.monto} moneda={moneda} rol="cifraGrande" />
        <Texto tono="suave">
          {[
            c.variable ? 'El último. Cambia cada vez.' : `${CADA[c.frecuencia]}.`,
            anual && c.frecuencia !== 'anual' ? `Son ${formato(anual)} al año.` : null,
          ]
            .filter(Boolean)
            .join(' ')}
        </Texto>
      </View>
      {cambio && diferencia !== 0n ? (
        <Aviso
          tono={diferencia > 0n ? 'aviso' : 'exito'}
          titulo={`${diferencia > 0n ? 'Subió' : 'Bajó'} ${textoMonto(deCentavos(diferencia < 0n ? -diferencia : diferencia), moneda)}`}
        >
          {`De ${textoMonto(cambio.antes, moneda)} a ${textoMonto(cambio.ahora, moneda)} desde el ${fechas.corta(cambio.fecha, hoy)}.`}
        </Aviso>
      ) : null}
      <Seccion>
        <Fila
          icono="calendar"
          titulo={c.parado ? 'Debió llegar' : 'Próximo cobro'}
          subtitulo={fechas.larga(c.parado ? c.proxima : proximaDe(c, hoy))}
        />
        <Fila
          icono="repeat"
          titulo={c.veces === 1 ? '1 cobro' : `${c.veces} cobros`}
          subtitulo={`Desde el ${fechas.corta(c.primera, hoy)}${cuenta ? `, de ${corto(cuenta.nombre)}` : ''}`}
          alPresionar={() => {
            alCerrar();
            router.push({ pathname: '/movimientos', params: { texto: c.nombre } } as never);
          }}
        />
      </Seccion>
      {c.programado ? (
        <Aviso tono="exito" titulo="Ya está programado">
          Te avisamos antes de que llegue.
        </Aviso>
      ) : c.parado ? null : (
        <Texto rol="nota" tono="suave">
          Te avisamos antes y se aparta de lo que puedes gastar.
        </Texto>
      )}
      {sePuedeQuitar ? (
        <Boton
          variante="fantasma"
          etiqueta="Este no se repite"
          icono="x"
          cargando={quitar.isPending}
          alPresionar={sacar}
        />
      ) : null}
    </Hoja>
  );
}
