// Tres accesos con su cifra al frente: monedas, lo que te deben y viajes.
import { comparar, fechas, sumar } from '@koontar/core';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useMonedasEnUso } from '@/features/ajustes/tasa';
import { useCuentas, useViajes } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { Tarjeta, Texto } from '@/ui/componentes';
import { MARCA_CRECE, useCrece } from '@/ui/crece';
import { Monto, simbolo } from '@/ui/dinero';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';

export function Accesos() {
  const t = useTema();
  const { moneda, hoy } = useEspacio();
  const cuentas = useCuentas();
  const viajes = useViajes();
  const enUso = useMonedasEnUso();
  const crece = useCrece();
  const deben = (cuentas.data ?? []).filter(
    (c) => c.tipo === 'por_cobrar' && comparar(c.saldo, '0') > 0 && c.valor_base !== null,
  );
  const viaje = [...(viajes.data ?? [])].reverse().find((x) => x.hasta >= hoy);
  return (
    <View
      {...(crece ? MARCA_CRECE : null)}
      style={{
        flexDirection: 'row',
        flexGrow: crece ? 1 : 0,
        flexWrap: t.escalaLetra > 1 ? 'wrap' : 'nowrap',
        gap: t.esp.md,
      }}
    >
      <Acceso
        icono="coins"
        titulo="Monedas"
        valor={enUso.length ? `${enUso.length + 1} en uso` : simbolo(moneda)}
        ruta="/monedas"
      />
      <Acceso
        icono="hand-coins"
        titulo="Me deben"
        valor={
          deben.length ? (
            <Monto
              valor={sumar(deben.map((c) => String(c.valor_base)))}
              moneda={moneda}
              ajustar
              decimales={false}
            />
          ) : (
            'Nada'
          )
        }
        ruta="/me-deben"
      />
      <Acceso
        icono="airplane"
        titulo="Viajes"
        valor={
          !viaje ? 'Planear' : viaje.desde <= hoy ? 'En curso' : fechas.corta(viaje.desde, hoy)
        }
        ruta="/viajes"
      />
    </View>
  );
}

function Acceso({
  icono,
  titulo,
  valor,
  ruta,
}: {
  icono: NombreIcono;
  titulo: string;
  valor: ReactNode;
  ruta: string;
}) {
  const t = useTema();
  // Con letra grande, uno por fila y acostado: no se corta ninguno ni ocupa de más.
  const fila = t.escalaLetra > 1;
  return (
    <View style={{ flexGrow: 1, flexBasis: fila ? '100%' : 0, minWidth: 0 }}>
      <Tarjeta
        alPresionar={() => router.push(ruta as never)}
        etiqueta={typeof valor === 'string' ? `${titulo}: ${valor}` : titulo}
        estilo={{
          gap: fila ? t.esp.md : t.esp.sm,
          padding: t.esp.md,
          minHeight: fila ? 60 : 104,
          flexDirection: fila ? 'row' : 'column',
          alignItems: fila ? 'center' : undefined,
        }}
      >
        <Icono nombre={icono} tamano={24} color={t.c.primario} />
        <View style={fila ? { flex: 1, minWidth: 0 } : { gap: 2 }}>
          <Texto rol="apoyo" tono="suave" lineas={1}>
            {titulo}
          </Texto>
          {typeof valor === 'string' ? (
            <Texto rol="cifra" lineas={1}>
              {valor}
            </Texto>
          ) : (
            valor
          )}
        </View>
      </Tarjeta>
    </View>
  );
}
