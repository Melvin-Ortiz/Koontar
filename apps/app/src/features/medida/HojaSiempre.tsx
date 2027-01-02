// "¿Qué pagas siempre?": se marcan de una lista y solo se escribe el monto. Los que ya se repiten en
// sus movimientos salen marcados, con lo que cobran y su fecha.
import { aMensaje, fechas } from '@koontar/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useCobros } from '@/features/cobros/datos';
import { useGuardarRecurrente } from '@/features/movimientos/datos';
import { cuentasOperables } from '@/features/plan/ui';
import { useCategorias, useCuentas, useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import {
  Boton,
  BotonIcono,
  Campo,
  Esqueleto,
  FichaIcono,
  MensajeError,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { Desplegable, DosCampos } from '@/ui/desplegable';
import { textoMonto } from '@/ui/dinero';
import { Hoja, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

import { proximaDelDia, sinMonto, sinTener, totalElegidos, type Elegido } from './siempre';

const DIAS = Array.from({ length: 31 }, (_, k) => ({
  valor: String(k + 1),
  titulo: `El ${k + 1}`,
}));
const RITMO = { semanal: 'Cada semana', quincenal: 'Cada quincena', anual: 'Cada año' } as const;

export function HojaSiempre({ visible, alCerrar }: { visible: boolean; alCerrar: () => void }) {
  const t = useTema();
  const emergente = useEmergente();
  const { hoy, moneda } = useEspacio();
  const cuentas = useCuentas();
  const categorias = useCategorias();
  const fijos = useRecurrentes();
  const { cobros, cargando } = useCobros();
  const guardar = useGuardarRecurrente();
  const [tocados, setTocados] = useState<Elegido[] | null>(null);
  const [intento, setIntento] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const operables = cuentasOperables(cuentas.data);
  const principal = operables.find((c) => c.principal) ?? operables[0];
  const gastos = (categorias.data ?? []).filter((c) => c.tipo === 'gasto' && !c.archivada_en);
  const listo = !cargando && !!cuentas.data && !!categorias.data && !!fijos.data;

  const vistos: Elegido[] = cobros
    .filter((c) => !c.parado && !c.programado)
    .slice(0, 6)
    .map((c) => ({
      clave: `visto-${c.clave}`,
      nombre: c.nombre,
      icono: (gastos.find((x) => x.id === c.categoriaId)?.icono ?? 'repeat') as NombreIcono,
      monto: c.monto,
      dia: fechas.partes(c.proxima).dia,
      categoriaId: c.categoriaId,
      cuentaId: c.cuentaId,
      visto: { frecuencia: c.frecuencia, proxima: c.proxima },
    }));
  const comunes = sinTener([
    ...(fijos.data ?? [])
      .filter((r) => r.activo)
      .map((r) => ({
        nombre: r.descripcion,
        categoria: gastos.find((x) => x.id === r.categoria_id)?.nombre ?? null,
      })),
    ...vistos.map((x) => ({
      nombre: x.nombre,
      categoria: gastos.find((y) => y.id === x.categoriaId)?.nombre ?? null,
    })),
  ]);
  // Los vistos entran marcados: lo más fácil es decir que sí.
  const elegidos = tocados ?? vistos;
  const marcados = elegidos.map((x) => x.clave);

  const alternar = (clave: string) => {
    setError(null);
    if (marcados.includes(clave)) return setTocados(elegidos.filter((x) => x.clave !== clave));
    const visto = vistos.find((x) => x.clave === clave);
    const comun = comunes.find((x) => x.clave === clave);
    const nuevo: Elegido | null =
      visto ??
      (comun
        ? {
            clave,
            nombre: comun.nombre,
            icono: comun.icono,
            monto: '',
            dia: 1,
            categoriaId:
              gastos.find((x) => x.nombre.toLowerCase().startsWith(comun.categoria.toLowerCase()))
                ?.id ?? null,
            cuentaId: null,
          }
        : null);
    if (nuevo) setTocados([...elegidos, nuevo]);
  };
  const cambiar = (clave: string, c: Partial<Elegido>) => {
    setError(null);
    setTocados(elegidos.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  };

  const cerrar = () => {
    setTocados(null);
    setIntento(false);
    setError(null);
    alCerrar();
  };

  async function enviar() {
    setIntento(true);
    const falta = sinMonto(elegidos);
    if (falta) return setError(`Di más o menos cuánto pagas de ${corto(falta.nombre)}.`);
    if (!principal) return setError('Primero agrega la cuenta de donde pagas.');
    setError(null);
    setOcupado(true);
    let quedan = elegidos;
    try {
      // Uno por uno: si falla el tercero, los dos primeros ya están y salen de la lista.
      for (const x of elegidos) {
        await guardar.mutateAsync({
          fila: {
            tipo: 'gasto',
            descripcion: x.nombre.slice(0, 80),
            monto: totalElegidos([x]),
            cuenta_id: x.cuentaId ?? principal.id,
            cuenta_destino_id: null,
            categoria_id: x.categoriaId,
            frecuencia: x.visto?.frecuencia ?? 'mensual',
            proxima_fecha: x.visto?.proxima ?? proximaDelDia(x.dia, hoy),
            hasta: null,
            ...(x.visto ? null : { dia: x.dia }),
          },
        });
        quedan = quedan.filter((y) => y !== x);
      }
      hapticos.exito();
      emergente(
        elegidos.length === 1
          ? `Te avisamos antes de ${corto(elegidos[0]!.nombre)}`
          : `Te avisamos antes de estos ${elegidos.length} pagos`,
      );
      cerrar();
    } catch (e) {
      setTocados(quedan);
      setError(aMensaje(e));
    } finally {
      setOcupado(false);
    }
  }

  const n = elegidos.length;
  return (
    <Hoja
      visible={visible}
      alCerrar={cerrar}
      titulo="¿Qué pagas siempre?"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta={n === 0 ? 'Marca alguno' : n === 1 ? 'Guardar 1 pago' : `Guardar ${n} pagos`}
            ancho
            tamano="lg"
            deshabilitado={n === 0}
            cargando={ocupado}
            alPresionar={() => void enviar()}
          />
        </View>
      }
    >
      {!listo ? (
        <Esqueleto alto={220} radio={t.radio.lg} />
      ) : (
        <View style={{ gap: t.esp.xl }}>
          <Texto tono="suave">El monto puede ser aproximado: lo ajustas cuando llegue.</Texto>
          {vistos.length > 0 ? (
            <View style={{ gap: t.esp.sm }}>
              <Texto rol="cuerpoFuerte">Los vimos en tus movimientos</Texto>
              <Fichas
                etiqueta="Los que ya se repiten"
                opciones={vistos}
                marcados={marcados}
                alTocar={alternar}
              />
            </View>
          ) : null}
          {comunes.length > 0 ? (
            <View style={{ gap: t.esp.sm }}>
              <Texto rol="cuerpoFuerte">
                {vistos.length ? '¿Alguno de estos?' : 'Los de casi todos'}
              </Texto>
              <Fichas
                etiqueta="Pagos comunes"
                opciones={comunes}
                marcados={marcados}
                alTocar={alternar}
              />
            </View>
          ) : null}
          {elegidos.map((x) => (
            <Tarjeta key={x.clave} estilo={{ gap: t.esp.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
                <FichaIcono nombre={x.icono} tamano={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Texto rol="cuerpoFuerte" lineas={1}>
                    {x.nombre}
                  </Texto>
                  {x.visto ? (
                    <Texto rol="nota" tono="suave">
                      {`${x.visto.frecuencia === 'mensual' ? 'Cada mes' : RITMO[x.visto.frecuencia]}, el próximo ${fechas.corta(x.visto.proxima, hoy)}`}
                    </Texto>
                  ) : null}
                </View>
                <BotonIcono
                  icono="x"
                  tono="suave"
                  etiqueta={`Quitar ${x.nombre}`}
                  alPresionar={() => alternar(x.clave)}
                />
              </View>
              {x.visto ? (
                <Campo
                  etiqueta="Cuánto"
                  tipo="dinero"
                  moneda={cuentas.data?.find((c) => c.id === x.cuentaId)?.moneda ?? moneda}
                  value={x.monto}
                  onChangeText={(m) => cambiar(x.clave, { monto: m })}
                  error={intento && sinMonto([x]) ? 'Escribe un monto.' : undefined}
                />
              ) : (
                <DosCampos>
                  <Campo
                    etiqueta="Cuánto"
                    tipo="dinero"
                    moneda={principal?.moneda ?? moneda}
                    value={x.monto}
                    onChangeText={(m) => cambiar(x.clave, { monto: m })}
                    error={intento && sinMonto([x]) ? 'Escribe un monto.' : undefined}
                  />
                  <Desplegable
                    etiqueta="Qué día"
                    lista={`¿Qué día pagas ${corto(x.nombre)}?`}
                    vacio="Elige un día"
                    opciones={DIAS}
                    valor={String(x.dia)}
                    alElegir={(d) => cambiar(x.clave, { dia: Number(d) })}
                  />
                </DosCampos>
              )}
            </Tarjeta>
          ))}
          {n > 1 ? (
            <Texto rol="nota" tono="tenue">
              {`Juntos suman ${textoMonto(totalElegidos(elegidos), moneda, { decimales: false })}.`}
            </Texto>
          ) : null}
        </View>
      )}
    </Hoja>
  );
}

/** Cada pago, con su icono: se marca de un toque y todos se ven a la vez. */
function Fichas({
  etiqueta,
  opciones,
  marcados,
  alTocar,
}: {
  etiqueta: string;
  opciones: readonly { clave: string; nombre: string; icono: NombreIcono }[];
  marcados: readonly string[];
  alTocar: (clave: string) => void;
}) {
  const t = useTema();
  return (
    <View
      accessibilityLabel={etiqueta}
      style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: t.esp.sm }}
    >
      {opciones.map((x) => {
        const si = marcados.includes(x.clave);
        return (
          <View key={x.clave} style={{ width: '25%', paddingHorizontal: 4 }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={x.nombre}
              aria-checked={si}
              onPress={() => {
                hapticos.toque();
                alTocar(x.clave);
              }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                flexGrow: 1,
                alignItems: 'center',
                gap: 6,
                paddingVertical: 12,
                paddingHorizontal: 4,
                minHeight: 92,
                borderRadius: t.radio.lg,
                borderWidth: 2,
                borderColor: si ? t.c.primario : 'transparent',
                backgroundColor: pressed || hovered ? t.c.superficieAlt : t.c.superficie,
              })}
            >
              <FichaIcono nombre={x.icono} tamano={38} />
              <Texto rol="nota" alinear="center" lineas={2}>
                {corto(x.nombre)}
              </Texto>
              {si ? (
                <View style={{ position: 'absolute', top: 6, right: 6 }}>
                  <Icono nombre="check-circle" tamano={18} color={t.c.primario} />
                </View>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
