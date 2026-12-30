// Campos del formulario de cuenta según su tipo. Los usan "Nueva cuenta" y "Editar cuenta".
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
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
  Etiqueta,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  camposDe,
  cuotaSugerida,
  deudaSegunPlan,
  esPasivo,
  type ErroresCuenta,
  type FormCuenta,
} from './logica';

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

const SALDO: Record<TipoCuenta, { etiqueta: string; ayuda?: string }> = {
  efectivo: { etiqueta: 'Cuánto tienes ahora' },
  banco: { etiqueta: 'Saldo de hoy' },
  ahorro: { etiqueta: 'Saldo de hoy' },
  tarjeta: { etiqueta: 'Cuánto debes hoy' },
  prestamo: {
    etiqueta: 'Cuánto debes todavía',
    ayuda: 'El capital pendiente.',
  },
  otra_deuda: { etiqueta: 'Cuánto debes' },
  certificado: { etiqueta: 'Monto del certificado' },
  inversion: {
    etiqueta: 'Cuánto tienes invertido',
  },
  bien: {
    etiqueta: 'Cuánto vale hoy',
    ayuda: 'Un valor aproximado.',
  },
  san: { etiqueta: 'Saldo de hoy' },
  por_cobrar: { etiqueta: 'Cuánto te debe' },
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
  // Sin escribir lo que se debe, sale del plan del préstamo.
  const segunPlan = creando && k.prestamo && f.saldo.trim() === '' ? deudaSegunPlan(f) : null;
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
        tipo="titulo"
        obligatorio
        guia={GUIAS.nombreCuenta}
        value={f.nombre}
        onChangeText={(x) => cambiar({ nombre: x })}
        placeholder={NOMBRE_EJEMPLO[f.tipo]}
        maxLength={40}
        error={errores.nombre}
      />

      {k.institucion && (inst.data ?? []).length > 0 ? (
        <View style={{ gap: t.esp.sm }}>
          <Etiqueta guia={GUIAS.institucion}>Banco o institución (opcional)</Etiqueta>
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
          <Etiqueta>Moneda</Etiqueta>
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
          moneda={f.moneda}
          obligatorio={f.tipo === 'bien'}
          guia={{
            ...(esPasivo(f.tipo) ? GUIAS.debesHoy : GUIAS.saldoHoy),
            ...(SALDO[f.tipo].ayuda ? { texto: SALDO[f.tipo].ayuda! } : null),
          }}
          value={f.saldo}
          onChangeText={(x) => cambiar({ saldo: x })}
          conSigno={!esPasivo(f.tipo) && f.tipo !== 'bien'}
          placeholder="0.00"
          error={errores.saldo}
        />
      ) : null}

      {creando && f.moneda !== monedaBase ? (
        <Campo
          etiqueta={`Cuánto vale hoy 1 ${f.moneda} (opcional)`}
          tipo="tasa"
          moneda={monedaBase}
          guia={GUIAS.tasaCambio}
          ayuda="Vacía: se usa la de Ajustes."
          value={f.tasaCambio}
          onChangeText={(x) => cambiar({ tasaCambio: x })}
          error={errores.tasaCambio}
        />
      ) : null}

      {k.tarjeta ? (
        <Seccion titulo="Datos de la tarjeta" sinCaja>
          <View style={{ gap: t.esp.lg }}>
            <Campo
              etiqueta="Límite de crédito (opcional)"
              moneda={f.moneda}
              placeholder="50,000"
              guia={GUIAS.limite}
              value={f.limite}
              onChangeText={(x) => cambiar({ limite: x })}
              error={errores.limite}
            />
            {par(
              <Campo
                etiqueta="Día de corte (opcional)"
                tipo="entero"
                maximo={31}
                placeholder="20"
                guia={GUIAS.corte}
                value={f.diaCorte}
                onChangeText={(x) => cambiar({ diaCorte: x })}
                maxLength={2}
                error={errores.diaCorte}
              />,
              <Campo
                etiqueta="Día límite de pago (opcional)"
                tipo="entero"
                maximo={31}
                placeholder="15"
                guia={GUIAS.pago}

                value={f.diaPago}
                onChangeText={(x) => cambiar({ diaPago: x })}
                maxLength={2}
                error={errores.diaPago}
              />,
            )}
            {par(
              <Campo
                etiqueta="Tasa anual (opcional)"
                tipo="porcentaje"
                placeholder="60"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.tasa}
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                error={errores.tasa}
              />,
              completa || !creando ? (
                <Campo
                  etiqueta="Pago mínimo (opcional)"
                  tipo="porcentaje"
                  placeholder="5"
                  sufijo={<Texto tono="tenue">%</Texto>}
                  guia={GUIAS.minimo}
                  ayuda="Si lo dejas vacío se usa 5 %."
                  value={f.minimoPct}
                  onChangeText={(x) => cambiar({ minimoPct: x })}
                  error={errores.minimoPct}
                />
              ) : null,
            )}
          </View>
        </Seccion>
      ) : null}

      {k.prestamo ? (
        <Seccion
          titulo="Datos del préstamo"
          sinCaja
          pie={
            creando
              ? 'Con lo que debes hoy y la cuota basta. Lo demás te muestra la tabla de pagos.'
              : undefined
          }
        >
          <View style={{ gap: t.esp.lg }}>
            {par(
              <Campo
                etiqueta="Monto que te prestaron (opcional)"
                moneda={f.moneda}
                placeholder="0.00"
                value={f.montoOriginal}
                onChangeText={(x) => cambiar({ montoOriginal: x })}
                error={errores.montoOriginal}
              />,
              <Campo
                etiqueta="Tasa anual (opcional)"
                tipo="porcentaje"
                placeholder="18"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.tasa}
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                error={errores.tasa}
              />,
            )}
            {par(
              <Campo
                etiqueta="Plazo en meses (opcional)"
                tipo="entero"
                maximo={600}
                placeholder="36"
                guia={GUIAS.plazo}
                value={f.plazo}
                onChangeText={(x) => cambiar({ plazo: x })}
                maxLength={3}
                error={errores.plazo}
              />,
              <Campo
                etiqueta="Cuota mensual (opcional)"
                moneda={f.moneda}
                placeholder="0.00"
                guia={GUIAS.cuota}
                value={f.cuota}
                onChangeText={(x) => cambiar({ cuota: x })}
                error={errores.cuota}
              />,
            )}
            {creando ? (
              par(
                <Campo
                  etiqueta="Cuotas que ya pagaste (opcional)"
                  tipo="entero"
                  maximo={600}
                  maxLength={3}
                  placeholder="0"
                  guia={GUIAS.cuotasPagadas}
                  value={f.cuotasPagadas}
                  onChangeText={(x) => cambiar({ cuotasPagadas: x })}
                  error={errores.cuotasPagadas}
                />,
                <CampoFecha
                  etiqueta="Próxima cuota (opcional)"
                  value={f.proximaCuota}
                  onChangeText={(x) => cambiar({ proximaCuota: x })}
                  error={errores.proximaCuota}
                />,
              )
            ) : (
              <CampoFecha
                etiqueta="Fecha de la primera cuota (opcional)"
                value={f.fechaInicio}
                onChangeText={(x) => cambiar({ fechaInicio: x })}
                error={errores.fechaInicio}
              />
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
                Si tu banco te cobra otra, escribe esa.
              </Aviso>
            ) : null}
            {segunPlan ? (
              <Aviso
                titulo={`Hoy deberías unos ${textoMonto(segunPlan, f.moneda, { decimales: false })}`}
              >
                Lo anotamos así. Si tu banco dice otro balance, escríbelo arriba.
              </Aviso>
            ) : null}
            {completa || f.informal ? (
              <FilaInterruptor
                titulo="Préstamo informal con rédito"
                subtitulo="Un porcentaje de lo que debes cada mes."
                guia={GUIAS.informal}
                valor={f.informal}
                alCambiar={(x) => cambiar({ informal: x })}
              />
            ) : null}
            {f.informal ? (
              <Campo
                etiqueta="Rédito por mes (opcional)"
                tipo="porcentaje"
                placeholder="5"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.redito}
                value={f.reditoPct}
                onChangeText={(x) => cambiar({ reditoPct: x })}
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
                moneda={f.moneda}
                placeholder="0.00"
                ayuda="Lo que acordaste pagar cada mes."
                value={f.cuota}
                onChangeText={(x) => cambiar({ cuota: x })}
                error={errores.cuota}
              />,
              <Campo
                etiqueta="Tasa anual (opcional)"
                tipo="porcentaje"
                placeholder="24"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.tasa}
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                error={errores.tasa}
              />,
            )}
            <FilaInterruptor
              titulo="Pago con rédito"
              subtitulo="Un porcentaje de lo que debes cada mes."
              guia={GUIAS.informal}
              valor={f.informal}
              alCambiar={(x) => cambiar({ informal: x })}
            />
            {f.informal ? (
              <Campo
                etiqueta="Rédito por mes (opcional)"
                tipo="porcentaje"
                placeholder="5"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.redito}
                value={f.reditoPct}
                onChangeText={(x) => cambiar({ reditoPct: x })}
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
                etiqueta="Tasa anual (opcional)"
                tipo="porcentaje"
                placeholder="8.5"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.tasaGana}
                value={f.tasa}
                onChangeText={(x) => cambiar({ tasa: x })}
                error={errores.tasa}
              />,
              <CampoFecha
                etiqueta="Fecha de vencimiento (opcional)"
                value={f.vencimiento}
                onChangeText={(x) => cambiar({ vencimiento: x })}
                error={errores.vencimiento}
              />,
            )}
            {completa || !creando ? (
              <Campo
                etiqueta="Retención de impuestos (opcional)"
                tipo="porcentaje"
                placeholder="10"
                sufijo={<Texto tono="tenue">%</Texto>}
                guia={GUIAS.retencion}
                ayuda="Si lo dejas vacío se usa 10 %."
                value={f.retencionPct}
                onChangeText={(x) => cambiar({ retencionPct: x })}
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
            subtitulo="Se elige sola al registrar."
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
            subtitulo="Cuenta en lo que puedes gastar."
            guia={GUIAS.paraGastar}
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
