// Detalle de un movimiento en teléfono (en escritorio se ve al lado de la lista).
import { router, useLocalSearchParams } from 'expo-router';

import { DetalleMovimiento } from '@/features/movimientos/Detalle';
import { Cabecera, Pantalla } from '@/ui/estructura';

export default function Movimiento() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const volver = () =>
    router.canGoBack() ? router.back() : router.replace('/movimientos' as never);
  return (
    <Pantalla ancho="lectura">
      <Cabecera titulo="Movimiento" volver={volver} />
      <DetalleMovimiento id={typeof id === 'string' ? id : ''} alSalir={volver} />
    </Pantalla>
  );
}
