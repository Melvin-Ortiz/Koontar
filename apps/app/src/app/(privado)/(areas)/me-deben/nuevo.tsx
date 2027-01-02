// Anotar lo que te deben: un préstamo a una persona, o una cuenta que pagaste por varios.
import { aMensaje, fechas, leerEntrada, multiplicar, restar, sumar } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useRecientes } from '@/features/historia/recientes';
import { siEspera } from '@/lib/cola';
import { useAnotarMeDeben, usePersonas } from '@/features/me-deben/datos';
import {
  cuandoPaga,
  fraseMeDeben,
  miParte,
  partesIguales,
  validarMeDeben,
  type CuandoPaga,
  type Persona,
} from '@/features/me-deben/logica';
import { corto, LARGO_NOMBRE, sinTildes } from '@/lib/nombres';
import { AsiQueda } from '@/ui/AsiQueda';
import { Personas, TiraPersonas } from '@/features/me-deben/Personas';
import { Repartida } from '@/features/me-deben/Repartida';
import { ElegirCuenta, saldoDe } from '@/features/patrimonio/ElegirCuenta';
import { useCategorias, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { nuevaSolicitud } from '@/lib/ids';
import {
  Boton,
  Campo,
  CampoFecha,
  Divisor,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import {
  Apartado,
  Apartados,
  DosColumnas,
  FilaElegir,
  PanelMonto,
  PieFormulario,
} from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import type { NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const YA_ME_DEBIA = 'ya';

export default function NuevoMeDeben() {
  const t = useTema();
  const v = useVentana();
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
  const [cuando, setCuando] = useState<CuandoPaga>('sin');
  const [categoria, setCategoria] = useState<string | null>(params.categoria || null);
  const categorias = useCategorias();
  const { ordenar } = useRecientes();
  const [verErrores, setVerErrores] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mias = ordenar(
    (cuentas.data ?? []).filter((c) => ['efectivo', 'banco', 'ahorro', 'tarjeta'].includes(c.tipo)),
    'sale',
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
        `${lista.length === 1 ? `Anotado: ${corto(lista[0]!.nombre)} te debe` : 'Anotado lo que te deben'}${siEspera(r)}`,
      );
      router.replace('/me-deben' as never);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  };

  // ---------------------------------------------------------------- las piezas

  const otros =
    dividir && leido && lista.length > 0
      ? iguales
        ? textoMonto(multiplicar(reparto!.cada, String(lista.length)), enMoneda)
        : mia && lista.every((p) => leerEntrada(p.monto))
          ? textoMonto(restar(leido, mia), enMoneda)
          : null
      : null;
  const conocida = (n: string) =>
    conocidas.find((c) => c.nombre.toLowerCase() === n.trim().toLowerCase());
  const yaDebe = !dividir && lista[0] ? conocida(lista[0].nombre) : undefined;
  const nuevaDeuda =
    yaDebe && yaDebe.moneda === enMoneda && leido ? sumar([yaDebe.saldo, leido]) : null;
  const efecto = dividir
    ? otros && mia
      ? `Te devuelven ${otros}. A ti te tocan ${textoMonto(mia, enMoneda)}.`
      : 'Elige quiénes estaban y te decimos cuánto le toca a cada uno.'
    : nuevaDeuda
      ? `${corto(yaDebe!.nombre)} te deberá ${textoMonto(nuevaDeuda, enMoneda)} en total.`
      : cuenta && leido
        ? `${corto(cuenta.nombre)} queda en ${textoMonto(restar(cuenta.saldo, leido), enMoneda)}.`
        : 'Baja de tu cuenta y queda como dinero que te deben.';

  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={dividir ? 8 : -10}
      titulo={dividir ? 'Total de la cuenta' : 'Cuánto prestaste'}
      valor={total}
      alEscribir={setTotal}
      alEnviar={() => void guardar()}
      moneda={enMoneda}
      error={err.monto}
      efecto={{ texto: efecto }}
    />
  );

  const marcadas = dividir ? personas.map((p) => p.nombre) : nombre.trim() ? [nombre.trim()] : [];
  const marcar = (n: string) => {
    if (!dividir) setNombre(nombre === n ? '' : n);
    else if (personas.some((p) => p.nombre === n))
      setPersonas((l) => l.filter((p) => p.nombre !== n));
    else agregar(n);
  };
  // Con muchas personas salen las últimas, y al escribir, las que se llaman así.
  const todas = ordenar(conocidas).filter(
    (c, i, x) => x.findIndex((y) => y.nombre === c.nombre) === i,
  );
  const exacta = todas.find((c) => c.nombre === nombre);
  const parecidas =
    todas.length > 8 && nombre.trim() && !exacta
      ? todas.filter((c) => sinTildes(c.nombre).includes(sinTildes(nombre.trim())))
      : [];
  const aLaVista = parecidas.length > 0 ? parecidas : todas;
  const conDetalle = (
    exacta && aLaVista.indexOf(exacta) >= 8 ? [exacta, ...aLaVista.slice(0, 7)] : aLaVista
  )
    .slice(0, 8)
    .map((c) => ({ nombre: c.nombre, detalle: saldoDe(c) }));
  const gente = [
    ...conDetalle,
    ...personas
      .filter((p) => !conDetalle.some((c) => c.nombre === p.nombre))
      .map((p) => {
        const c = todas.find((y) => y.nombre === p.nombre);
        return { nombre: p.nombre, detalle: c ? saldoDe(c) : 'Persona nueva' };
      }),
  ];
  const escrita = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: t.esp.sm }}>
      <View style={{ flex: 1 }}>
        <Campo
          etiqueta={gente.length > 0 ? 'Otra persona' : 'Nombre'}
          tipo="persona"
          value={!dividir && conDetalle.some((c) => c.nombre === nombre) ? '' : nombre}
          onChangeText={setNombre}
          placeholder="Escribe su nombre"
          maxLength={LARGO_NOMBRE}
          onSubmitEditing={() => dividir && agregar(nombre)}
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
  );
  const quienes = (
    <Apartado
      titulo={dividir ? '¿Quiénes estaban contigo?' : '¿A quién?'}
      guia={dividir ? GUIAS.conQuien : GUIAS.aQuien}
      error={err.personas}
    >
      {gente.length === 0 ? null : v.amplia ? (
        <Personas
          etiqueta={dividir ? 'Quiénes estaban' : 'A quién le prestaste'}
          gente={gente}
          marcadas={marcadas}
          alMarcar={marcar}
          varias={dividir}
        />
      ) : (
        <TiraPersonas
          etiqueta={dividir ? 'Quiénes estaban' : 'A quién le prestaste'}
          gente={gente}
          marcadas={marcadas}
          alMarcar={marcar}
          varias={dividir}
        />
      )}
      {escrita}
    </Apartado>
  );

  const repartida = (
    <Apartado
      titulo="Cómo se reparte"
      error={err.partes}
      fin={
        <Segmentado
          etiqueta="Cómo se reparte"
          ancho={!v.amplia}
          valor={iguales ? 'iguales' : 'distintas'}
          alCambiar={(x) => setIguales(x === 'iguales')}
          opciones={[
            { valor: 'iguales', etiqueta: 'Partes iguales' },
            { valor: 'distintas', etiqueta: 'A cada quien lo suyo' },
          ]}
        />
      }
    >
      <Repartida
        total={leido}
        mia={mia ?? null}
        partes={lista.map((p) => ({
          nombre: p.nombre,
          monto: iguales ? (reparto?.cada ?? null) : leerEntrada(p.monto),
          escrito: p.monto,
        }))}
        iguales={iguales}
        moneda={enMoneda}
        alEscribir={(i, x) =>
          setPersonas((l) => l.map((y, j) => (j === i ? { ...y, monto: x } : y)))
        }
        alQuitar={(i) => setPersonas((l) => l.filter((_, j) => j !== i))}
        firmes={personas.length}
      />
    </Apartado>
  );

  const quien = lista[0]?.nombre ?? 'Esa persona';
  const debia = yaDebe && yaDebe.moneda === enMoneda ? yaDebe.saldo : '0.00';
  const asiQueda = (
    <Apartado titulo="Así queda">
      <AsiQueda
        cambios={[
          {
            icono: 'hand-coins',
            nombre: `${quien} te debe`,
            antes: textoMonto(debia, enMoneda),
            despues: leido ? textoMonto(sumar([debia, leido]), enMoneda) : null,
          },
          ...(elegida !== YA_ME_DEBIA && cuenta
            ? [
                {
                  icono: 'wallet' as const,
                  nombre: cuenta.nombre,
                  antes: textoMonto(cuenta.saldo, enMoneda),
                  despues: leido ? textoMonto(restar(cuenta.saldo, leido), enMoneda) : null,
                },
              ]
            : []),
        ]}
        nota={
          elegida === YA_ME_DEBIA
            ? 'Se anota sin tocar tus cuentas.'
            : 'No es un gasto: cambia de sitio y vuelve cuando te paguen.'
        }
      />
    </Apartado>
  );

  const extraCuenta = dividir
    ? []
    : [
        {
          valor: YA_ME_DEBIA,
          titulo: 'Ya me lo debía',
          detalle: 'No sale de ninguna cuenta',
          icono: 'clock' as const,
        },
      ];
  const pagasteCon = (fila: boolean) => (
    <ElegirCuenta
      etiqueta={dividir ? 'Pagaste con' : 'Salió de'}
      cuentas={mias}
      elegida={elegida}
      alElegir={setCuentaId}
      monedaBase={moneda}
      extra={extraCuenta}
      fila={fila}
      porPagina={4}
    />
  );
  const tuParte = (caja: boolean) => (
    <FilaElegir
      caja={caja}
      etiqueta="Tu parte cuenta como"
      vacio="Sin categoría"
      icono="tag"
      columnas={2}
      opciones={ordenar(categorias.data ?? [])
        .filter((c) => c.tipo === 'gasto' && !c.archivada_en && !c.padre_id && !c.sistema)
        .map((c) => ({ valor: c.id, titulo: c.nombre, icono: c.icono as NombreIcono }))}
      valor={categoria}
      alElegir={(id) => setCategoria(categoria === id ? null : id)}
    />
  );
  const porQue = (
    <Campo
      etiqueta="Por qué (opcional)"
      tipo="titulo"
      value={descripcion}
      onChangeText={setDescripcion}
      placeholder={dividir ? 'Cena del viernes' : 'Para el carro'}
      maxLength={80}
    />
  );
  const elegirCuando = (x: CuandoPaga) => {
    setCuando(x);
    setFechaPago(cuandoPaga(x, hoy) ?? (x === 'otra' ? fechaPago : ''));
  };
  const cuandoTePaga = (
    <Apartado titulo="¿Cuándo te pagan?" guia={GUIAS.cuandoPaga} opcional>
      <Segmentado
        etiqueta="Cuándo te pagan"
        ancho
        valor={cuando}
        alCambiar={elegirCuando}
        opciones={[
          { valor: 'sin', etiqueta: 'Sin fecha' },
          { valor: 'semana', etiqueta: 'En 7 días' },
          { valor: 'mes', etiqueta: 'Fin de mes' },
          { valor: 'otra', etiqueta: 'Otra' },
        ]}
      />
      {cuando === 'otra' ? (
        <CampoFecha etiqueta="Fecha" value={fechaPago} onChangeText={setFechaPago} min={hoy} />
      ) : (
        <Texto rol="nota" tono="tenue">
          {fechaPago
            ? `Te avisamos el ${fechas.larga(fechaPago)}.`
            : 'Con una fecha, te avisamos para que no se te pase.'}
        </Texto>
      )}
    </Apartado>
  );

  const modo = (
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
  );
  const frase = fraseMeDeben({
    dividir,
    total: leido ? textoMonto(leido, enMoneda) : null,
    otros,
    personas: lista.map((p) => p.nombre),
    cuenta: elegida === YA_ME_DEBIA ? null : (cuenta?.nombre ?? null),
  });
  const pie = (
    <PieFormulario
      {...frase}
      boton="Guardar"
      alGuardar={() => void guardar()}
      cargando={anotar.isPending}
      error={error}
    />
  );
  const cabecera = (
    <Cabecera
      titulo="Me deben"
      subtitulo={
        v.amplia
          ? dividir
            ? 'Pagaste tú y los demás te devuelven su parte'
            : 'Alguien te debe dinero'
          : undefined
      }
      volver
    />
  );

  // ---------------------------------------------------------------- en PC: la cuenta y el reparto

  if (v.grande)
    return (
      <Pantalla pie={pie}>
        <DosColumnas centradas izquierda={cabecera} derecha={modo} />
        <DosColumnas
          izquierda={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              {monto(false)}
              <Apartados>
                {quienes}
                <Apartado titulo={dividir ? 'Pagaste con' : 'Salió de'} error={err.cuenta}>
                  {pagasteCon(false)}
                </Apartado>
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                {dividir ? repartida : asiQueda}
                {cuandoTePaga}
                <View style={{ gap: t.esp.lg }}>
                  {porQue}
                  {dividir ? tuParte(true) : null}
                </View>
              </Apartados>
            </Tarjeta>
          }
        />
      </Pantalla>
    );

  // ------------------------------ en el teléfono: primero cuánto y quiénes; lo demás, en renglones

  return (
    <Pantalla ancho="formulario" pie={pie}>
      {cabecera}
      {modo}
      {monto(true)}
      <Tarjeta estilo={{ gap: t.esp.lg }}>{quienes}</Tarjeta>
      {dividir ? (
        lista.length > 0 ? (
          <Tarjeta>{repartida}</Tarjeta>
        ) : null
      ) : lista.length > 0 && leido ? (
        <Tarjeta>{asiQueda}</Tarjeta>
      ) : null}
      <Seccion>
        {pagasteCon(true)}
        {dividir ? (
          <>
            <Divisor sangria={50} />
            {tuParte(false)}
          </>
        ) : null}
      </Seccion>
      {err.cuenta ? (
        <Texto rol="nota" tono="peligro">
          {err.cuenta}
        </Texto>
      ) : null}
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {cuandoTePaga}
        {porQue}
      </Tarjeta>
    </Pantalla>
  );
}
