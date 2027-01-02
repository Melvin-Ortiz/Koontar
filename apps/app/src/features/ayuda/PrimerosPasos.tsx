// Los primeros pasos en Inicio: uno a la vez, con su porqué y su botón. Los hechos se tachan solos
// porque se miran los datos; al terminar, la lista se despide.
import { esCero, fechas } from '@koontar/core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useCuentas, useMetas, useMovimientos, usePresupuesto, useRecurrentes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Barra, Boton, Enlace, FichaIcono, Tarjeta, Texto } from '@/ui/componentes';
import { hapticos } from '@/ui/hapticos';
import { Icono } from '@/ui/iconos';
import { Aparece } from '@/ui/movimiento';
import { TarjetaMedida } from '@/features/medida/TarjetaMedida';
import { useTema } from '@/ui/tema';

import { ComoFunciona } from './ComoFunciona';
import { INSTALADA } from './Novedades';
import { cambiarGuia, useGuia } from './estado';
import { primerosPasos, type Paso } from './pasos';

const ANOTADOS = { tipos: ['gasto', 'ingreso'] };

function usePasos(): Paso[] | null {
  const { espacio, hoy } = useEspacio();
  const guia = useGuia(espacio.id);
  const cuentas = useCuentas();
  // Poner el saldo deja un ajuste: el primer gasto se cumple con un gasto o un ingreso de verdad.
  const anotados = useMovimientos(ANOTADOS, 1);
  const metas = useMetas();
  const fijos = useRecurrentes();
  const presupuesto = usePresupuesto(fechas.inicioDeMes(hoy));
  return useMemo(() => {
    // Sin todos los datos no se sabe qué falta: mejor nada que un paso que ya está hecho.
    if (!cuentas.data || !metas.data || !fijos.data || !anotados.data || presupuesto.isPending)
      return null;
    const liquidas = cuentas.data.filter((c) => ['efectivo', 'banco', 'ahorro'].includes(c.tipo));
    return primerosPasos({
      objetivo: espacio.objetivo,
      conSaldo: cuentas.data.some((c) => !esCero(String(c.saldo))),
      conGasto: (anotados.data?.pages[0]?.filas.length ?? 0) > 0,
      conSueldo: !!espacio.salario_mensual && !esCero(String(espacio.salario_mensual)),
      conFijos: fijos.data.length > 0,
      conLimite: !!presupuesto.data && !esCero(String(presupuesto.data.planificado)),
      conMeta: metas.data.length > 0,
      conDeuda: cuentas.data.some((c) => ['tarjeta', 'prestamo', 'otra_deuda'].includes(c.tipo)),
      cuenta: liquidas.length === 1 ? liquidas[0]!.id : undefined,
      saltados: guia.saltados,
    });
  }, [espacio, guia.saltados, cuentas.data, anotados.data, metas.data, fijos.data, presupuesto]);
}

