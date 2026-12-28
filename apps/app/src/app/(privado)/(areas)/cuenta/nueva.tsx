// Nueva cuenta: primero el tipo (con una explicación corta de cada uno) y luego sus datos.
// El saldo de hoy entra como movimiento de apertura; en una deuda se escribe lo que se
// debe, en positivo, y el servidor lo guarda en negativo.
import { aMensaje } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CamposCuenta } from '@/features/patrimonio/CamposCuenta';
import { useCrearCuenta } from '@/features/patrimonio/datos';
import {
  aCuerpoCuenta,
  formVacio,
  TIPOS,
  validarCuenta,
  type FormCuenta,
} from '@/features/patrimonio/logica';
import { useEspacio } from '@/lib/espacio';
import type { TipoCuenta } from '@/lib/tipos';
import { Boton, Enlace, Fila, MensajeError, Seccion, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
import { useTema } from '@/ui/tema';

const TIPOS_VALIDOS = new Set<string>(TIPOS.map((x) => x.tipo));

export default function NuevaCuenta() {
  const t = useTema();
  const emergente = useEmergente();
  const { espacio, moneda, completa, hoy } = useEspacio();
  const params = useLocalSearchParams<{ tipo?: string }>();
  const inicial =
    params.tipo && TIPOS_VALIDOS.has(params.tipo) ? (params.tipo as TipoCuenta) : null;
  const [elegido, setElegido] = useState<TipoCuenta | null>(inicial);
  const [f, setF] = useState<FormCuenta>(formVacio(inicial ?? 'banco', moneda));
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const crear = useCrearCuenta();
  const cambiar = (c: Partial<FormCuenta>) => setF((x) => ({ ...x, ...c }));

  const elegir = (tipo: TipoCuenta) => {
    setElegido(tipo);
    setMostrarErrores(false);
    setError(null);
    setF((x) => ({ ...formVacio(tipo, x.moneda), nombre: x.nombre }));
  };

  const errores = validarCuenta(f, { creando: true, monedaBase: moneda, hoy });
  const listo = Object.keys(errores).length === 0;
  const info = TIPOS.find((x) => x.tipo === elegido);

  async function guardar() {
    setMostrarErrores(true);
    if (!listo || !elegido) {
      hapticos.aviso();
      return;
    }
    setError(null);
    try {
      const id = await crear.mutateAsync(aCuerpoCuenta(f, espacio.id, moneda));
      hapticos.exito();
      emergente(`${f.nombre.trim()} se agregó a tus cuentas`);
      router.replace(`/cuenta/${id}`);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  return (
    <Pantalla
      ancho="formulario"
      pie={
        elegido ? (
          <View style={{ gap: t.esp.sm }}>
            <MensajeError>{error}</MensajeError>
            <Boton
              etiqueta="Agregar cuenta"
              ancho
              tamano="lg"
              cargando={crear.isPending}
              alPresionar={() => void guardar()}
            />
          </View>
        ) : undefined
      }
    >
      <Cabecera
        titulo="Nueva cuenta"
        subtitulo={elegido ? info?.nombre : '¿Qué quieres agregar?'}
        volver
      />

      {elegido && info ? (
        <Seccion>
          <Fila
            icono={info.icono}
            titulo={info.nombre}
            subtitulo={info.explicacion}
            fin={<Enlace etiqueta="Cambiar" alPresionar={() => setElegido(null)} />}
            flecha={false}
          />
        </Seccion>
      ) : (
        <>
          <Seccion titulo="Lo que tienes">
            {TIPOS.filter((x) =>
              ['efectivo', 'banco', 'ahorro', 'certificado', 'inversion', 'bien'].includes(x.tipo),
            ).map((x) => (
              <Fila
                key={x.tipo}
                icono={x.icono}
                titulo={x.nombre}
                subtitulo={x.explicacion}
                alPresionar={() => elegir(x.tipo)}
              />
            ))}
          </Seccion>
          <Seccion titulo="Lo que debes">
            {TIPOS.filter((x) => ['tarjeta', 'prestamo', 'otra_deuda'].includes(x.tipo)).map(
              (x) => (
                <Fila
                  key={x.tipo}
                  icono={x.icono}
                  titulo={x.nombre}
                  subtitulo={x.explicacion}
                  alPresionar={() => elegir(x.tipo)}
                />
              ),
            )}
          </Seccion>
          <Texto rol="nota" tono="tenue">
            Un SAN se agrega desde Plan, porque lleva sus turnos y participantes.
          </Texto>
        </>
      )}

      {elegido ? (
        <CamposCuenta
          f={f}
          cambiar={cambiar}
          errores={mostrarErrores ? errores : {}}
          monedaBase={moneda}
          creando
          completa={completa}
        />
      ) : null}
    </Pantalla>
  );
}
