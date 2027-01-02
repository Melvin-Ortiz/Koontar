// Nueva cuenta: primero el tipo (con una explicación corta de cada uno) y luego sus datos.
// El saldo de hoy entra como movimiento de apertura; en una deuda se escribe lo que se
// debe, en positivo, y el servidor lo guarda en negativo.
import {
  aMensaje,
  comparar,
  convertir,
  leerEntrada,
  proporcion,
  restar,
  sumar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useCambio } from '@/features/ajustes/tasa';
import { CamposCuenta, SALDO } from '@/features/patrimonio/CamposCuenta';
import { useCrearCuenta } from '@/features/patrimonio/datos';
import {
  aCuerpoCuenta,
  esPasivo,
  formVacio,
  patrimonioNeto,
  TIPOS,
  validarCuenta,
  type FormCuenta,
} from '@/features/patrimonio/logica';
import { useIndicadores } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import type { TipoCuenta } from '@/lib/tipos';
import { AsiQueda } from '@/ui/AsiQueda';
import { Fila, Seccion, Tarjeta, Texto } from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { FichasIr, Puntos, type Punto } from '@/ui/fichas';
import {
  Apartado,
  Apartados,
  BotonLista,
  DosColumnas,
  PanelMonto,
  PieFormulario,
} from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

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
  const v = useVentana();
  const ind = useIndicadores();
  const { tasaDe } = useCambio();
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
      emergente(`${corto(f.nombre.trim())} se agregó a tus cuentas`);
      router.replace(`/cuenta/${id}`);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  const ir = (x: (typeof TIPOS)[number]) => ({
    icono: x.icono as NombreIcono,
    titulo: x.nombre,
    detalle: x.explicacion,
    alPresionar: () => elegir(x.tipo),
  });
  const tienes = TIPOS.filter((x) => !esPasivo(x.tipo)).map(ir);
  const debes = [
    ...TIPOS.filter((x) => esPasivo(x.tipo)).map(ir),
    {
      icono: 'users-three' as NombreIcono,
      titulo: 'Un SAN',
      detalle: 'Tu cuota y tu turno',
      alPresionar: () => router.push('/san/nuevo'),
    },
  ];

  if (!elegido || !info) {
    const traer = (
      <BotonLista
        icono="clipboard"
        etiqueta="¿Ya llevas tus cuentas en otro sitio?"
        valor="Traer todo lo que llevas"
        caja={v.grande}
        alPresionar={() => router.push('/traer')}
      />
    );
    const cabecera = (
      <Cabecera
        titulo="Nueva cuenta"
        subtitulo={v.amplia ? 'Elige qué es y te pedimos solo lo que hace falta' : undefined}
        volver
      />
    );
    if (v.grande)
      return (
        <Pantalla>
          {cabecera}
          <DosColumnas
            izquierda={
              <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
                <Apartados>
                  <Apartado titulo="Lo que tienes">
                    <Texto rol="apoyo" tono="suave">
                      Suma a tu patrimonio.
                    </Texto>
                    <FichasIr fichas={tienes} alto={138} />
                  </Apartado>
                </Apartados>
              </Tarjeta>
            }
            derecha={
              <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
                <Apartados>
                  <Apartado titulo="Lo que debes">
                    <Texto rol="apoyo" tono="suave">
                      Resta, y te ayudamos a salir de ello.
                    </Texto>
                    <FichasIr fichas={debes} alto={138} />
                  </Apartado>
                  {traer}
                </Apartados>
              </Tarjeta>
            }
          />
        </Pantalla>
      );
    return (
      <Pantalla ancho="formulario">
        {cabecera}
        {[
          { titulo: 'Lo que tienes', fichas: tienes },
          { titulo: 'Lo que debes', fichas: debes },
        ].map((g) => (
          <Seccion key={g.titulo} titulo={g.titulo}>
            {g.fichas.map((x) => (
              <Fila
                key={x.titulo}
                icono={x.icono}
                titulo={x.titulo}
                subtitulo={x.detalle}
                alPresionar={x.alPresionar}
              />
            ))}
          </Seccion>
        ))}
        <Seccion>{traer}</Seccion>
      </Pantalla>
    );
  }

  const pasivo = esPasivo(f.tipo);
  const saldo = leerEntrada(f.saldo);
  const limite = leerEntrada(f.limite);
  const d = (m: string) => textoMonto(m, f.moneda, { decimales: false });
  const uso = f.tipo === 'tarjeta' && saldo && limite ? proporcion(saldo, limite) : null;
  const efecto =
    uso !== null && limite
      ? comparar(saldo!, limite) > 0
        ? 'Debes más que tu límite. Revisa las dos cifras.'
        : `Usas el ${Math.round(uso * 100)} % de tu límite. Te quedan ${d(restar(limite, saldo!))}.`
      : f.tipo === 'bien'
        ? 'Un valor aproximado. Lo cambias cuando quieras.'
        : pasivo
          ? 'Como está hoy. Lo que ya pagaste no hace falta.'
          : 'Como está hoy. No cuenta como un ingreso.';

  // Cómo cambia el patrimonio, con la misma tasa con la que se va a guardar.
  const tasa = f.moneda === moneda ? '1' : (leerEntrada(f.tasaCambio) ?? tasaDe(f.moneda));
  const neto = ind.data ? patrimonioNeto(ind.data.activos, ind.data.pasivos) : null;
  const enBase = saldo && tasa ? convertir(saldo, tasa, '1') : null;
  const despues = neto && enBase ? (pasivo ? restar(neto, enBase) : sumar([neto, enBase])) : null;
  const patrimonio = neto ? (
    <Apartado titulo="Así cambia tu patrimonio">
      <AsiQueda
        cambios={[
          {
            icono: 'scales',
            nombre: 'Tu patrimonio',
            antes: textoMonto(neto, moneda, { decimales: false }),
            despues: despues ? textoMonto(despues, moneda, { decimales: false }) : null,
          },
        ]}
      />
    </Apartado>
  ) : null;
  const sinDatos = !['tarjeta', 'prestamo', 'otra_deuda', 'certificado'].includes(f.tipo);

  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={pasivo ? 8 : -3}
      titulo={SALDO[f.tipo].etiqueta}
      valor={f.saldo}
      conSigno={!pasivo && f.tipo !== 'bien'}
      alEscribir={(x) => cambiar({ saldo: x })}
      alEnviar={() => void guardar()}
      moneda={f.moneda}
      error={mostrarErrores ? errores.saldo : undefined}
      efecto={{ texto: efecto, alerta: uso !== null && uso > 1 }}
    />
  );
  const campos = (parte: 'basico' | 'detalle') => (
    <CamposCuenta
      f={f}
      cambiar={cambiar}
      errores={mostrarErrores ? errores : {}}
      monedaBase={moneda}
      creando
      completa={completa}
      parte={parte}
    />
  );
  const tipo = (caja: boolean) => (
    <BotonLista
      icono={info.icono as NombreIcono}
      etiqueta="Qué es"
      valor={info.nombre}
      detalle={v.amplia ? info.explicacion : undefined}
      caja={caja}
      alPresionar={() => setElegido(null)}
    />
  );
  const pie = (
    <PieFormulario
      titular={
        !f.nombre.trim()
          ? 'Ponle un nombre'
          : f.tipo === 'bien' && !saldo
            ? 'Escribe cuánto vale'
            : `${corto(f.nombre.trim())}${saldo ? `: ${pasivo ? 'debes ' : ''}${d(saldo)}` : ''}`
      }
      detalle={saldo ? `${info.nombre} en ${f.moneda}` : `${info.nombre}, sin monto todavía`}
      boton="Agregar cuenta"
      alGuardar={() => void guardar()}
      cargando={crear.isPending}
      error={error}
    />
  );
  const cabecera = (
    <Cabecera
      titulo="Nueva cuenta"
      subtitulo={v.amplia ? 'Cómo está hoy: desde aquí empieza a contar' : undefined}
      volver
    />
  );

  if (v.grande)
    return (
      <Pantalla pie={pie}>
        {cabecera}
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {monto(false)}
              <Apartados>
                {tipo(true)}
                {campos('basico')}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                {sinDatos ? patrimonio : campos('detalle')}
                {sinDatos ? campos('detalle') : patrimonio}
                {sinDatos ? (
                  <Apartado titulo="Lo que podrás hacer con ella">
                    <Puntos puntos={PARA_QUE[f.tipo] ?? PARA_QUE.banco!} />
                  </Apartado>
                ) : null}
              </Apartados>
            </Tarjeta>
          }
        />
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario" pie={pie}>
      {cabecera}
      {monto(true)}
      <Seccion>{tipo(false)}</Seccion>
      <Tarjeta>{campos('basico')}</Tarjeta>
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {campos('detalle')}
        {patrimonio}
      </Tarjeta>
    </Pantalla>
  );
}

