// Cuando el lector no entiende la tabla de un texto o un CSV, la persona dice cuál columna es
// cuál. Usa el lector de CSV por columnas de features/movimientos.
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { GUIAS } from '@/features/ayuda/guias';
import { leerCsv, partirCsv, type Columnas, type FormatoFecha } from '@/features/movimientos/csv';
import { Segmentado, Etiqueta, type Guia } from '@/ui/componentes';
import { Desplegable } from '@/ui/desplegable';
import { useTema } from '@/ui/tema';

import type { Estado } from './lectura/tipos';

/** Lo que se lee con las columnas elegidas, como un estado sin saldos ni banco. */
export function estadoConColumnas(
  texto: string,
  columnas: Columnas,
  formato: FormatoFecha,
): Estado | null {
  const r = leerCsv(texto, { columnas, formatoFecha: formato });
  if (r.filas.length === 0) return null;
  const filas = [...r.filas].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  return {
    banco: null,
    producto: null,
    ultimos4: null,
    moneda: null,
    desde: filas[0]!.fecha,
    hasta: filas.at(-1)!.fecha,
    saldoInicial: null,
    saldoFinal: null,
    tarjeta: null,
    lineas: filas.map((f, i) => ({
      numero: i + 1,
      fecha: f.fecha,
      posteo: null,
      descripcion: f.descripcion,
      referencia: null,
      monto: f.monto,
      saldo: null,
      signoDudoso: false,
      noCuadra: false,
    })),
    omitidas: r.omitidas.map((o) => ({ texto: `Línea ${o.linea}`, motivo: o.motivo })),
    comprobacion: { cuadra: null, diferencia: null },
    deImagen: false,
  };
}

/** Nombres para elegir: el título de la columna o "Columna N" con un ejemplo. */
export function useNombresDeColumnas(texto: string) {
  return useMemo(() => {
    const r = leerCsv(texto);
    const inicio = Math.max(0, r.filaEncabezado);
    const celdas = partirCsv(texto, r.separador).slice(inicio, inicio + 30);
    const ancho = Math.max(r.encabezados.length, ...celdas.map((c) => c.length));
    const ejemplo = celdas[r.filaEncabezado >= 0 ? 1 : 0] ?? [];
    const nombres = Array.from({ length: ancho }, (_, k) => {
      const nombre = r.encabezados[k]?.trim();
      const muestra = ejemplo[k]?.trim();
      return (
        nombre || (muestra ? `Columna ${k + 1} (${muestra.slice(0, 18)})` : `Columna ${k + 1}`)
      );
    });
    return { nombres, columnas: r.columnas, formato: r.formatoFecha };
  }, [texto]);
}

export function ElegirColumnas({
  nombres,
  actual,
  formato,
  alCambiar,
  alCambiarFormato,
}: {
  nombres: string[];
  actual: Columnas | null;
  formato: FormatoFecha;
  alCambiar: (c: Columnas) => void;
  alCambiarFormato: (f: FormatoFecha) => void;
}) {
  const t = useTema();
  const c: Columnas = actual ?? {
    fecha: 0,
    descripcion: nombres.length > 2 ? 1 : null,
    monto: nombres.length > 1 ? nombres.length - 1 : null,
    debito: null,
    credito: null,
    naturaleza: null,
  };
  const separadas = c.monto === null;
  const opciones = nombres.map((n, k) => ({ valor: String(k), titulo: n }));
  return (
    <View style={{ gap: t.esp.md }}>
      <Desplegable
        etiqueta="Fecha"
        lista="Columna de la fecha"
        vacio="Ninguna"
        opciones={opciones}
        valor={String(c.fecha)}
        alElegir={(x) => alCambiar({ ...c, fecha: Number(x) })}
      />
      {formato !== 'amd' ? (
        <Grupo titulo="Las fechas vienen como">
          <Segmentado
            etiqueta="Formato de fecha"
            valor={formato}
            alCambiar={alCambiarFormato}
            opciones={[
              { valor: 'dma', etiqueta: 'Día/mes/año' },
              { valor: 'mda', etiqueta: 'Mes/día/año' },
            ]}
          />
        </Grupo>
      ) : null}
      <Desplegable
        etiqueta="Descripción"
        lista="Columna de la descripción"
        vacio="Ninguna"
        opciones={opciones}
        valor={c.descripcion === null ? null : String(c.descripcion)}
        alElegir={(x) => alCambiar({ ...c, descripcion: Number(x) })}
        quitar={{ titulo: 'Ninguna', alQuitar: () => alCambiar({ ...c, descripcion: null }) }}
      />
      <Grupo titulo="Cómo viene el monto" guia={GUIAS.montoEnColumnas}>
        <Segmentado
          etiqueta="Cómo viene el monto"
          valor={separadas ? 'separadas' : 'una'}
          alCambiar={(x) =>
            alCambiar(
              x === 'una'
                ? {
                    ...c,
                    monto: c.debito ?? c.credito ?? Math.max(0, nombres.length - 1),
                    debito: null,
                    credito: null,
                  }
                : { ...c, monto: null, naturaleza: null, debito: c.monto ?? null, credito: null },
            )
          }
          opciones={[
            { valor: 'una', etiqueta: 'Una columna con signo' },
            { valor: 'separadas', etiqueta: 'Débito y crédito' },
          ]}
        />
      </Grupo>
      {separadas ? (
        <>
          <Desplegable
            etiqueta="Débito (lo que sale)"
            lista="Columna del débito"
            vacio="Ninguna"
            opciones={opciones}
            valor={c.debito === null ? null : String(c.debito)}
            alElegir={(x) => alCambiar({ ...c, debito: Number(x) })}
            quitar={{ titulo: 'Ninguna', alQuitar: () => alCambiar({ ...c, debito: null }) }}
          />
          <Desplegable
            etiqueta="Crédito (lo que entra)"
            lista="Columna del crédito"
            vacio="Ninguna"
            opciones={opciones}
            valor={c.credito === null ? null : String(c.credito)}
            alElegir={(x) => alCambiar({ ...c, credito: Number(x) })}
            quitar={{ titulo: 'Ninguna', alQuitar: () => alCambiar({ ...c, credito: null }) }}
          />
        </>
      ) : (
        <Desplegable
          etiqueta="Monto (negativo es lo que sale)"
          lista="Columna del monto"
          vacio="Ninguna"
          opciones={opciones}
          valor={c.monto === null ? null : String(c.monto)}
          alElegir={(x) => alCambiar({ ...c, monto: Number(x) })}
        />
      )}
    </View>
  );
}

function Grupo({ titulo, guia, children }: { titulo: string; guia?: Guia; children: ReactNode }) {
  const t = useTema();
  return (
    <View style={{ gap: t.esp.xs }}>
      <Etiqueta guia={guia}>{titulo}</Etiqueta>
      {children}
    </View>
  );
}
