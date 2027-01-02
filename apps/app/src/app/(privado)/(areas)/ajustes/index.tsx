// Ajustes: cada fila dice cómo está puesta hoy, para no tener que entrar a averiguarlo, y un
// buscador que llega hasta lo que está dos pantallas adentro ("letra", "PIN", "sueldo").
import { esCero } from '@koontar/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { textoHora } from '@/features/ajustes/logica';
import { useNotificaciones } from '@/features/ajustes/notificaciones';
import { DOMINIO_BUZON } from '@/features/anotar/buzon';
import { INSTALADA } from '@/features/ayuda/Novedades';
import { useBloqueo } from '@/features/bloqueo/bloqueo';
import { useMejoras } from '@/features/medida/datos';
import { useInstalar } from '@/features/instalar/instalar';
import { useCategorias, useCuentas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { useSesion } from '@/lib/sesion';
import { FotoEditable } from '@/features/perfil/HojaFoto';
import {
  Aviso,
  Barra,
  Boton,
  Campo,
  Fila,
  FilaInterruptor,
  Seccion,
  Tarjeta,
  Texto,
} from '@/ui/componentes';
import { simbolo } from '@/ui/dinero';
import { Cabecera, EstadoVacio, Pantalla } from '@/ui/estructura';
import type { NombreIcono } from '@/ui/iconos';
import { usePreferencias } from '@/ui/preferencias';
import { Parejas } from '@/ui/Parejas';
import { useTema } from '@/ui/tema';
import { useVentana } from '@/ui/ventana';

const TEMA = { sistema: 'Automático', claro: 'Claro', oscuro: 'Oscuro' } as const;
const COBRO = {
  semanal: 'Cada semana',
  quincenal: 'Cada quincena',
  mensual: 'Cada mes',
  irregular: 'Variable',
} as const;

type Ajuste = {
  icono: NombreIcono;
  titulo: string;
  ahora?: string;
  ruta: string;
  /** Otras formas de buscarlo y lo que tiene adentro. */
  palabras: string;
};

const plano = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export default function Ajustes() {
  const t = useTema();
  const v = useVentana();
  const { perfil, espacio, completa, cambiarVista } = useEspacio();
  const { sesion } = useSesion();
  const prefs = usePreferencias();
  const bloqueo = useBloqueo();
  const notificaciones = useNotificaciones();
  const instalar = useInstalar();
  const categorias = useCategorias();
  const cuentas = useCuentas();
  const mejoras = useMejoras() ?? [];
  const [texto, setTexto] = useState('');
  const correo = sesion?.user.email ?? '';
  const monedas = [...new Set([espacio.moneda_base, ...(cuentas.data ?? []).map((c) => c.moneda)])];
  const conSueldo = !!espacio.salario_mensual && !esCero(String(espacio.salario_mensual));

  const grupos: { titulo: string; filas: Ajuste[] }[] = [
    {
      titulo: 'Tu dinero',
      filas: [
        {
          icono: 'briefcase',
          titulo: 'Sueldo y días de cobro',
          ahora: conSueldo ? COBRO[espacio.frecuencia_cobro] : 'Sin poner',
          ruta: '/ajustes/perfil?ver=cobro',
          palabras: 'salario quincena mensual fecha cobrar ganar',
        },
        {
          icono: 'tag',
          titulo: 'Categorías',
          ahora: categorias.data
            ? `${categorias.data.filter((c) => !c.archivada_en).length} activas`
            : undefined,
          ruta: '/ajustes/categorias',
          palabras: 'icono crear archivar gasto ingreso fijo',
        },
        {
          icono: 'currency-dollar',
          titulo: 'Monedas y tasas',
          ahora: monedas.map(simbolo).join(', '),
          ruta: '/ajustes/monedas',
          palabras: 'dolar euro cambio tasa del dia',
        },
        ...(DOMINIO_BUZON
          ? [
              {
                icono: 'envelope' as const,
                titulo: 'Avisos del banco',
                ahora: 'Compras que llegan solas',
                ruta: '/ajustes/banco',
                palabras: 'correo buzon reenviar',
              },
            ]
          : []),
      ],
    },
    {
      titulo: 'Cómo se ve y te avisa',
      filas: [
        {
          icono: 'sun',
          titulo: 'Apariencia',
          ahora: [
            TEMA[prefs.tema],
            prefs.tamanoLetra !== 'normal' ? 'letra grande' : null,
            prefs.ocultarMontos ? 'montos ocultos' : null,
          ]
            .filter(Boolean)
            .join(', '),
          ruta: '/ajustes/apariencia',
          palabras: 'tema oscuro claro letra tamano ocultar montos vibracion',
        },
        {
          icono: 'bell',
          titulo: 'Avisos',
          ahora:
            notificaciones.estado === 'encendidas'
              ? `Encendidos, ${textoHora(perfil.hora_avisos)}`
              : 'Solo dentro de Koontar',
          ruta: '/ajustes/avisos',
          palabras: 'notificaciones hora silencio noche recordatorio',
        },
      ],
    },
    {
      titulo: 'Tu cuenta',
      filas: [
        {
          icono: 'user-circle',
          titulo: 'Tu nombre y tu libreta',
          ahora: espacio.nombre,
          ruta: '/ajustes/perfil?ver=datos',
          palabras: 'perfil pais foto avatar',
        },
        {
          icono: 'lock',
          titulo: 'Seguridad',
          ahora: bloqueo.puesto ? 'Pide PIN al abrir' : 'Sin PIN',
          ruta: '/ajustes/seguridad',
          palabras: 'pin huella rostro contrasena correo cerrar sesion salir',
        },
        {
          icono: 'export',
          titulo: 'Tus datos',
          ahora: 'Descargar o borrar',
          ruta: '/ajustes/datos',
          palabras: 'exportar excel eliminar cuenta',
        },
      ],
    },
    {
      titulo: 'Koontar',
      filas: [
        ...(instalar && instalar.como.modo !== 'instalada'
          ? [
              {
                icono: 'device-mobile' as const,
                titulo: 'Instalar Koontar',
                ahora: 'Para abrirla desde su icono',
                ruta: '/instalar',
                palabras: 'app descargar pantalla inicio celular iphone android computadora',
              },
            ]
          : []),
        {
          icono: 'lifebuoy',
          titulo: 'Ayuda',
          ahora: 'Cómo se hace cada cosa',
          ruta: '/ayuda',
          palabras: 'preguntas soporte escribir contacto guia',
        },
        {
          icono: 'rocket',
          titulo: 'Novedades y acerca de',
          ahora: `Versión ${INSTALADA}`,
          ruta: '/ajustes/acerca',
          palabras: 'version cambios legal terminos privacidad',
        },
      ],
    },
  ];

  const partes = plano(texto).split(/\s+/).filter(Boolean);
  const hallados = partes.length
    ? grupos
        .flatMap((g) => g.filas)
        .filter((f) => {
          const todo = plano([f.titulo, f.ahora ?? '', f.palabras].join(' '));
          return partes.every((p) => todo.includes(p));
        })
    : null;

  const fila = (f: Ajuste) => (
    <Fila
      key={f.titulo}
      icono={f.icono}
      titulo={f.titulo}
      subtitulo={f.ahora}
      alPresionar={() => router.push(f.ruta as never)}
    />
  );
  const seccion = (titulo: string) => {
    const g = grupos.find((x) => x.titulo === titulo)!;
    return (
      <Seccion key={titulo} titulo={titulo}>
        {titulo === 'Cómo se ve y te avisa' ? (
          <FilaInterruptor
            icono="sliders"
            titulo="Vista completa"
            subtitulo={completa ? 'Con todos los detalles' : 'Ahora ves lo esencial'}
            valor={completa}
            alCambiar={(x) => cambiarVista(x ? 'completa' : 'sencilla')}
          />
        ) : null}
        {g.filas.map(fila)}
      </Seccion>
    );
  };

  const hechas = mejoras.filter((m) => m.hecha).length;

  const tarjetaPerfil = (
    <Tarjeta estilo={{ gap: t.esp.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
        <FotoEditable tamano={52} correo={correo} />
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Texto rol="subtitulo" lineas={1}>
            {perfil.nombre ?? 'Sin nombre'}
          </Texto>
          {correo ? (
            <Texto rol="nota" tono="tenue" lineas={1}>
              {correo}
            </Texto>
          ) : null}
        </View>
      </View>
      {mejoras.length > 0 ? (
        <View style={{ gap: t.esp.md }}>
          <Barra
            valor={hechas / mejoras.length}
            tono="entrada"
            motiva
            etiqueta={`Koontar hace ${hechas} de ${mejoras.length} cosas por ti`}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.esp.md }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto rol="apoyo">
                {hechas === mejoras.length
                  ? 'Koontar ya está a tu medida.'
                  : hechas === 0
                    ? 'Mira todo lo que Koontar puede hacer por ti.'
                    : hechas === 1
                      ? 'Koontar ya hace una cosa por ti. Puede más.'
                      : `Koontar ya hace ${hechas} cosas por ti. Puede más.`}
              </Texto>
            </View>
            <Boton
              etiqueta="Ver"
              tamano="sm"
              variante="secundario"
              etiquetaAccesible="Ver lo que Koontar puede hacer por ti"
              alPresionar={() => router.push('/a-tu-medida' as never)}
            />
          </View>
        </View>
      ) : null}
    </Tarjeta>
  );

  return (
    <Pantalla>
      <Cabecera titulo="Ajustes" volver />
      {perfil.borrar_desde ? (
        <Aviso
          tono="peligro"
          titulo="Tu cuenta se va a borrar"
          accion={{ etiqueta: 'Ver o cancelar', alPresionar: () => router.push('/ajustes/datos') }}
        >
          Todavía puedes cancelarlo.
        </Aviso>
      ) : null}
      <Campo
        etiqueta="Buscar en Ajustes"
        sinEtiqueta
        icono="search"
        placeholder="Buscar: tema, PIN, sueldo"
        value={texto}
        onChangeText={setTexto}
        returnKeyType="search"
      />
      {hallados ? (
        hallados.length > 0 ? (
          <Seccion>{hallados.map(fila)}</Seccion>
        ) : (
          <EstadoVacio
            compacto
            icono="gear"
            titulo="Ese ajuste no existe"
            texto="Quizá está en Ayuda."
            accion={{ etiqueta: 'Abrir Ayuda', alPresionar: () => router.push('/ayuda') }}
          />
        )
      ) : v.doble ? (
        <Parejas
          partes={[1, 1]}
          izquierda={[tarjetaPerfil, seccion('Tu cuenta'), seccion('Koontar')]}
          derecha={[seccion('Tu dinero'), seccion('Cómo se ve y te avisa')]}
        />
      ) : (
        <>
          {tarjetaPerfil}
          {grupos.map((g) => seccion(g.titulo))}
        </>
      )}
    </Pantalla>
  );
}
