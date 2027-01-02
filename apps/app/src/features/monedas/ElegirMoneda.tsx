// La lista de monedas: primero las que la persona usa, luego las demás del catálogo.
import { useMonedasEnUso } from '@/features/ajustes/tasa';
import { primeroLoUltimo, useRecientes } from '@/features/historia/recientes';
import { useMonedas } from '@/lib/datos';
import { useEspacio } from '@/lib/espacio';
import { ListaOpciones } from '@/ui/desplegable';
import { simbolo } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';

export function ElegirMoneda({
  visible,
  alCerrar,
  elegida,
  alElegir,
  primero = [],
  titulo = 'Moneda',
}: {
  visible: boolean;
  alCerrar: () => void;
  elegida: string;
  alElegir: (moneda: string) => void;
  primero?: string[];
  titulo?: string;
}) {
  const { moneda } = useEspacio();
  const enUso = useMonedasEnUso();
  const catalogo = useMonedas();
  const nombres = new Map((catalogo.data ?? []).map((m) => [m.codigo, m.nombre]));
  const { ultimos } = useRecientes();
  const tuyas = [...new Set([...primero, moneda, ...primeroLoUltimo(enUso, ultimos, (m) => m)])];
  const demas = [...nombres.keys()].filter((m) => !tuyas.includes(m));

  const grupo = (lista: string[], nombre?: string) =>
    lista.map((m) => ({
      valor: m,
      titulo: nombres.get(m) ?? m,
      detalle: m === simbolo(m) ? m : `${m} · ${simbolo(m)}`,
      grupo: demas.length > 0 ? nombre : undefined,
    }));

  return (
    <Hoja corta visible={visible} alCerrar={alCerrar} titulo={titulo}>
      <ListaOpciones
        etiqueta="Monedas"
        opciones={[...grupo(tuyas, 'Las que usas'), ...grupo(demas, 'Las demás')]}
        elegidas={[elegida]}
        alElegir={alElegir}
      />
    </Hoja>
  );
}
