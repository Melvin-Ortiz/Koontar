// Lo que Koontar puede hacer por la persona, y lo que ya hace. Cada cosa dice lo que se gana, no lo
// que falta: nada de esto es obligatorio, y nunca se ofrece más de una a la vez en Inicio.
import type { NombreIcono } from '@/ui/iconos';

export type IdMejora =
  | 'sueldo'
  | 'fijos'
  | 'tarjeta'
  | 'interes'
  | 'limite'
  | 'meta'
  | 'solo'
  | 'avisos'
  | 'banco'
  | 'pin'
  | 'instalar';

export type Mejora = {
  id: IdMejora;
  icono: NombreIcono;
  /** Lo que se gana, como lo diría quien la usa. */
  titulo: string;
  porque: string;
  accion: string;
  ruta: string;
  hecha: boolean;
  /** Cuando ya está: qué hace Koontar. */
  ya: string;
};

export type DatosMedida = {
  objetivo: string | null | undefined;
  conSueldo: boolean;
  fijos: number;
  /** Cobros que se repiten en sus movimientos y no están programados. */
  vistos: number;
  tarjetas: { id: string; nombre: string; conFechas: boolean; conInteres: boolean }[];
  prestamos: { id: string; nombre: string; conInteres: boolean }[];
  conLimite: boolean;
  metas: { id: string; nombre: string; sola: boolean }[];
  /** null: en este equipo no se puede, o todavía no se sabe. */
  avisos: boolean | null;
  conBanco: boolean;
  conPin: boolean;
  instalada: boolean | null;
};