const PARA_QUE: Partial<Record<TipoCuenta, readonly Punto[]>> = {
  banco: [
    {
      icono: 'receipt',
      titulo: 'Traer su estado de cuenta',
      texto: 'Subes el PDF o el Excel y se anota solo.',
    },
    {
      icono: 'repeat',
      titulo: 'Saber qué falta por pagar',
      texto: 'Con tus pagos de cada mes y lo que hay.',
    },
    {
      icono: 'scales',
      titulo: 'Comprobar que coincide',
      texto: 'Dices lo que hay de verdad y buscamos la diferencia.',
    },
  ],
  efectivo: [
    {
      icono: 'note-pencil',
      titulo: 'Anotar en segundos',
      texto: 'Escribes «200 de pasaje» y queda registrado.',
    },
    {
      icono: 'scales',
      titulo: 'Contar tu dinero',
      texto: 'Cuentas lo que tienes y ajustamos la diferencia.',
    },
  ],
  inversion: [
    {
      icono: 'chart-line-up',
      titulo: 'Seguir cuánto vale',
      texto: 'Anotas su valor de vez en cuando y ves cómo va.',
    },
    {
      icono: 'scales',
      titulo: 'Verla en tu patrimonio',
      texto: 'Sin mezclarla con lo que puedes gastar.',
    },
  ],
  bien: [
    {
      icono: 'house',
      titulo: 'Tenerlo en tu patrimonio',
      texto: 'Aparte de lo que puedes gastar.',
    },
    {
      icono: 'chart-line-up',
      titulo: 'Actualizar su valor',
      texto: 'Cuando lo tasen o cambie el mercado.',
    },
  ],
};
