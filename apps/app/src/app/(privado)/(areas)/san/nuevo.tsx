// Anotar un SAN: nombre, cuota, cada cuánto, cuántos participantes y tu turno. Muestra el
// calendario de rondas (calendarioSan) antes de guardarlo.
import {
  aMensaje,
  calendarioSan,
  ORGANIZADOR,
  fechas,
  leerEntrada,
  multiplicar,
} from '@koontar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { useAccion } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { rpc } from '@/lib/supabase';
import {
  Aviso,
  Boton,
  Campo,
  Chips,
  Divisor,
  Enlace,
  Fila,
  FilaInterruptor,
  MensajeError,
  Seccion,
  Segmentado,
  Texto,
  CampoFecha,
  Etiqueta,
} from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Cabecera, Pantalla, useEmergente } from '@/ui/estructura';
import { hapticos } from '@/ui/hapticos';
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
  const [todosNombres, setTodosNombres] = useState(false);
  const [otroTurno, setOtroTurno] = useState(false);
  const [todas, setTodas] = useState(false);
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
  // Los turnos que se pueden elegir: la ronda del organizador no es de nadie más.
  const deTurno = rondas.filter((r) => r.recibe !== ORGANIZADOR);
  // Cuatro turnos a la vista y uno más para escribir el que sea: con sesenta no hay que buscar.
  const turnosALaVista = deTurno.length <= 5 ? deTurno : deTurno.slice(0, 4);
  const escribeTurno =
    deTurno.length > turnosALaVista.length && (otroTurno || (f.miTurno ?? 0) > 4);
  // Los nombres salen de uno en uno: al escribir uno aparece el siguiente.
  const turnosConNombre = turnosANombrar(f, todosNombres);
  const nombreTurno = (n: number) =>
    n === ORGANIZADOR
      ? f.organizo
        ? 'tú, por organizar'
        : 'quien organiza'
      : n === f.miTurno
        ? 'Tú'
        : (f.nombres[n - 1] ?? '').trim() || `Turno ${n}`;

  const esMio = (n: number) => n === f.miTurno || (n === ORGANIZADOR && f.organizo);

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
      emergente(`SAN "${f.nombre.trim()}" anotado`);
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

  // Lo de quien organiza, para la frase de "Así queda tu SAN".
  const extra =
    !f.extra || !cuota
      ? ''
      : f.organizo
        ? ` Por organizar cobras ${textoMonto(montoOrganizador(cuota, f.participantes, f.miTurno), moneda)}.`
        : ` Entrar te cuesta ${textoMonto(cuota, moneda)}: una cuota es para quien organiza.`;
  const formulario = (
    <View style={{ gap: t.esp.xl }}>
      <Campo
        etiqueta="Nombre del SAN"
        tipo="titulo"
        obligatorio
        guia={GUIAS.san}
        value={f.nombre}
        onChangeText={(x) => cambiar({ nombre: x })}
        maxLength={40}
        placeholder="SAN de la oficina"
        error={err.nombre}
      />
      <Campo
        etiqueta="Cuánto es cada cuota"
        moneda={moneda}
        obligatorio
        guia={GUIAS.cuotaSan}
        value={f.cuota}
        onChangeText={(x) => cambiar({ cuota: x })}
        placeholder="0.00"
        error={err.cuota}
      />
      <View style={{ gap: 8 }}>
        <Etiqueta>¿Cada cuánto se paga?</Etiqueta>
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
      </View>
      <View style={{ gap: 8 }}>
        <Etiqueta guia={GUIAS.sanEmpieza}>¿Cuándo empieza?</Etiqueta>
        <Chips
          etiqueta="Cuándo empieza el SAN"
          opciones={[
            { valor: 'hoy', etiqueta: 'Hoy' },
            {
              valor: 'otra',
              etiqueta: otraFecha && fechaOk ? fechas.corta(f.fechaInicio, hoy) : 'Otra fecha',
              icono: 'calendar',
            },
            { valor: 'antes', etiqueta: 'Ya empezó', icono: 'clock' },
          ]}
          activos={[f.empezado ? 'antes' : otraFecha ? 'otra' : 'hoy']}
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
          <View style={{ gap: t.esp.lg, paddingTop: t.esp.sm }}>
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
            <CampoFecha
              etiqueta="Próxima ronda"
              value={f.empezado.proxima}
              onChangeText={(x) => cambiar({ empezado: { ...f.empezado!, proxima: x } })}
              min={hoy}
              error={err.proxima}
            />
          </View>
        ) : null}
        {fechaOk && !f.empezado && inicio !== f.fechaInicio.trim() ? (
          <Texto rol="nota" tono="tenue">
            {`La primera ronda queda el ${fechas.larga(inicio)}.`}
          </Texto>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Etiqueta>¿Cuántos participantes?</Etiqueta>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
          <Boton
            variante="secundario"
            etiqueta="−"
            etiquetaAccesible="Un participante menos"
            deshabilitado={f.participantes <= 2}
            alPresionar={() => cambiarParticipantes(f.participantes - 1)}
          />
          <View
            style={{ minWidth: 64, alignItems: 'center' }}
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
        {err.participantes ? (
          <Texto rol="nota" tono="peligro">
            {err.participantes}
          </Texto>
        ) : (
          <Texto rol="nota" tono="tenue">
            {f.extra
              ? 'Una ronda por participante y la del organizador'
              : 'Una ronda por participante'}
            : el SAN dura {f.participantes + (f.extra ? 1 : 0)}{' '}
            {f.frecuencia === 'semanal'
              ? 'semanas'
              : f.frecuencia === 'quincenal'
                ? 'quincenas'
                : 'meses'}
            .
          </Texto>
        )}
      </View>

      <FilaInterruptor
        icono="clipboard"
        titulo="Yo lo organizo"
        subtitulo="Marcas los pagos de los demás."
        guia={GUIAS.organizo}
        valor={f.organizo}
        alCambiar={(x) => cambiar({ organizo: x })}
      />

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
      </View>

      <View style={{ gap: 8 }}>
        <Etiqueta obligatorio guia={GUIAS.turno} listo={!!f.miTurno}>
          ¿Cuál es tu turno?
        </Etiqueta>
        <Chips
          etiqueta="Tu turno"
          opciones={[
            ...(f.organizo ? [{ valor: '0', etiqueta: 'No tengo turno' }] : []),
            ...turnosALaVista.map((r) => ({
              valor: String(r.recibe),
              etiqueta: `${r.recibe} · ${fechas.corta(r.fecha, hoy)}`,
            })),
            ...(deTurno.length > turnosALaVista.length
              ? [{ valor: 'otro', etiqueta: 'Otro turno' }]
              : []),
          ]}
          activos={[escribeTurno ? 'otro' : f.miTurno ? String(f.miTurno) : f.organizo ? '0' : '']}
          alCambiar={(x) => {
            setOtroTurno(x === 'otro');
            if (x !== 'otro') cambiar({ miTurno: x === '0' ? null : Number(x) });
          }}
        />
        {escribeTurno ? (
          <Campo
            etiqueta="Número de tu turno"
            tipo="entero"
            maximo={f.participantes}
            value={f.miTurno ? String(f.miTurno) : ''}
            onChangeText={(x) => {
              const n = Number(x.replace(/\D/g, ''));
              cambiar({ miTurno: n >= 1 ? Math.min(n, f.participantes) : null });
            }}
            maxLength={2}
            placeholder={`Del 1 al ${f.participantes}`}
          />
        ) : null}
        {err.miTurno ? (
          <Texto rol="nota" tono="peligro">
            {err.miTurno}
          </Texto>
        ) : (
          <Texto rol="nota" tono="tenue">
            {miRonda
              ? `${yaRecibio ? 'Recibiste' : 'Recibes'} el ${fechaLarga(miRonda.fecha)}.`
              : 'La ronda en que recibes.'}
          </Texto>
        )}
      </View>

      {antes.van > 0 && (antes.mias > 0 || antes.organizadorCobro) ? (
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
      ) : null}

      {conNombres ? (
        <View style={{ gap: t.esp.md }}>
          <Etiqueta>Nombres de los participantes (opcional)</Etiqueta>
          {turnosConNombre.map((n) =>
            n === f.miTurno ? null : (
              <Campo
                key={n}
                tipo="persona"
                etiqueta={`Turno ${n}`}
                value={f.nombres[n - 1] ?? ''}
                maxLength={40}
                onChangeText={(x) => {
                  const nombres = [...f.nombres];
                  while (nombres.length < n) nombres.push('');
                  nombres[n - 1] = x;
                  cambiar({ nombres });
                }}
              />
            ),
          )}
          {!todosNombres && turnosConNombre.length < f.participantes ? (
            <Enlace
              etiqueta={`Ver los ${f.participantes} turnos`}
              icono="caret-down"
              alPresionar={() => setTodosNombres(true)}
            />
          ) : null}
        </View>
      ) : (
        <Enlace
          etiqueta="Anotar los nombres de los participantes"
          icono="caret-down"
          alPresionar={() => setConNombres(true)}
        />
      )}
    </View>
  );

  // La mía no me la pago yo si soy quien organiza.
  const misCuotas = rondas.length - (f.extra && f.organizo ? 1 : 0);
  const visibles = todas || v.grande ? rondas : rondas.slice(0, 3);
  const calendario = (
    <View style={{ gap: t.esp.lg }}>
      {cuota && recibe ? (
        <Aviso titulo="Así queda tu SAN">
          {f.miTurno && miRonda && antes.van > 0
            ? `Te quedan ${misCuotas - antes.pagadas} cuotas de ${textoMonto(cuota, moneda)}. ${yaRecibio ? 'Recibiste' : 'Recibes'} ${textoMonto(recibe, moneda)} el ${fechaLarga(miRonda.fecha)}.${extra}`
            : f.miTurno && miRonda
              ? `Pagas ${misCuotas} cuotas de ${textoMonto(cuota, moneda)}. Recibes ${textoMonto(recibe, moneda)} el ${fechaLarga(miRonda.fecha)}.${extra}`
              : `Cada turno recibe ${textoMonto(recibe, moneda)}. En total se mueven ${textoMonto(multiplicar(recibe, String(f.participantes)), moneda)}.${extra}`}
        </Aviso>
      ) : null}
      {rondas.length > 0 ? (
        <Seccion titulo="Calendario de turnos">
          {visibles.map((r, i) => (
            <View key={r.ronda}>
              {i > 0 ? <Divisor sangria={70} /> : null}
              <Fila
                icono={r.recibe === f.miTurno ? 'hand-coins' : 'calendar'}
                titulo={`Ronda ${r.ronda} · ${fechas.corta(r.fecha, hoy)}`}
                subtitulo={`${esMio(r.recibe) ? 'Recibes' : 'Recibe'} ${nombreTurno(r.recibe).toLowerCase() === 'tú' ? 'tú' : nombreTurno(r.recibe)}`}
                valor={
                  cuota && recibe ? (
                    <Monto
                      valor={
                        r.recibe === ORGANIZADOR && f.organizo
                          ? montoOrganizador(cuota, f.participantes, f.miTurno)
                          : recibe
                      }
                      moneda={moneda}
                      decimales={false}
                    />
                  ) : undefined
                }
                seleccionada={esMio(r.recibe)}
              />
            </View>
          ))}
          {!todas && !v.grande && rondas.length > 3 ? (
            <View style={{ paddingHorizontal: t.esp.lg, paddingVertical: t.esp.sm }}>
              <Enlace
                etiqueta={`Ver las ${rondas.length} rondas`}
                alPresionar={() => setTodas(true)}
              />
            </View>
          ) : null}
        </Seccion>
      ) : null}
    </View>
  );

  return (
    <Pantalla
      ancho={v.grande ? 'completo' : 'formulario'}
      pie={
        <View style={{ gap: 8 }}>
          <MensajeError>{error}</MensajeError>
          <Boton
            etiqueta="Guardar SAN"
            ancho
            tamano="lg"
            cargando={crear.isPending}
            alPresionar={() => void guardar()}
          />
        </View>
      }
    >
      <Cabecera
        titulo="Nuevo SAN"

        volver
      />
      {v.grande ? (
        <View style={{ flexDirection: 'row', gap: t.esp.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{formulario}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{calendario}</View>
        </View>
      ) : (
        <>
          {formulario}
          {calendario}
        </>
      )}
    </Pantalla>
  );
}