export function mejoras(d: DatosMedida): Mejora[] {
  const sinFechas = d.tarjetas.find((x) => !x.conFechas);
  const deudas = [...d.tarjetas, ...d.prestamos];
  const sinInteres = deudas.find((x) => !x.conInteres);
  const manual = d.metas.find((m) => !m.sola);
  const todas: (Mejora | false)[] = [
    {
      id: 'sueldo',
      icono: 'briefcase',
      titulo: 'Saber si llegas a fin de mes',
      porque: 'Con lo que ganas, calcula cuánto puedes gastar al día.',
      accion: 'Poner mi sueldo',
      ruta: '/ajustes/perfil?ver=cobro',
      hecha: d.conSueldo,
      ya: 'Calcula cuánto puedes gastar al día',
    },
    {
      id: 'fijos',
      icono: 'calendar',
      titulo: 'Que no se te pase ningún pago',
      porque: d.vistos
        ? d.vistos === 1
          ? 'Ya vimos uno que se repite. Confírmalo y te avisamos antes.'
          : `Ya vimos ${d.vistos} que se repiten. Confírmalos y te avisamos antes.`
        : 'Marca los tuyos en una lista y te avisamos antes de cada uno.',
      accion: 'Elegir mis pagos',
      ruta: '/recurrentes?siempre=1',
      hecha: d.fijos > 0,
      ya: d.fijos === 1 ? 'Te recuerda un pago fijo' : `Te recuerda ${d.fijos} pagos fijos`,
    },
    d.tarjetas.length > 0 && {
      id: 'tarjeta',
      icono: 'credit-card',
      titulo: 'No pagar intereses de más',
      porque: sinFechas
        ? `Con el corte y el pago de tu ${sinFechas.nombre}, te dice cuánto pagar y cuándo.`
        : '',
      accion: 'Poner las fechas',
      ruta: sinFechas ? `/cuenta/${sinFechas.id}?editar=1` : '/patrimonio',
      hecha: !sinFechas,
      ya: 'Vigila el corte y el pago de tus tarjetas',
    },
    deudas.length > 0 && {
      id: 'interes',
      icono: 'trend-down',
      titulo: 'Salir antes de tus deudas',
      porque: sinInteres
        ? `Con el interés de tu ${sinInteres.nombre}, calcula cuánto te ahorras pagando más.`
        : '',
      accion: 'Poner el interés',
      ruta: sinInteres ? `/cuenta/${sinInteres.id}?editar=1` : '/deudas',
      hecha: !sinInteres,
      ya: 'Calcula lo que te cuestan tus deudas',
    },
    {
      id: 'limite',
      icono: 'gauge',
      titulo: 'Gastar sin pasarte',
      porque: 'Dile hasta cuánto quieres gastar y te avisa antes de llegar.',
      accion: 'Poner un límite',
      ruta: '/plan?limite=1',
      hecha: d.conLimite,
      ya: 'Vigila tu límite del mes',
    },
    {
      id: 'meta',
      icono: 'piggy-bank',
      titulo: 'Tener con qué responder',
      porque: 'Un fondo para imprevistos, poco a poco y a tu ritmo.',
      accion: 'Empezar mi fondo',
      ruta: '/meta/nueva?tipo=emergencia',
      hecha: d.metas.length > 0,
      ya: d.metas.length === 1 ? 'Lleva tu meta' : `Lleva tus ${d.metas.length} metas`,
    },
    d.metas.length > 0 && {
      id: 'solo',
      icono: 'repeat',
      titulo: 'Ahorrar sin acordarte',
      porque: manual ? `Cada quincena aparta solo para ${manual.nombre}.` : '',
      accion: 'Apartar solo',
      ruta: manual ? `/meta/${manual.id}?apartar=1` : '/plan',
      hecha: d.metas.some((m) => m.sola),
      ya: 'Aparta dinero por ti',
    },
    d.avisos !== null && {
      id: 'avisos',
      icono: 'bell',
      titulo: 'Enterarte sin abrir la app',
      porque: 'Una vez al día, y solo si hay algo que pagar o revisar.',
      accion: 'Encender avisos',
      ruta: '/ajustes/avisos',
      hecha: d.avisos,
      ya: 'Te avisa en este equipo',
    },
    {
      id: 'banco',
      icono: 'bank',
      titulo: 'Anotar casi nada a mano',
      porque: 'Trae el estado de tu banco y salen todos tus gastos de una vez.',
      accion: 'Traer del banco',
      ruta: '/importar',
      hecha: d.conBanco,
      ya: 'Lee los estados de tu banco',
    },
    {
      id: 'pin',
      icono: 'lock',
      titulo: 'Que solo tú veas tu dinero',
      porque: 'Pide un PIN al abrir, por si prestas tu teléfono.',
      accion: 'Poner un PIN',
      ruta: '/ajustes/seguridad',
      hecha: d.conPin,
      ya: 'Pide tu PIN al abrir',
    },
    d.instalada !== null && {
      id: 'instalar',
      icono: 'device-mobile',
      titulo: 'Tenerla a un toque',
      porque: 'Con su icono en tu pantalla, abre también sin internet.',
      accion: 'Ver cómo',
      ruta: '/instalar',
      hecha: d.instalada,
      ya: 'Abre desde su icono',
    },
  ];
  // Lo que dijo que quería lograr va primero.
  const antes: IdMejora[] =
    d.objetivo === 'deudas'
      ? ['interes', 'tarjeta', 'fijos']
      : d.objetivo === 'ahorrar'
        ? ['meta', 'solo', 'sueldo']
        : d.vistos
          ? ['fijos']
          : [];
  const lugar = (m: Mejora) => {
    const k = antes.indexOf(m.id);
    return k < 0 ? antes.length : k;
  };
  return todas.filter((m): m is Mejora => !!m).sort((a, b) => lugar(a) - lugar(b));
}

const DIA = 86_400_000;
/** Días de descanso después de cada «Ahora no», de toda la tarjeta: no sale otra en su lugar. */
const DESCANSOS = [3, 7, 21, 60];

export type Descanso = { veces: number; cuando: number; dejadas: string[] };

export const descansar = (x: Descanso | undefined, id: string, ahora: number): Descanso => ({
  veces: (x?.veces ?? 0) + 1,
  cuando: ahora,
  dejadas: [...(x?.dejadas ?? []).filter((y) => y !== id), id],
});

/** La que toca ofrecer en Inicio: la primera que no dejó para después; si las dejó todas, ninguna. */
export function queSigue(
  lista: readonly Mejora[],
  x: Descanso | undefined,
  ahora: number,
): Mejora | null {
  if (x && ahora - x.cuando < DESCANSOS[Math.min(x.veces, DESCANSOS.length) - 1]! * DIA)
    return null;
  return lista.find((m) => !m.hecha && !x?.dejadas.includes(m.id)) ?? null;
}
