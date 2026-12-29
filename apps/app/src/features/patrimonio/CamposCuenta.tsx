// Campos del formulario de cuenta según su tipo. Los usan "Nueva cuenta" y "Editar cuenta".
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useInstituciones } from '@/lib/datos';
import type { TipoCuenta } from '@/lib/tipos';
import {
  Aviso,
  Campo,
  Chips,
  FilaInterruptor,
  Segmentado,
  Seccion,
  Texto,
  CampoFecha,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import { camposDe, cuotaSugerida, esPasivo, type ErroresCuenta, type FormCuenta } from './logica';

const NOMBRE_EJEMPLO: Record<TipoCuenta, string> = {
  efectivo: 'Billetera',
  banco: 'Cuenta de nómina',
  ahorro: 'Ahorro para la casa',
  tarjeta: 'Visa del banco',
  prestamo: 'Préstamo del carro',
  otra_deuda: 'Lo que le debo a mi primo',
  certificado: 'Certificado a 6 meses',
  inversion: 'Fondo de inversión',
  bien: 'Casa',
  san: 'SAN del trabajo',
  por_cobrar: 'Mi hermano',
};

const SALDO: Record<TipoCuenta, { etiqueta: string; ayuda: string }> = {
  efectivo: { etiqueta: 'Cuánto tienes ahora', ayuda: 'Cuenta lo que tienes y escríbelo aquí.' },
  banco: { etiqueta: 'Saldo de hoy', ayuda: 'El saldo que te muestra la app de tu banco.' },
  ahorro: { etiqueta: 'Saldo de hoy', ayuda: 'El saldo que te muestra tu banco o cooperativa.' },
  tarjeta: { etiqueta: 'Cuánto debes hoy', ayuda: 'Escríbelo en positivo. Se guarda como deuda.' },
  prestamo: {
    etiqueta: 'Cuánto debes todavía',
    ayuda: 'El capital pendiente, en positivo. Se guarda como deuda.',
  },
  otra_deuda: { etiqueta: 'Cuánto debes', ayuda: 'Escríbelo en positivo. Se guarda como deuda.' },
  certificado: { etiqueta: 'Monto del certificado', ayuda: 'El capital que pusiste a plazo.' },
  inversion: {
    etiqueta: 'Cuánto tienes invertido',
    ayuda: 'Luego puedes anotar cuánto vale con valoraciones.',
  },
  bien: {
    etiqueta: 'Cuánto vale hoy',
    ayuda: 'Un valor aproximado de mercado. Puedes actualizarlo cuando quieras.',
  },
  san: { etiqueta: 'Saldo de hoy', ayuda: '' },
  por_cobrar: { etiqueta: 'Cuánto te debe', ayuda: '' },
};

export function CamposCuenta({
  f,
  cambiar,
  errores,
  monedaBase,
  creando,
  completa,
}: {
  f: FormCuenta;
  cambiar: (c: Partial<FormCuenta>) => void;
  errores: ErroresCuenta;
  monedaBase: string;
  creando: boolean;
  completa: boolean;
}) {
  const t = useTema();
  const v = useVentana();
  const inst = useInstituciones('DO');
  const k = camposDe(f.tipo);
  const sugerida = k.prestamo ? cuotaSugerida(f) : null;
  const monedas = Array.from(new Set([monedaBase, f.moneda, 'DOP', 'USD', 'EUR']));
  const par = (a: ReactNode, b: ReactNode) => (
    <View style={{ flexDirection: v.amplia ? 'row' : 'column', gap: t.esp.lg }}>
      <View style={{ flex: v.amplia ? 1 : undefined }}>{a}</View>
      <View style={{ flex: v.amplia ? 1 : undefined }}>{b}</View>
    </View>
  );

  return (
    <View style={{ gap: t.esp.lg }}>
      <Campo
        etiqueta="Nombre"
        value={f.nombre}
        onChangeText={(x) => cambiar({ nombre: x })}
        placeholder={NOMBRE_EJEMPLO[f.tipo]}
        maxLength={40}
        error={errores.nombre}
      />

      {k.institucion && (inst.data ?? []).length > 0 ? (
        <View style={{ gap: t.esp.sm }}>
          <Texto rol="etiqueta" tono="suave">
            Banco o institución (opcional)
          </Texto>
          <Chips
            etiqueta="Banco o institución"
            opciones={[
              { valor: '', etiqueta: 'Ninguna' },
              ...(inst.data ?? []).map((i) => ({ valor: i.id, etiqueta: i.nombre })),
            ]}
            activos={[f.institucionId ?? '']}
            alCambiar={(id) => cambiar({ institucionId: id === '' ? null : id })}
          />
        </View>
      ) : null}

      {creando ? (
        <View style={{ gap: t.esp.sm }}>
          <Texto rol="etiqueta" tono="suave">
            Moneda
          </Texto>
          <Segmentado
            etiqueta="Moneda de la cuenta"
            valor={f.moneda}
            alCambiar={(m) => cambiar({ moneda: m, tasaCambio: '' })}
            opciones={monedas.map((m) => ({
              valor: m,
              etiqueta:
                m === 'DOP'
                  ? 'Pesos (DOP)'
                  : m === 'USD'
                    ? 'Dólares (USD)'
                    : m === 'EUR'
                      ? 'Euros (EUR)'
                      : m,
            }))}
          />
        </View>
      ) : null}

      {creando ? (
        <Campo
          etiqueta={
            f.tipo === 'bien' ? SALDO.bien.etiqueta : `${SALDO[f.tipo].etiqueta} (opcional)`
          }
          ayuda={SALDO[f.tipo].ayuda}
          value={f.saldo}
          onChangeText={(x) => cambiar({ saldo: x })}
          keyboardType={
            esPasivo(f.tipo) || f.tipo === 'bien' ? 'decimal-pad' : 'numbers-and-punctuation'
          }
          placeholder="0.00"
          error={errores.saldo}
        />
      ) : null}

      {creando && f.moneda !== monedaBase ? (
        <Campo
          etiqueta={`Tasa de hoy: ${monedaBase} por 1 ${f.moneda} (opcional)`}
          ayuda="Si la dejas vacía se usa la tasa guardada en Ajustes."
          value={f.tasaCambio}
          onChangeText={(x) => cambiar({ tasaCambio: x })}
          keyboardType="decimal-pad"
          error={errores.tasaCambio}
        />
      ) : null}

      {k.tarjeta ? (
        <Seccion titulo="Datos de la tarjeta" sinCaja>
          <View style={{ gap: t.esp.lg }}>
            <Campo
              etiqueta="Límite de crédito (opcional)"
              value={f.limite}
              onChangeText={(x) => cambiar({ limite: x })}
              keyboardType="decimal-pad"
              error={errores.limite}
            />
            {par(
              <Campo
                etiqueta="Día de corte"
                ayuda="El día del mes en que el banco cierra tu estado."
                value={f.diaCorte}
                onChangeText={(x) => cambiar({ diaCorte: x })}
                keyboardType="number-pad"
                maxLength={2}
                error={errores.diaCorte}
              />,
              <Campo
                etiqueta="Día límite de pago"
                ayuda="Hasta ese día pagas sin intereses."
                value={f.diaPago}
                onChangeText={(x) => cambiar({ diaPago: x })}
                keyboardType="number-pad"
                maxLength={2}
                error={errores.diaPago}
              />,
            )}
            {par(
              <Campo
                etiqueta="Tasa anual de interés (%)"
                ayuda="Aparece en tu estado de cuenta."
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                keyboardType="decimal-pad"
                error={errores.tasa}
              />,
              completa || !creando ? (
                <Campo
                  etiqueta="Pago mínimo (% de la deuda)"
                  ayuda="Si lo dejas vacío se usa 5 %."
                  value={f.minimoPct}
                  onChangeText={(x) => cambiar({ minimoPct: x })}
                  keyboardType="decimal-pad"
                  error={errores.minimoPct}
                />
              ) : null,
            )}
          </View>
        </Seccion>
      ) : null}

      {k.prestamo ? (
        <Seccion titulo="Datos del préstamo" sinCaja>
          <View style={{ gap: t.esp.lg }}>
            {par(
              <Campo
                etiqueta="Monto que te prestaron"
                value={f.montoOriginal}
                onChangeText={(x) => cambiar({ montoOriginal: x })}
                keyboardType="decimal-pad"
                error={errores.montoOriginal}
              />,
              <Campo
                etiqueta="Tasa anual de interés (%)"
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                keyboardType="decimal-pad"
                error={errores.tasa}
              />,
            )}
            {par(
              <Campo
                etiqueta="Plazo en meses"
                value={f.plazo}
                onChangeText={(x) => cambiar({ plazo: x })}
                keyboardType="number-pad"
                maxLength={3}
                error={errores.plazo}
              />,
              <Campo
                etiqueta="Cuota mensual"
                value={f.cuota}
                onChangeText={(x) => cambiar({ cuota: x })}
                keyboardType="decimal-pad"
                error={errores.cuota}
              />,
            )}
            {sugerida ? (
              <Aviso
                tono="info"
                titulo={`Con esos datos, la cuota fija sería ${textoMonto(sugerida, f.moneda)}`}
                accion={
                  f.cuota.trim() === ''
                    ? {
                        etiqueta: 'Usar esta cuota',
                        alPresionar: () => cambiar({ cuota: sugerida }),
                      }
                    : undefined
                }
              >
                Si tu banco te cobra otra cuota, escribe la suya: incluye seguros y cargos.
              </Aviso>
            ) : null}
            <CampoFecha
              etiqueta="Fecha de la primera cuota (opcional)"
              value={f.fechaInicio}
              onChangeText={(x) => cambiar({ fechaInicio: x })}
              error={errores.fechaInicio}
            />
            {completa || f.informal ? (
              <FilaInterruptor
                titulo="Préstamo informal con rédito"
                subtitulo="Pagas un porcentaje del capital cada mes, como con un prestamista."
                valor={f.informal}
                alCambiar={(x) => cambiar({ informal: x })}
              />
            ) : null}
            {f.informal ? (
              <Campo
                etiqueta="Rédito por mes (%)"
                value={f.reditoPct}
                onChangeText={(x) => cambiar({ reditoPct: x })}
                keyboardType="decimal-pad"
                error={errores.reditoPct}
              />
            ) : null}
          </View>
        </Seccion>
      ) : null}

      {k.otraDeuda ? (
        <Seccion titulo="Datos de la deuda" sinCaja>
          <View style={{ gap: t.esp.lg }}>
            {par(
              <Campo
                etiqueta="Pago mensual (opcional)"
                ayuda="Lo que acordaste pagar cada mes."
                value={f.cuota}
                onChangeText={(x) => cambiar({ cuota: x })}
                keyboardType="decimal-pad"
                error={errores.cuota}
              />,
              <Campo
                etiqueta="Tasa anual de interés (%, opcional)"
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                keyboardType="decimal-pad"
                error={errores.tasa}
              />,
            )}
            <FilaInterruptor
              titulo="Pago con rédito"
              subtitulo="Pagas un porcentaje de lo que debes cada mes, como con un prestamista."
              valor={f.informal}
              alCambiar={(x) => cambiar({ informal: x })}
            />
            {f.informal ? (
              <Campo
                etiqueta="Rédito por mes (%)"
                value={f.reditoPct}
                onChangeText={(x) => cambiar({ reditoPct: x })}
                keyboardType="decimal-pad"
                error={errores.reditoPct}
              />
            ) : null}
          </View>
        </Seccion>
      ) : null}

      {k.certificado ? (
        <Seccion titulo="Datos del certificado" sinCaja>
          <View style={{ gap: t.esp.lg }}>
            {par(
              <Campo
                etiqueta="Tasa anual (%)"
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                keyboardType="decimal-pad"
                error={errores.tasa}
              />,
              <CampoFecha
                etiqueta="Fecha de vencimiento"
                value={f.vencimiento}
                onChangeText={(x) => cambiar({ vencimiento: x })}
                error={errores.vencimiento}
              />,
            )}
            {completa || !creando ? (
              <Campo
                etiqueta="Retención de impuestos (%)"
                ayuda="Si lo dejas vacío se usa 10 %."
                value={f.retencionPct}
                onChangeText={(x) => cambiar({ retencionPct: x })}
                keyboardType="decimal-pad"
                error={errores.retencionPct}
              />
            ) : null}
          </View>
        </Seccion>
      ) : null}

      {creando && k.principal ? (
        <Seccion>
          <FilaInterruptor
            titulo="Cuenta principal"
            subtitulo="Se elige sola al registrar un gasto o un ingreso."
            valor={f.principal}
            alCambiar={(x) => cambiar({ principal: x })}
            icono="star"
          />
        </Seccion>
      ) : null}

      {completa ? (
        <Seccion>
          <FilaInterruptor
            titulo="Cuenta para gastar"
            subtitulo="Su saldo cuenta en lo disponible para gastar de Inicio."
            valor={f.disponible}
            alCambiar={(x) => cambiar({ disponible: x })}
            icono="wallet"
          />
        </Seccion>
      ) : null}

      {completa || k.otraDeuda || f.nota !== '' ? (
        <Campo
          etiqueta="Nota (opcional)"
          value={f.nota}
          onChangeText={(x) => cambiar({ nota: x })}
          multiline
          maxLength={500}
          error={errores.nota}
        />
      ) : null}
    </View>
  );
}
