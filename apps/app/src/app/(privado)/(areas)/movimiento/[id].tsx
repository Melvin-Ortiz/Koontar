// Detalle de un movimiento. En escritorio lleva al lado lo que lo explica: cuánto va en ese sitio y
// si este se salió de lo normal.
import { router, useLocalSearchParams } from 'expo-router';

import { ContextoMovimiento } from '@/features/movimientos/Contexto';
import { DetalleMovimiento } from '@/features/movimientos/Detalle';
import { Cabecera, Pantalla } from '@/ui/estructura';
import { DosColumnas } from '@/ui/formulario';
import { useVentana } from '@/ui/ventana';

export default function Movimiento() {
  const v = useVentana();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cual = typeof id === 'string' ? id : '';
  const volver = () =>
    router.canGoBack() ? router.back() : router.replace('/movimientos' as never);
  return (
    <Pantalla ancho={v.grande ? 'completo' : 'lectura'}>
      <Cabecera titulo="Movimiento" volver={volver} />
      {v.grande ? (
        <DosColumnas
          izquierda={<DetalleMovimiento id={cual} alSalir={volver} />}
          derecha={<ContextoMovimiento id={cual} />}
        />
      ) : (
        <DetalleMovimiento id={cual} alSalir={volver} />
      )}
    </Pantalla>
  );
}
