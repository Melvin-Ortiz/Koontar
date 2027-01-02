// Juntar las deudas caras en un préstamo: lo que más ahorra cuando la tasa baja de verdad, y una
// trampa cuando no. Se compara pagando lo mismo cada mes.
import {
  juntarDeudas,
  leerEntrada,
  negar,
  type Estrategia,
  type ResultadoPlan,
} from '@koontar/core';
import { useState } from 'react';

import { GUIAS } from '@/features/ayuda/guias';
import { useEspacio } from '@/lib/espacio';
import { corto } from '@/lib/nombres';
import { Aviso, Campo, Kpi, Reparto, Tarjeta, Texto } from '@/ui/componentes';
import { Monto, textoMonto } from '@/ui/dinero';
import { Hoja } from '@/ui/estructura';

import { leerEntero, leerPorcentaje, textoMeses, type DeudaConPlan } from '../patrimonio/logica';

export function HojaJuntar({
  deudas,
  actual,
  estrategia,
  alCerrar,
}: {
  deudas: DeudaConPlan[];
  actual: ResultadoPlan;
  estrategia: Estrategia;
  alCerrar: () => void;
}) {
  const { moneda, hoy } = useEspacio();
  const [tasa, setTasa] = useState('');
  const [plazo, setPlazo] = useState('');
  const [gastos, setGastos] = useState('');
  const pct = leerPorcentaje(tasa);
  const meses = leerEntero(plazo, 1, 120);
  const g = gastos.trim() === '' ? '0.00' : leerEntrada(gastos);
  const listo = pct !== null && meses !== null && g !== null && !g.startsWith('-');
  const r = listo
    ? juntarDeudas(deudas, actual, { tasaAnual: Number(pct), meses, gastos: g }, estrategia, hoy)
    : null;
  const d = (x: string) => textoMonto(x, moneda, { decimales: false });
  const nombres = r ? deudas.filter((x) => r.entran.includes(x.id)).map((x) => x.nombre) : [];
  const conviene = !!r && !r.ahorro.startsWith('-') && r.plan.libreEn !== null;
  return (
    <Hoja visible alCerrar={alCerrar} titulo="Juntar mis deudas">
      <Texto tono="suave">
        Escribe lo que te ofrece el banco. Lo comparamos con tu plan, pagando lo mismo cada mes.
      </Texto>
      <Campo
        etiqueta="Tasa anual del préstamo"
        tipo="tasa"
        obligatorio
        guia={GUIAS.tasa}
        value={tasa}
        onChangeText={setTasa}
        placeholder="20"
      />
      <Campo
        etiqueta="Plazo en meses"
        tipo="entero"
        obligatorio
        value={plazo}
        onChangeText={setPlazo}
        placeholder="36"
        error={plazo.trim() !== '' && meses === null ? 'Entre 1 y 120 meses.' : undefined}
      />
      <Campo
        etiqueta="Gastos del préstamo (opcional)"
        moneda={moneda}
        guia={GUIAS.gastosPrestamo}
        value={gastos}
        onChangeText={setGastos}
        placeholder="0"
      />
      {!listo ? null : !r ? (
        <Aviso tono="aviso" titulo="No te conviene">
          Todas tus deudas cobran menos que ese préstamo.
        </Aviso>
      ) : (
        <>
          <Tarjeta tono="suave">
            <Reparto>
              <Kpi
                etiqueta="Cuota nueva"
                valor={<Monto valor={r.cuota} moneda={moneda} decimales={false} />}
                nota={`Junta ${nombres.map((n) => corto(n)).join(' y ')}`}
              />
              <Kpi
                etiqueta="Libre en"
                valor={r.plan.libreEn ? textoMeses(r.plan.meses) : 'Nunca'}
                nota={actual.libreEn ? `Hoy: ${textoMeses(actual.meses)}` : undefined}
              />
            </Reparto>
          </Tarjeta>
          <Aviso
            tono={conviene ? 'exito' : 'aviso'}
            titulo={
              conviene ? `Te ahorras ${d(r.ahorro)}` : `Te sale ${d(negar(r.ahorro))} más caro`
            }
          >
            {[
              r.sube !== '0.00' ? `Pagarías ${d(r.sube)} más cada mes.` : null,
              conviene
                ? 'Solo funciona si no vuelves a llenar las tarjetas.'
                : 'Pide una tasa más baja o menos gastos.',
            ]
              .filter(Boolean)
              .join(' ')}
          </Aviso>
        </>
      )}
    </Hoja>
  );
}
