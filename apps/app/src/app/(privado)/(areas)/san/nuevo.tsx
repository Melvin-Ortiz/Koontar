// Anotar un SAN: nombre, cuota, cada cuánto, cuántos participantes y tu turno. Muestra el
// calendario de rondas (calendarioSan) antes de guardarlo.
import { aMensaje, calendarioSan, fechas, leerEntrada, multiplicar } from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { corto, LARGO_NOMBRE } from '@/lib/nombres';
import { rpc } from '@/lib/supabase';
import {
  Boton,
  Campo,
  CampoFecha,
  Enlace,
  Etiqueta,
  FilaInterruptor,
  Seccion,
  Segmentado,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { Apartado, Apartados, DosColumnas, PanelMonto, PieFormulario } from '@/ui/formulario';
import { hapticos } from '@/ui/hapticos';
import { ListaPaginas } from '@/ui/paginas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

import {
  cuerpoSan,
  montoOrganizador,
  montoTurno,
  pasadoSan,
  turnosANombrar,
  validarSan,
  type FormularioSan,
  type FrecuenciaSan,
  inicioSan,
} from '@/features/plan/logica';
import { TurnosSan } from '@/features/plan/TurnosSan';
import { fechaLarga } from '@/features/plan/ui';

export default function NuevoSan() {
  const t = useTema();
  const v = useVentana();
  const emergente = useEmergente();
  const { espacio, hoy, moneda } = useEspacio();
  const params = useLocalSearchParams<{ empezado?: string }>();
  const [f, setF] = useState<FormularioSan>({
    nombre: '',
    cuota: '',
    frecuencia: 'quincenal',
    fechaInicio: hoy,
    participantes: 10,
    miTurno: null,
    organizo: false,
    extra: null,
    nombres: [],
    empezado: params.empezado ? { van: '', proxima: fechas.sumarPeriodo(hoy, 'quincenal') } : null,
    pagadas: null,
    recibido: true,
    cobrada: true,
  });
  const [otraFecha, setOtraFecha] = useState(false);
  const [conNombres, setConNombres] = useState(false);
  const [intento, setIntento] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cambiar = (c: Partial<FormularioSan>) => setF((x) => ({ ...x, ...c }));

  const errores = validarSan(f, hoy);
  const err = intento ? errores : {};
  const cuota = leerEntrada(f.cuota);
  const inicio = inicioSan(f);
  const fechaOk = fechas.esFecha(inicio);
  const antes = pasadoSan(f, hoy);
  const yaRecibio = antes.meToco && f.recibido;
  const rondas =
    fechaOk && f.participantes >= 2 && f.participantes <= 60
      ? calendarioSan(inicio, f.frecuencia, f.participantes, f.extra)
      : [];
  const recibe = cuota ? montoTurno(cuota, f.participantes) : null;
  const miRonda = f.miTurno ? rondas.find((r) => r.recibe === f.miTurno) : undefined;
  // Los nombres salen de uno en uno: al escribir uno aparece el siguiente.
  const turnosConNombre = turnosANombrar(f);
  const crear = useAccion(() => rpc<string>('crear_san', { p: cuerpoSan(f, espacio.id, hoy) }));

  async function guardar() {
    setIntento(true);
    if (Object.keys(errores).length > 0) {
      hapticos.aviso();
      return;
    }
    setError(null);
    try {
      const id = await crear.mutateAsync(undefined);
      hapticos.exito();
      emergente(`SAN "${corto(f.nombre.trim())}" anotado`);
      router.replace(`/san/${id}`);
    } catch (e) {
      setError(aMensaje(e));
      hapticos.aviso();
    }
  }

  function cambiarParticipantes(n: number) {
    const p = Math.max(2, Math.min(60, n));
    cambiar({ participantes: p, miTurno: f.miTurno && f.miTurno > p ? null : f.miTurno });
  }

  const dinero = (m: string) => textoMonto(m, moneda, { decimales: false });
  // La mía no me la pago yo si soy quien organiza.
  const misCuotas = rondas.length - (f.extra && f.organizo ? 1 : 0);
  const extra =
    !f.extra || !cuota
      ? null
      : f.organizo
        ? `Por organizar cobras ${dinero(montoOrganizador(cuota, f.participantes, f.miTurno))}.`
        : `Entrar te cuesta ${dinero(cuota)}: una cuota es para quien organiza.`;
  const duracion = `${rondas.length} ${
    f.frecuencia === 'semanal' ? 'semanas' : f.frecuencia === 'quincenal' ? 'quincenas' : 'meses'
  }`;

  const monto = (suelto: boolean) => (
    <PanelMonto
      suelto={suelto}
      alto={v.grande ? 236 : undefined}
      giro={5}
      titulo="Cuánto es cada cuota"
      valor={f.cuota}
      alEscribir={(x) => cambiar({ cuota: x })}
      alEnviar={() => void guardar()}
      moneda={moneda}
      error={err.cuota}
      efecto={{
        texto: recibe
          ? `Al que le toca recibe ${dinero(recibe)}.`
          : 'Lo que pone cada quien en cada ronda.',
      }}
    />
  );
  const nombre = (
    <Campo
      etiqueta="Nombre del SAN"
      tipo="titulo"
      obligatorio
      guia={GUIAS.san}
      value={f.nombre}
      onChangeText={(x) => cambiar({ nombre: x })}
      maxLength={LARGO_NOMBRE}
      placeholder="SAN de la oficina"
      error={err.nombre}
    />
  );
  const cuantos = (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto rol="subtitulo">Participantes</Texto>
          <Texto rol="nota" tono={err.participantes ? 'peligro' : 'suave'}>
            {err.participantes ?? `El SAN dura ${duracion}.`}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: v.amplia ? t.esp.md : 4 }}>
          <Boton
            variante="secundario"
            etiqueta="−"
            etiquetaAccesible="Un participante menos"
            deshabilitado={f.participantes <= 2}
            alPresionar={() => cambiarParticipantes(f.participantes - 1)}
          />
          <View
            style={{ minWidth: 44, alignItems: 'center' }}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${f.participantes} participantes`}
          >
            <Texto rol="cifraGrande">{f.participantes}</Texto>
          </View>
          <Boton
            variante="secundario"
            etiqueta="+"
            etiquetaAccesible="Un participante más"
            deshabilitado={f.participantes >= 60}
            alPresionar={() => cambiarParticipantes(f.participantes + 1)}
          />
        </View>
      </View>
    </View>
  );
  const ritmo = (
    <Apartado titulo="¿Cada cuánto se paga?">
      <Segmentado<FrecuenciaSan>
        etiqueta="Frecuencia del SAN"
        ancho
        valor={f.frecuencia}
        alCambiar={(x) =>
          cambiar({
            frecuencia: x,
            // La próxima ronda sugerida sigue a la frecuencia, si nadie la ha tocado.
            ...(f.empezado?.proxima === fechas.sumarPeriodo(hoy, f.frecuencia)
              ? { empezado: { ...f.empezado, proxima: fechas.sumarPeriodo(hoy, x) } }
              : null),
          })
        }
        opciones={[
          { valor: 'semanal', etiqueta: 'Semanal' },
          { valor: 'quincenal', etiqueta: 'Quincenal' },
          { valor: 'mensual', etiqueta: 'Mensual' },
        ]}
      />
    </Apartado>
  );
  const empieza = (
    <Apartado titulo="¿Cuándo empieza?" guia={GUIAS.sanEmpieza}>
      <Segmentado<'hoy' | 'otra' | 'antes'>
        ancho
        etiqueta="Cuándo empieza el SAN"
        opciones={[
          { valor: 'hoy', etiqueta: 'Hoy' },
          {
            valor: 'otra',
            etiqueta: otraFecha && fechaOk ? fechas.corta(f.fechaInicio, hoy) : 'Otra fecha',
          },
          { valor: 'antes', etiqueta: 'Ya empezó' },
        ]}
        valor={f.empezado ? 'antes' : otraFecha ? 'otra' : 'hoy'}
        alCambiar={(x) => {
          setOtraFecha(x === 'otra');
          cambiar({
            empezado:
              x === 'antes'
                ? (f.empezado ?? { van: '', proxima: fechas.sumarPeriodo(hoy, f.frecuencia) })
                : null,
            ...(x === 'hoy' ? { fechaInicio: hoy } : null),
          });
        }}
      />
      {otraFecha ? (
        <CampoFecha
          etiqueta="Fecha"
          value={f.fechaInicio}
          onChangeText={(x) => cambiar({ fechaInicio: x })}
          error={err.fechaInicio}
        />
      ) : null}
      {f.empezado ? (
        <View style={{ flexDirection: v.amplia ? 'row' : 'column', gap: t.esp.lg }}>
          <View style={{ flex: v.amplia ? 1 : undefined }}>
            <Campo
              etiqueta="Rondas que ya pasaron"
              tipo="entero"
              maximo={60}
              maxLength={2}
              obligatorio
              value={f.empezado.van}
              onChangeText={(x) => cambiar({ empezado: { ...f.empezado!, van: x } })}
              placeholder="4"
              error={err.van}
            />
          </View>
          <View style={{ flex: v.amplia ? 1 : undefined }}>
            <CampoFecha
              etiqueta="Próxima ronda"
              value={f.empezado.proxima}
              onChangeText={(x) => cambiar({ empezado: { ...f.empezado!, proxima: x } })}
              min={hoy}
              error={err.proxima}
            />
          </View>
        </View>
      ) : null}
      {fechaOk && !f.empezado && inicio !== f.fechaInicio.trim() ? (
        <Texto rol="nota" tono="tenue">
          {`La primera ronda queda el ${fechas.larga(inicio)}.`}
        </Texto>
      ) : null}
    </Apartado>
  );
  const turno = (
    <Apartado error={err.miTurno}>
      <TurnosSan
        titulo={
          <Etiqueta apartado guia={GUIAS.turno}>
            {v.amplia ? '¿Cuál es tu turno?' : 'Tu turno'}
          </Etiqueta>
        }
        rondas={rondas}
        mio={f.miTurno}
        pasadas={antes.van}
        organizo={f.organizo}
        hoy={hoy}
        alElegir={(n) => cambiar({ miTurno: f.organizo && f.miTurno === n ? null : n })}
      />
      <Texto rol="apoyo" tono={miRonda ? 'normal' : 'suave'}>
        {miRonda
          ? `${yaRecibio ? 'Recibiste' : 'Recibes'}${recibe ? ` ${dinero(recibe)}` : ''} el ${fechaLarga(miRonda.fecha)}.`
          : f.organizo
            ? 'Si solo lo organizas, no elijas ninguno.'
            : 'Toca la ronda en que recibes.'}
      </Texto>
    </Apartado>
  );
  const organizador = (
    <Apartado titulo="Quién lo organiza">
      <View style={{ borderRadius: t.radio.md, backgroundColor: t.c.fondo, overflow: 'hidden' }}>
        <FilaInterruptor
          icono="clipboard"
          titulo="Yo lo organizo"
          subtitulo="Marcas los pagos de los demás."
          guia={GUIAS.organizo}
          valor={f.organizo}
          alCambiar={(x) => cambiar({ organizo: x })}
        />
      </View>
      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.rondaExtra}>
          {f.organizo
            ? '¿Te quedas una ronda por organizar?'
            : '¿El organizador se queda una ronda?'}
        </Etiqueta>
        <Segmentado<'no' | 'primera' | 'ultima'>
          etiqueta="Ronda del organizador"
          ancho
          valor={f.extra ?? 'no'}
          alCambiar={(x) => cambiar({ extra: x === 'no' ? null : x })}
          opciones={[
            { valor: 'no', etiqueta: 'No' },
            { valor: 'primera', etiqueta: 'La primera' },
            { valor: 'ultima', etiqueta: 'La última' },
          ]}
        />
        {extra ? (
          <Texto rol="nota" tono="suave">
            {extra}
          </Texto>
        ) : null}
      </View>
    </Apartado>
  );
  const yaPaso =
    antes.van > 0 && (antes.mias > 0 || antes.organizadorCobro) ? (
      <Seccion titulo="Lo que ya pasó" pie="Queda anotado sin mover el dinero que tienes hoy.">
        {antes.mias > 0 ? (
          <FilaInterruptor
            icono="check-circle"
            titulo="Estoy al día"
            subtitulo={`Pagué ${antes.mias === 1 ? 'mi cuota' : `mis ${antes.mias} cuotas`}.`}
            valor={f.pagadas === null}
            alCambiar={(x) => cambiar({ pagadas: x ? null : '' })}
          />
        ) : null}
        {antes.mias > 0 && f.pagadas !== null ? (
          <View style={{ paddingHorizontal: t.esp.lg, paddingBottom: t.esp.md }}>
            <Campo
              etiqueta="Cuotas que ya pagaste"
              tipo="entero"
              maximo={antes.mias}
              maxLength={2}
              value={f.pagadas}
              onChangeText={(x) => cambiar({ pagadas: x })}
              placeholder="0"
            />
          </View>
        ) : null}
        {antes.meToco ? (
          <FilaInterruptor
            icono="hand-coins"
            titulo="Ya recibí mi turno"
            valor={f.recibido}
            alCambiar={(x) => cambiar({ recibido: x })}
          />
        ) : null}
        {antes.organizadorCobro ? (
          <FilaInterruptor
            icono="clipboard"
            titulo="Ya cobré mi ronda"
            subtitulo="La que te quedas por organizar."
            valor={f.cobrada}
            alCambiar={(x) => cambiar({ cobrada: x })}
          />
        ) : null}
      </Seccion>
    ) : null;
  const gente = conNombres ? (
    <Apartado titulo="Nombres de los participantes" opcional>
      <ListaPaginas
        que="turnos"
        items={turnosConNombre}
        porPagina={v.amplia ? 6 : 3}
        enCaja={false}
        estilo={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.esp.md }}
        pintar={(n) => (
          <View key={n} style={{ width: v.amplia ? '48%' : '100%' }}>
            <Campo
              tipo="persona"
              etiqueta={`Turno ${n}`}
              value={f.nombres[n - 1] ?? ''}
              maxLength={LARGO_NOMBRE}
              onChangeText={(x) => {
                const nombres = [...f.nombres];
                while (nombres.length < n) nombres.push('');
                nombres[n - 1] = x;
                cambiar({ nombres });
              }}
            />
          </View>
        )}
      />
    </Apartado>
  ) : (
    <Enlace
      etiqueta="Anotar los nombres de los participantes"
      icono="caret-down"
      alPresionar={() => setConNombres(true)}
    />
  );
  const pie = (
    <PieFormulario
      titular={
        !cuota
          ? 'Escribe cuánto es cada cuota'
          : !f.nombre.trim()
            ? 'Ponle un nombre'
            : !f.miTurno && !f.organizo
              ? 'Elige tu turno'
              : f.miTurno
                ? antes.van > 0
                  ? `Te quedan ${misCuotas - antes.pagadas} cuotas de ${dinero(cuota)}`
                  : `Pagas ${misCuotas} cuotas de ${dinero(cuota)}`
                : `Organizas ${rondas.length} rondas`
      }
      detalle={
        miRonda && recibe
          ? `${yaRecibio ? 'Recibiste' : 'Recibes'} ${dinero(recibe)} el ${fechaLarga(miRonda.fecha)}`
          : recibe
            ? `En total se mueven ${dinero(multiplicar(recibe, String(f.participantes)))}`
            : `${f.participantes} participantes, ${duracion}`
      }
      boton="Guardar SAN"
      alGuardar={() => void guardar()}
      cargando={crear.isPending}
      error={error}
    />
  );
  const cabecera = (
    <Cabecera
      titulo="Nuevo SAN"
      subtitulo={v.amplia ? 'Cuándo pagas y cuándo te toca, con sus fechas' : undefined}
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
                {nombre}
                {ritmo}
                {empieza}
                {cuantos}
              </Apartados>
            </Tarjeta>
          }
          derecha={
            <Tarjeta relleno={false} estilo={{ flexGrow: 1 }}>
              <Apartados>
                {turno}
                {organizador}
                {gente}
              </Apartados>
            </Tarjeta>
          }
        />
        {yaPaso}
      </Pantalla>
    );

  return (
    <Pantalla ancho="formulario" pie={pie}>
      {cabecera}
      {monto(true)}
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {nombre}
        {ritmo}
        {empieza}
        {cuantos}
      </Tarjeta>
      <Tarjeta>{turno}</Tarjeta>
      {yaPaso}
      <Tarjeta estilo={{ gap: t.esp.xl }}>
        {organizador}
        {gente}
      </Tarjeta>
    </Pantalla>
  );
}