export function PrimerosPasos() {
  const t = useTema();
  const { espacio } = useEspacio();
  const guia = useGuia(espacio.id);
  const pasos = usePasos();
  const [viendo, setViendo] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  // La bienvenida sale sola una vez, solo a quien todavía no ha anotado nada.
  const nuevo = pasos !== null && !pasos.find((p) => p.id === 'gasto')?.hecho;
  const bienvenida = nuevo && !guia.bienvenida;
  const laminas =
    viendo || bienvenida ? (
      <ComoFunciona
        final={bienvenida ? 'Empezar' : undefined}
        alCerrar={() => {
          setViendo(false);
          // Para quien acaba de llegar todo es nuevo: las novedades no le dicen nada.
          cambiarGuia(espacio.id, {
            bienvenida: true,
            ...(bienvenida ? { novedades: INSTALADA } : null),
          });
        }}
      />
    ) : null;
  // Con lo básico puesto, de una en una, lo demás que Koontar puede hacer.
  if (guia.sinPasos)
    return (
      <>
        {laminas}
        <TarjetaMedida />
      </>
    );
  if (!pasos) return laminas;
  const hechos = pasos.filter((p) => p.hecho).length;
  const completo = hechos === pasos.length;
  const actual = pasos.find((p) => p.id === abierto && !p.hecho) ?? pasos.find((p) => !p.hecho);
  return (
    <Tarjeta estilo={{ gap: t.esp.md }}>
      {laminas}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.sm }}>
        <View style={{ flex: 1 }}>
          <Texto rol="subtitulo" rolAccesible="header">
            {completo ? 'Ya tienes lo básico' : 'Empieza por aquí'}
          </Texto>
        </View>
        <Texto rol="apoyo" tono="suave">
          {`${hechos} de ${pasos.length}`}
        </Texto>
      </View>
      <Barra
        valor={hechos / pasos.length}
        tono="entrada"
        motiva
        etiqueta={`Primeros pasos: ${hechos} de ${pasos.length}`}
      />
      {completo ? (
        <View style={{ gap: t.esp.md }}>
          <Texto tono="suave">Ahora puedes dejar que Koontar haga más por ti.</Texto>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
            <Boton
              etiqueta="Ver qué más puede hacer"
              variante="secundario"
              alPresionar={() => {
                cambiarGuia(espacio.id, { sinPasos: true });
                router.push('/a-tu-medida' as never);
              }}
            />
            <Enlace
              etiqueta="Así está bien"
              alPresionar={() => cambiarGuia(espacio.id, { sinPasos: true })}
            />
          </View>
        </View>
      ) : (
        <>
          <View style={{ gap: 2 }}>
            {/* Con varios hechos, lo que importa es lo que falta. */}
            {pasos
              .filter((p) => !p.hecho || hechos < 3)
              .map((p) => (
                <FilaPaso
                  key={p.id}
                  p={p}
                  abierto={p === actual}
                  alAbrir={() => setAbierto(p.id)}
                  alSaltar={() =>
                    cambiarGuia(espacio.id, { saltados: [...(guia.saltados ?? []), p.id] })
                  }
                />
              ))}
          </View>
          <Enlace
            etiqueta="Ya llevo mis cuentas en otro lado"
            icono="download"
            alPresionar={() => router.push('/traer')}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Enlace etiqueta="Cómo funciona" alPresionar={() => setViendo(true)} />
            <Enlace
              etiqueta="Ocultar"
              alPresionar={() => cambiarGuia(espacio.id, { sinPasos: true })}
            />
          </View>
        </>
      )}
    </Tarjeta>
  );
}

function FilaPaso({
  p,
  abierto,
  alAbrir,
  alSaltar,
}: {
  p: Paso;
  abierto: boolean;
  alAbrir: () => void;
  alSaltar: () => void;
}) {
  const t = useTema();
  const cabeza = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
      {p.hecho ? (
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.c.exitoSuave,
          }}
        >
          <Icono nombre="check" tamano={22} color={t.c.exito} />
        </View>
      ) : (
        <FichaIcono nombre={p.icono} tamano={38} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto
          rol={abierto ? 'cuerpoFuerte' : 'cuerpo'}
          tono={p.hecho ? 'tenue' : 'normal'}
          lineas={1}
          estilo={p.hecho ? { textDecorationLine: 'line-through' } : undefined}
        >
          {p.titulo}
        </Texto>
        {abierto ? (
          <Texto rol="nota" tono="suave">
            {p.porque}
          </Texto>
        ) : null}
      </View>
      {!p.hecho && !abierto ? (
        <Icono nombre="caret-down" tamano={16} color={t.c.textoTenue} />
      ) : null}
    </View>
  );
  if (p.hecho) return <View accessibilityLabel={`${p.titulo}, hecho`}>{cabeza}</View>;
  if (!abierto)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={p.titulo}
        aria-expanded={false}
        onPress={() => {
          hapticos.toque();
          alAbrir();
        }}
      >
        {cabeza}
      </Pressable>
    );
  return (
    <View
      style={{
        marginHorizontal: -10,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: t.radio.lg,
        backgroundColor: t.c.fondo,
        gap: 10,
      }}
    >
      {cabeza}
      <Aparece
        sube={4}
        estilo={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 50 }}
      >
        <Boton
          etiqueta={p.accion}
          tamano="sm"
          llamado
          alPresionar={() => router.push(p.ruta as never)}
        />
        <Enlace etiqueta="Después" alPresionar={alSaltar} />
      </Aparece>
    </View>
  );
}
