// Lo que dice el estado de cuenta (periodo, saldos, si cuadra) y a qué cuenta de Koontar va.
import { esCero, esNegativo, fechas, sumar } from '@koontar/core';
import { View } from 'react-native';

import { useEspacio } from '@/lib/espacio';
import type { CuentaConSaldo, TipoCuenta } from '@/lib/tipos';
import {
  Aviso,
  Campo,
  FilaInterruptor,
  Insignia,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { Opcion } from './Entrada';
import { bancoPorId } from './lectura/bancos';
import type { Estado } from './lectura/tipos';
import { abs, esDeuda } from './preparar';
import { NOMBRE_MONEDA } from './textos';

export const ICONO_CUENTA: Record<TipoCuenta, NombreIcono> = {
  efectivo: 'money',
  banco: 'bank',
  ahorro: 'piggy-bank',
  tarjeta: 'credit-card',
  prestamo: 'bank',
  certificado: 'vault',
  inversion: 'chart-line-up',
  bien: 'house',
  otra_deuda: 'handshake',
  san: 'users-three',
  por_cobrar: 'hand-coins',
};

export type CuentaNueva = { nombre: string; tipo: 'banco' | 'ahorro' | 'tarjeta' };

export function nombreDeEstado(e: Estado): string {
  const banco = bancoPorId(e.banco)?.nombre;
  const que = e.producto === 'tarjeta' ? 'tarjeta' : 'cuenta';
  const cual = `${que}${e.ultimos4 ? ` ${e.ultimos4}` : ''}`;
  return banco ? `${banco}, ${cual}` : `Tu ${cual}`;
}

export function nombreCorto(e: Estado, hoy: string): string {
  const banco = bancoPorId(e.banco)?.nombre.replace(/^Banco /, '') ?? 'Estado';
  const mes = e.hasta ? ` ${fechas.corta(e.hasta, hoy)}` : '';
  return `${banco}${mes}${e.moneda === 'USD' ? ' US$' : ''}`;
}

export function ResumenEstado({ estado: e, moneda }: { estado: Estado; moneda: string }) {
  const t = useTema();
  const { hoy } = useEspacio();
  const tarjeta = e.producto === 'tarjeta';
  const entra = sumar(e.lineas.filter((l) => !l.monto.startsWith('-')).map((l) => l.monto));
  const sale = sumar(e.lineas.filter((l) => l.monto.startsWith('-')).map((l) => abs(l.monto)));
  const banco = bancoPorId(e.banco);
  const c = e.comprobacion;
  const cifras: [string, string | null, 'neutro' | 'entrada'][] = [
    [tarjeta ? 'Debías' : 'Tenías', e.saldoInicial, 'neutro'],
    [tarjeta ? 'Pagaste' : 'Entró', entra, 'entrada'],
    [tarjeta ? 'Consumiste' : 'Salió', sale, 'neutro'],
    [tarjeta ? 'Debes' : 'Quedó', e.saldoFinal, 'neutro'],
  ];
  return (
    <Tarjeta estilo={{ gap: t.esp.lg }}>
      <View style={{ gap: t.esp.sm }}>
        <View style={{ gap: 2 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {nombreDeEstado(e)}
          </Texto>
          <Texto tono="suave">
            {[
              e.desde && e.hasta
                ? `${fechas.corta(e.desde, hoy)} al ${fechas.corta(e.hasta, hoy)}`
                : null,
              e.moneda ? `en ${NOMBRE_MONEDA[e.moneda]}` : null,
            ]
              .filter(Boolean)
              .join(', ')}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}>
          <Insignia
            etiqueta={
              c.cuadra === true
                ? 'Cuadra con el banco'
                : c.cuadra === false
                  ? 'No cuadra con el banco'
                  : 'Sin saldos para comprobar'
            }
            tono={c.cuadra === true ? 'exito' : c.cuadra === false ? 'aviso' : 'neutro'}
          />
          {e.deImagen ? <Insignia etiqueta="Leído de una imagen" tono="aviso" /> : null}
          {banco && banco.nivel !== 'comprobado' ? (
            <Insignia etiqueta="Banco en pruebas" tono="neutro" />
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: t.esp.md }}>
        {cifras
          .filter((x) => x[1] !== null)
          .map(([etiqueta, valor, tipo]) => (
            <View key={etiqueta} style={{ width: '50%', gap: 2, paddingRight: t.esp.sm }}>
              <Texto rol="nota" tono="suave">
                {etiqueta}
              </Texto>
              <Monto
                valor={tarjeta && valor ? deudaPositiva(valor, etiqueta) : valor}
                moneda={moneda}
                rol="cuerpoFuerte"
                tipo={tipo}
                signo={false}
              />
            </View>
          ))}
      </View>

      {e.tarjeta && (e.tarjeta.pagoMinimo || e.tarjeta.fechaLimite) ? (
        <Texto rol="etiqueta" tono="suave">
          {[
            e.tarjeta.fechaLimite ? `Paga antes del ${fechas.larga(e.tarjeta.fechaLimite)}` : null,
            e.tarjeta.pagoMinimo ? `pago mínimo ${textoMonto(e.tarjeta.pagoMinimo, moneda)}` : null,
          ]
            .filter(Boolean)
            .join(', ')}
          .
        </Texto>
      ) : null}

      {c.cuadra === false ? (
        <Aviso
          tono="aviso"
          titulo={
            c.diferencia && c.diferencia !== '0.00'
              ? `Hay ${textoMonto(abs(c.diferencia), moneda)} de diferencia`
              : 'Algunos balances no siguen al anterior'
          }
        >
          Puede faltar un movimiento o haberse leído mal un monto. Marcamos dónde se pierde la
          cuenta; compáralo con tu estado.
        </Aviso>
      ) : null}
      {e.omitidas.length > 0 ? (
        <Texto rol="nota" tono="suave">
          {e.omitidas.length === 1
            ? `Dejamos fuera 1 línea: ${e.omitidas[0]!.texto.slice(0, 60)}.`
            : `Dejamos fuera ${e.omitidas.length} líneas sin monto o en cero.`}
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

/** En una tarjeta el saldo va en negativo por dentro: a la persona se le dice cuánto debe. */
function deudaPositiva(valor: string, etiqueta: string): string {
  if (etiqueta !== 'Debías' && etiqueta !== 'Debes') return valor;
  return valor.startsWith('-') ? valor.slice(1) : valor === '0.00' ? valor : `-${valor}`;
}

function saldoDicho(c: CuentaConSaldo): string {
  if (!esDeuda(c.tipo)) return `Tiene ${textoMonto(c.saldo, c.moneda)}`;
  return esNegativo(c.saldo) || esCero(c.saldo)
    ? `Debes ${textoMonto(abs(c.saldo), c.moneda)}`
    : `Tienes ${textoMonto(c.saldo, c.moneda)} a favor`;
}

export function ElegirCuenta({
  estado: e,
  cuentas,
  elegida,
  nueva,
  alElegir,
  alCambiarNueva,
  alReves,
  alCambiarReves,
}: {
  estado: Estado;
  cuentas: CuentaConSaldo[];
  elegida: string | 'nueva' | null;
  nueva: CuentaNueva;
  alElegir: (id: string | 'nueva') => void;
  alCambiarNueva: (c: Partial<CuentaNueva>) => void;
  alReves: boolean;
  alCambiarReves: (x: boolean) => void;
}) {
  const t = useTema();
  const v = useVentana();
  return (
    <Seccion titulo="A qué cuenta van" sinCaja>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Cuenta a la que van los movimientos"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.sm }}
      >
        {[...cuentas.slice(0, 7), null].map((c) => (
          <View
            key={c?.id ?? 'nueva'}
            style={{ flexGrow: 1, flexBasis: v.clase === 'tablet' ? '45%' : '100%' }}
          >
            {c ? (
              <Opcion
                titulo={c.nombre}
                nota={saldoDicho(c)}
                icono={ICONO_CUENTA[c.tipo]}
                activa={elegida === c.id}
                alPresionar={() => alElegir(c.id)}
              />
            ) : (
              <Opcion
                titulo="Crear una cuenta nueva"
                nota={
                  e.saldoInicial
                    ? 'Empieza con el saldo inicial de este estado'
                    : 'Con los datos de este estado'
                }
                icono="plus-circle"
                activa={elegida === 'nueva'}
                alPresionar={() => alElegir('nueva')}
              />
            )}
          </View>
        ))}
      </View>
      {elegida === 'nueva' ? (
        <Tarjeta estilo={{ gap: t.esp.md }}>
          <Campo
            etiqueta="Nombre de la cuenta"
            value={nueva.nombre}
            maxLength={40}
            onChangeText={(nombre) => alCambiarNueva({ nombre })}
          />
          <Segmentado
            etiqueta="Tipo de cuenta"
            ancho
            valor={nueva.tipo}
            alCambiar={(tipo) => alCambiarNueva({ tipo })}
            opciones={[
              { valor: 'banco', etiqueta: 'Corriente o nómina' },
              { valor: 'ahorro', etiqueta: 'Ahorro' },
              { valor: 'tarjeta', etiqueta: 'Tarjeta' },
            ]}
          />
        </Tarjeta>
      ) : null}
      {e.comprobacion.cuadra !== true ? (
        <Seccion>
          <FilaInterruptor
            titulo="Los signos están al revés"
            subtitulo="Úsalo si los gastos salen como ingresos"
            valor={alReves}
            alCambiar={alCambiarReves}
          />
        </Seccion>
      ) : null}
    </Seccion>
  );
}
