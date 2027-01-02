// Para quien ya lleva sus finanzas en otra app, en Excel o en la cabeza: qué anotar, en qué orden y
// qué tener a mano. Solo pide cómo está todo hoy, nunca el pasado.
import { router } from 'expo-router';
import { View } from 'react-native';

import { useCuentas, useMetas, useRecurrentes, useSanes } from '@/lib/datos';
import { Divisor, Fila, Seccion, Texto } from '@/ui/componentes';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { Parejas } from '@/ui/Parejas';
import { Icono, type NombreIcono } from '@/ui/iconos';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

type Parte = {
  icono: NombreIcono;
  titulo: string;
  tener: string;
  ruta: string;
  cuantos: number | undefined;
};

export default function Traer() {
  const t = useTema();
  const v = useVentana();
  const cuentas = useCuentas();
  const metas = useMetas();
  const sanes = useSanes();
  const fijos = useRecurrentes();
  const cuenta = (...tipos: string[]) => cuentas.data?.filter((c) => tipos.includes(c.tipo)).length;

  const tienes: Parte[] = [
    {
      icono: 'wallet',
      titulo: 'Tu dinero',
      tener: 'Cuánto hay hoy en cada cuenta.',
      ruta: '/cuenta/nueva',
      cuantos: cuenta('efectivo', 'banco', 'ahorro', 'certificado', 'inversion'),
    },
    {
      icono: 'target',
      titulo: 'Metas que ya empezaste',
      tener: 'Cuánto quieres y cuánto llevas.',
      ruta: '/meta/nueva',
      cuantos: metas.data?.length,
    },
    {
      icono: 'users-three',
      titulo: 'Un SAN en curso',
      tener: 'Cuota, turno y rondas que van.',
      ruta: '/san/nuevo?empezado=1',
      cuantos: sanes.data?.filter((s) => !s.terminado_en).length,
    },
    {
      icono: 'hand-coins',
      titulo: 'Lo que te deben',
      tener: 'Quién y cuánto le falta.',
      ruta: '/me-deben/nuevo?cuenta=ya',
      cuantos: cuenta('por_cobrar'),
    },
  ];
  const debes: Parte[] = [
    {
      icono: 'credit-card',
      titulo: 'Tarjetas de crédito',
      tener: 'Lo que debes, corte y pago.',
      ruta: '/cuenta/nueva?tipo=tarjeta',
      cuantos: cuenta('tarjeta'),
    },
    {
      icono: 'percent',
      titulo: 'Préstamos',
      tener: 'Lo que debes y la cuota.',
      ruta: '/cuenta/nueva?tipo=prestamo',
      cuantos: cuenta('prestamo'),
    },
    {
      icono: 'receipt',
      titulo: 'Otras deudas',
      tener: 'A una persona o a una tienda.',
      ruta: '/cuenta/nueva?tipo=otra_deuda',
      cuantos: cuenta('otra_deuda'),
    },
    {
      icono: 'repeat',
      titulo: 'Pagos de cada mes',
      tener: 'Luz, alquiler, colegio, internet.',
      ruta: '/recurrentes?nuevo=1',
      cuantos: fijos.data?.length,
    },
  ];

  const lista = (partes: Parte[]) =>
    partes.map((p, i) => (
      <View key={p.titulo}>
        {i > 0 ? <Divisor sangria={70} /> : null}
        <Fila
          icono={p.icono}
          titulo={p.titulo}
          subtitulo={p.tener}
          fin={
            p.cuantos ? <Icono nombre="check-circle" tamano={22} color={t.c.exito} /> : undefined
          }
          etiquetaAccesible={`${p.titulo}. ${p.tener}${p.cuantos ? ` Ya anotaste ${p.cuantos}.` : ''}`}
          alPresionar={() => router.push(p.ruta as never)}
        />
      </View>
    ));

  const delante = <Seccion titulo="Lo que tienes">{lista(tienes)}</Seccion>;
  const debe = <Seccion titulo="Lo que debes y pagas">{lista(debes)}</Seccion>;

  return (
    <Pantalla ancho={v.grande ? 'completo' : 'formulario'}>
      <Cabecera titulo="Trae lo que ya llevas" volver />
      <Texto tono="suave">
        Anota solo cómo está todo hoy. No hace falta copiar el pasado, y nada empieza de cero.
      </Texto>
      {v.grande ? (
        <Parejas partes={[1, 1]} izquierda={[delante]} derecha={[debe]} />
      ) : (
        <>
          {delante}
          {debe}
        </>
      )}
      <Seccion
        titulo="¿Quieres también el pasado?"
        pie="Es opcional: sirve para comparar tus meses desde ya."
      >
        <Fila
          icono="upload"
          titulo="Traer lo de tu banco"
          subtitulo="En PDF, Excel o CSV."
          alPresionar={() => router.push('/importar')}
        />
      </Seccion>
    </Pantalla>
  );
}
