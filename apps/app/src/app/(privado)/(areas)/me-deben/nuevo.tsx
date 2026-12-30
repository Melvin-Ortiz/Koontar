// Anotar lo que te deben: un préstamo a una persona, o una cuenta que pagaste por varios.
import { aMensaje, leerEntrada } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { siEspera } from '@/lib/cola';
import { useAnotarMeDeben, usePersonas } from '@/features/me-deben/datos';
import { miParte, partesIguales, validarMeDeben, type Persona } from '@/features/me-deben/logica';
import { ICONO_TIPO, nombreConMoneda } from '@/features/patrimonio/logica';
import { useCategorias, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import {
  Avatar,
  Boton,
  BotonIcono,
  Campo,
  CampoFecha,
  Chips,
  Divisor,
  Fila,
  FilaInterruptor,
  MensajeError,
  Seccion,
  Segmentado,
  Texto,
  Etiqueta,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

const YA_ME_DEBIA = 'ya';

export default function NuevoMeDeben() {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, moneda, hoy } = useEspacio();
  const params = useLocalSearchParams<{
    modo?: string;
    monto?: string;
    cuenta?: string;
    categoria?: string;
    descripcion?: string;
  }>();
  const cuentas = useCuentas();
  const { personas: conocidas } = usePersonas();
  const anotar = useAnotarMeDeben();
  const [solicitud] = useState(nuevaSolicitud);
  const [dividir, setDividir] = useState(params.modo === 'dividir');
  const [total, setTotal] = useState(params.monto ?? '');
  const [cuentaId, setCuentaId] = useState<string | null>(params.cuenta || null);
  const [descripcion, setDescripcion] = useState(params.descripcion ?? '');
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [nombre, setNombre] = useState('');
  const [iguales, setIguales] = useState(true);
  const [fechaPago, setFechaPago] = useState('');
  const [categoria, setCategoria] = useState<string | null>(params.categoria || null);
  const categorias = useCategorias();
  const [verErrores, setVerErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mias = (cuentas.data ?? []).filter((c) =>
    ['efectivo', 'banco', 'ahorro', 'tarjeta'].includes(c.tipo),
  );
  const elegida = cuentaId ?? mias.find((c) => c.principal)?.id ?? mias[0]?.id ?? null;
  const cuenta = mias.find((c) => c.id === elegida);
  const enMoneda = cuenta?.moneda ?? moneda;
  // En un préstamo hay una sola persona: vale lo que esté escrito sin tocar "Agregar".
  const lista = dividir
    ? nombre.trim()
      ? [...personas, { nombre: nombre.trim(), monto: '' }]
      : personas
    : nombre.trim()
      ? [{ nombre: nombre.trim(), monto: total }]
      : [];
  const errores = validarMeDeben({ total, personas: lista, iguales, dividir, cuentaId: elegida });
  const err = verErrores ? errores : {};
  const leido = leerEntrada(total);
  const reparto = leido && lista.length ? partesIguales(leido, lista.length) : null;
  const mia = !leido || !dividir ? null : iguales ? reparto?.mia : miParte(leido, lista);

  const agregar = (n: string) => {
    const limpio = n.trim();
    if (!limpio || personas.some((p) => p.nombre.toLowerCase() === limpio.toLowerCase())) return;
    setPersonas((x) => [...x, { nombre: limpio, monto: '' }]);
    setNombre('');
  };

  const guardar = async () => {
    setVerErrores(true);
    if (Object.keys(errores).length > 0 || !leido) return hapticos.aviso();
    setError(null);
    try {
      const r = await anotar.mutateAsync({
        espacio_id: espacio.id,
        solicitud_id: solicitud,
        fecha: hoy,
        cuenta_id: elegida === YA_ME_DEBIA ? null : elegida,
        moneda: enMoneda,
        total: leido,
        mi_parte: dividir ? mia : null,
        categoria_id: dividir ? categoria : null,
        descripcion:
          descripcion.trim() || (dividir ? 'Cuenta dividida' : `Préstamo a ${lista[0]!.nombre}`),
        partes: lista.map((p) => ({
          persona: p.nombre,
          monto: !dividir ? leido : iguales ? reparto!.cada : leerEntrada(p.monto),
        })),
        ...(fechaPago ? { fecha_pago: fechaPago } : null),
      });
      hapticos.exito();
      emergente(
        `${lista.length === 1 ? `Anotado: ${lista[0]!.nombre} te debe` : 'Anotado lo que te deben'}${siEspera(r)}`,
      );
      router.replace('/me-deben' as never);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  const sugeridas = conocidas
    .map((c) => c.nombre)
    .filter((n, i, x) => x.indexOf(n) === i && !lista.some((p) => p.nombre === n))
    .slice(0, 8);

  return (
    <Pantalla
      ancho="formulario"
      pie={
        <View style={{ gap: t.esp.sm }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar"
            ancho
            tamano="lg"
            cargando={anotar.isPending}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      <Cabecera titulo="Me deben" volver />
      <Segmentado
        ancho
        etiqueta="Qué pasó"
        valor={dividir ? 'dividir' : 'preste'}
        alCambiar={(x) => {
          setDividir(x === 'dividir');
          if (x === 'dividir' && elegida === YA_ME_DEBIA) setCuentaId(null);
        }}
        opciones={[
          { valor: 'preste', etiqueta: 'Presté dinero' },
          { valor: 'dividir', etiqueta: 'Pagué por varios' },
        ]}
      />
      <Campo
        etiqueta={dividir ? 'Total de la cuenta' : 'Cuánto'}
        moneda={enMoneda}
        obligatorio
        guia={dividir ? GUIAS.totalCuenta : undefined}
        value={total}
        onChangeText={(x) => setTotal(x)}
        placeholder="0.00"
        error={err.monto}
      />

      <View style={{ gap: t.esp.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: t.esp.sm }}>
          <View style={{ flex: 1 }}>
            <Campo
              etiqueta={dividir ? 'Con quién' : 'A quién'}
              tipo="persona"
              guia={dividir ? GUIAS.conQuien : GUIAS.aQuien}
              value={nombre}
              onChangeText={setNombre}
              placeholder="Nombre"
              maxLength={40}
              onSubmitEditing={() => dividir && agregar(nombre)}
              error={err.personas}
            />
          </View>
          {dividir ? (
            <View>
              <Boton
                variante="secundario"
                tamano="lg"
                icono="plus"
                etiqueta="Agregar"
                deshabilitado={!nombre.trim()}
                alPresionar={() => agregar(nombre)}
              />
            </View>
          ) : null}
        </View>
        {sugeridas.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Texto rol="nota" tono="tenue">
              Ya anotadas
            </Texto>
            <Chips
              etiqueta="Personas que ya anotaste"
              opciones={sugeridas.map((n) => ({ valor: n, etiqueta: n }))}
              activos={[]}
              alCambiar={(n) => (dividir ? agregar(n) : setNombre(n))}
            />
          </View>
        ) : null}
      </View>

      {dividir && personas.length > 0 ? (
        <Seccion>
          <FilaInterruptor titulo="Partes iguales" valor={iguales} alCambiar={setIguales} />
          <Divisor />
          <Fila
            icono="user-circle"
            titulo="Tú"
            valor={mia ? textoMonto(mia, enMoneda) : undefined}
          />
          {lista.map((p, i) => (
            <View key={`${p.nombre}-${i}`}>
              <Divisor sangria={70} />
              <Fila
                inicio={<Avatar nombre={p.nombre} tamano={28} />}
                titulo={p.nombre}
                valor={
                  iguales ? (
                    reparto ? (
                      textoMonto(reparto.cada, enMoneda)
                    ) : undefined
                  ) : i < personas.length ? (
                    <View style={{ width: 128 }}>
                      <Campo
                        etiqueta={`Lo de ${p.nombre}`}
                        moneda={enMoneda}
                        value={p.monto}
                        placeholder="0.00"
                        onChangeText={(x) =>
                          setPersonas((l) => l.map((y, j) => (j === i ? { ...y, monto: x } : y)))
                        }
                      />
                    </View>
                  ) : undefined
                }
                fin={
                  i < personas.length ? (
                    <BotonIcono
                      icono="x"
                      etiqueta={`Quitar a ${p.nombre}`}
                      alPresionar={() => setPersonas((l) => l.filter((_, j) => j !== i))}
                    />
                  ) : undefined
                }
                finTocable
              />
            </View>
          ))}
        </Seccion>
      ) : null}
      {err.partes ? (
        <Texto rol="nota" tono="peligro">
          {err.partes}
        </Texto>
      ) : null}

      <View style={{ gap: t.esp.sm }}>
        <Texto rol="etiqueta" tono="suave">
          {dividir ? 'Pagaste con' : 'Salió de'}
        </Texto>
        <Chips
          etiqueta="Cuenta de donde salió"
          opciones={[
            ...mias.map((c) => ({
              valor: c.id,
              etiqueta: nombreConMoneda(c, moneda),
              icono: ICONO_TIPO[c.tipo] as NombreIcono,
            })),
            ...(dividir
              ? []
              : [{ valor: YA_ME_DEBIA, etiqueta: 'Ya me lo debía', icono: 'clock' as const }]),
          ]}
          activos={elegida ? [elegida] : []}
          alCambiar={setCuentaId}
        />
        {err.cuenta ? (
          <Texto rol="nota" tono="peligro">
            {err.cuenta}
          </Texto>
        ) : null}
      </View>

      {dividir ? (
        <View style={{ gap: t.esp.sm }}>
          <Etiqueta guia={GUIAS.tuParte}>Tu parte cuenta como</Etiqueta>
          <Chips
            etiqueta="Categoría de tu parte"
            opciones={(categorias.data ?? [])
              .filter((c) => c.tipo === 'gasto' && !c.archivada_en && !c.padre_id && !c.sistema)
              .map((c) => ({ valor: c.id, etiqueta: c.nombre, icono: c.icono as NombreIcono }))}
            activos={categoria ? [categoria] : []}
            alCambiar={(id) => setCategoria(categoria === id ? null : id)}
          />
        </View>
      ) : null}

      <Campo
        etiqueta="Por qué (opcional)"
        tipo="titulo"
        value={descripcion}
        onChangeText={setDescripcion}
        placeholder={dividir ? 'Cena del viernes' : 'Para el carro'}
        maxLength={80}
      />
      <CampoFecha
        etiqueta="Cuándo te paga (opcional)"
        guia={GUIAS.cuandoPaga}
        value={fechaPago}
        onChangeText={setFechaPago}
        min={hoy}
      />
    </Pantalla>
  );
}
