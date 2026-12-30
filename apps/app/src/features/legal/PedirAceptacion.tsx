// Si falta aceptar los términos de hoy (entró por Google o Apple, o cambiaron), se piden antes
// de seguir. Sin conexión no se tranca: se piden cuando vuelva.
import { aMensaje } from '@koontar/core';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { clienteConsultas } from '@/lib/consultas';
import { useQuery } from '@/lib/lectura';
import { cerrarAqui } from '@/lib/sesion';
import { Boton, Enlace, MensajeError, Texto } from '@/ui/componentes';
import { Pantalla } from '@/ui/estructura';
import { Marca } from '@/ui/marca';
import { useTema } from '@/ui/tema';

import { guardarAceptacion, leerAceptacion } from './aceptacion';
import { VERSION_LEGAL } from './documentos';

export function PedirAceptacion({ usuario, children }: { usuario: string; children: ReactNode }) {
  const t = useTema();
  const clave = ['aceptacion', usuario, VERSION_LEGAL];
  const q = useQuery({
    queryKey: clave,
    queryFn: () => leerAceptacion(usuario),
    staleTime: Infinity,
  });
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!q.data || q.data === 'al_dia') return <>{children}</>;

  const aceptar = async () => {
    setError(null);
    setOcupado(true);
    try {
      await guardarAceptacion(usuario);
      clienteConsultas.setQueryData(clave, 'al_dia');
    } catch (e) {
      setError(aMensaje(e));
      setOcupado(false);
    }
  };
  return (
    <Pantalla ancho="formulario">
      <View style={{ gap: t.esp.xl, paddingTop: t.esp.xl }}>
        <Marca tamano={40} />
        <View style={{ gap: t.esp.sm }}>
          <Texto rol="titulo" rolAccesible="header">
            {q.data === 'cambio' ? 'Actualizamos los términos' : 'Un último paso'}
          </Texto>
          <Texto tono="suave">
            {q.data === 'cambio'
              ? 'Léelos y acéptalos para seguir. Tus datos siguen aquí.'
              : 'Acepta los términos y la política de privacidad para empezar.'}
          </Texto>
        </View>
        <View style={{ gap: t.esp.md, alignItems: 'flex-start' }}>
          <Enlace etiqueta="Leer los términos" alPresionar={() => router.push('/legal/terminos')} />
          <Enlace
            etiqueta="Leer la privacidad"
            alPresionar={() => router.push('/legal/privacidad')}
          />
        </View>
        <MensajeError>{error}</MensajeError>
        <Boton
          etiqueta="Aceptar y seguir"
          ancho
          tamano="lg"
          cargando={ocupado}
          alPresionar={() => void aceptar()}
        />
        <View style={{ alignItems: 'center' }}>
          <Enlace etiqueta="Salir" alPresionar={() => void cerrarAqui()} />
        </View>
      </View>
    </Pantalla>
  );
}
