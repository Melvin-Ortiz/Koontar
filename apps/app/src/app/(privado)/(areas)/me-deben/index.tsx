// Me deben: quién, cuánto y para cuándo. Cobrar pasa el dinero de vuelta a una cuenta.
import { comparar, esCero, fechas, sumar } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { usePersonas } from '@/features/me-deben/datos';
import { Recordar } from '@/features/me-deben/Recordar';
import { UltimosConGente } from '@/features/me-deben/Ultimos';
import { HojaCobrar } from '@/features/me-deben/HojaCobrar';
import { useEspacio } from '@/lib/espacio';
import { porPaginaDe } from '@/lib/paginas';
import type { CuentaConSaldo } from '@/lib/tipos';
import { Avatar, Boton, Divisor, Esqueleto, Fila, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, EstadoError, EstadoVacio, Pantalla } from '@/ui/estructura';
import { FichasIr } from '@/ui/fichas';
import { Parejas } from '@/ui/Parejas';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const nuevo = () => router.push('/me-deben/nuevo' as never);

export default function MeDeben() {
  const t = useTema();
  const v = useVentana();
  const { moneda, hoy } = useEspacio();
  const q = usePersonas();
  const [cobrando, setCobrando] = useState<CuentaConSaldo | null>(null);

  const cabecera = (
    <Cabecera
      titulo="Me deben"
      volver
      acciones={
        // Sin nadie, el botón ya está en el centro.
        v.amplia && q.personas.length > 0 ? (
          <Boton etiqueta="Anotar" icono="plus" tamano="sm" alPresionar={nuevo} />
        ) : undefined
      }
    />
  );
  if (q.isPending)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <Esqueleto alto={130} radio={t.radio.xl} />
        <Esqueleto alto={200} radio={t.radio.lg} />
      </Pantalla>
    );
  if (q.isError)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoError error={q.error} alReintentar={() => void q.refetch()} />
      </Pantalla>
    );

  const deben = q.personas
    .filter((c) => comparar(c.saldo, '0') > 0)
    // Primero quien quedó en pagar antes; sin fecha, al final.
    .sort((a, b) => (a.fecha_vencimiento ?? '9999').localeCompare(b.fecha_vencimiento ?? '9999'));
  const alDia = q.personas.filter((c) => comparar(c.saldo, '0') <= 0);
  const total = sumar(deben.filter((c) => c.valor_base !== null).map((c) => String(c.valor_base)));

  if (deben.length === 0 && alDia.length === 0)
    return (
      <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
        {cabecera}
        <EstadoVacio
          icono="hand-coins"
          titulo="Nadie te debe"
          texto="Anota lo que prestas o pagas por otros."
          accion={{ etiqueta: 'Anotar', icono: 'plus', alPresionar: nuevo }}
        />
      </Pantalla>
    );

  const cuando = (c: CuentaConSaldo) => {
    if (!c.fecha_vencimiento) return undefined;
    return c.fecha_vencimiento < hoy
      ? `Quedó en pagarte el ${fechas.corta(c.fecha_vencimiento, hoy)}`
      : `Te paga ${fechas.plazo(c.fecha_vencimiento, hoy)}`;
  };

  const resumen = (
    <Tarjeta tono="tinta" estilo={{ padding: v.amplia ? t.esp.xxl : t.esp.xl, gap: t.esp.sm }}>
      <Texto rol="apoyo" tono="sobreTintaSuave">
        {deben.length === 0
          ? 'Nadie te debe ahora'
          : deben.length === 1
            ? 'Te debe 1 persona'
            : `Te deben ${deben.length} personas`}
      </Texto>
      <Monto
        valor={total}
        moneda={moneda}
        rol="cifraHeroe"
        ajustar
        decimales={false}
        estilo={{ color: t.c.sobreTinta }}
      />
    </Tarjeta>
  );
  const porCobrar =
    deben.length > 0 ? (
      <Seccion>
        <ListaPaginas
          items={deben}
          porPagina={porPaginaDe(deben.length)}
          que="personas"
          pintar={(c, primera) => (
            <View key={c.id}>
              {primera ? null : <Divisor sangria={70} />}
              <Fila
                inicio={<Avatar nombre={c.nombre} />}
                titulo={c.nombre}
                subtitulo={cuando(c)}
                valor={<Monto valor={c.saldo} moneda={c.moneda} />}
                alPresionar={() => router.push(`/cuenta/${c.id}`)}
                finTocable
                fin={
                  // En teléfono no cabe junto al nombre: se cobra al abrir a la persona.
                  v.amplia ? (
                    <Boton
                      tamano="sm"
                      variante="secundario"
                      etiqueta="Me pagó"
                      etiquetaAccesible={`${c.nombre} me pagó`}
                      alPresionar={() => setCobrando(c)}
                    />
                  ) : undefined
                }
              />
            </View>
          )}
        />
      </Seccion>
    ) : null;
  const saldadas =
    alDia.length > 0 ? (
      <Seccion titulo="Al día">
        <ListaPaginas
          items={alDia}
          porPagina={porPaginaDe(alDia.length)}
          que="personas"
          pintar={(c, primera) => (
            <View key={c.id}>
              {primera ? null : <Divisor sangria={70} />}
              <Fila
                inicio={<Avatar nombre={c.nombre} />}
                titulo={c.nombre}
                subtitulo={
                  esCero(c.saldo)
                    ? undefined
                    : `Te pagó ${textoMonto(c.saldo.replace('-', ''), c.moneda)} de más`
                }
                alPresionar={() => router.push(`/cuenta/${c.id}`)}
              />
            </View>
          )}
        />
      </Seccion>
    ) : null;

  const recordar = deben.length > 0 ? <Recordar deben={deben} /> : null;
  const ultimos = <UltimosConGente gente={q.personas} />;

  // En escritorio, las dos maneras de que alguien te deba quedan a la vista.
  const anotar = (
    <Seccion titulo="Anotar algo nuevo">
      <View style={{ padding: t.esp.lg }}>
        <FichasIr
          fichas={[
            {
              icono: 'hand-coins',
              titulo: 'Presté dinero',
              detalle: 'Sale de tu cuenta y queda anotado quién te lo debe.',
              alPresionar: nuevo,
            },
            {
              icono: 'users-three',
              titulo: 'Pagué por varios',
              detalle: 'Divides la cuenta y cada quien te debe lo suyo.',
              alPresionar: () => router.push('/me-deben/nuevo?modo=dividir' as never),
            },
          ]}
        />
      </View>
    </Seccion>
  );

  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'lectura'}
      alRefrescar={() => void q.refetch()}
      pie={
        v.amplia ? undefined : (
          <Boton etiqueta="Anotar" icono="plus" ancho tamano="lg" alPresionar={nuevo} />
        )
      }
    >
      {cabecera}
      {v.grande ? (
        <Parejas
          partes={[1, 1]}
          izquierda={[resumen, anotar, recordar]}
          derecha={[porCobrar, saldadas, ultimos]}
        />
      ) : (
        <>
          {resumen}
          {porCobrar}
          {recordar}
          {saldadas}
          {ultimos}
        </>
      )}

      {cobrando ? <HojaCobrar c={cobrando} alCerrar={() => setCobrando(null)} /> : null}
    </Pantalla>
  );
}
