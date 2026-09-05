import { createClient } from "@/lib/supabase/server";
import { ScoreCard } from "@/components/dashboard/score-card";
import { StatCards } from "@/components/dashboard/stat-cards";
import { ResumenMes } from "@/components/dashboard/resumen-mes";
import { GastoCategoria } from "@/components/dashboard/gasto-categoria";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { CuentasMini } from "@/components/dashboard/cuentas-mini";
import { BannerMotivacional } from "@/components/dashboard/banner-motivacional";
import { MisionCard } from "@/components/dashboard/mision-card";
import { BannerPresupuesto } from "@/components/dashboard/banner-presupuesto";
import { BannerMeta } from "@/components/dashboard/banner-meta";
import { getResumenMes, getGastoPorCategoria } from "@/lib/queries/resumen";
import { getCuentas } from "@/lib/queries/cuentas";
import { getDeudas } from "@/lib/queries/deudas";
import { getPresupuestoActual, getPresupuestoLineas } from "@/lib/queries/presupuesto";
import { getMetas } from "@/lib/queries/metas";
import { SanWidget } from "@/components/dashboard/san-widget";
import { getPromedioAcumulado, getScoreSaludUltimoCierre } from "@/lib/queries/kpi";
import { getEspacioId } from "@/lib/queries/espacio";
import { obtenerMisionAsignada } from "@/lib/queries/onboarding";
import { calcularScoreSalud } from "@/lib/kpi";
import { numericStringToDinero, sumarMontos, dineroToNumericString } from "@/lib/money";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  const emailName = authData.user?.email ? authData.user.email.split("@")[0] : "Usuario";
  const nombre = authData.user?.user_metadata?.nombre
    ? authData.user.user_metadata.nombre.split(" ")[0]
    : emailName.charAt(0).toUpperCase() + emailName.slice(1);

  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;
  const hora = ahora.getHours();
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";

  const espacioId = await getEspacioId();
  let firstActionCompleted = false;

  if (espacioId) {
    const { data: esp } = await supabase
      .from("espacios")
      .select("first_action_completed")
      .eq("id", espacioId)
      .maybeSingle();

    firstActionCompleted = esp?.first_action_completed ?? false;
  }

  // Motor de selección de misión según §6.2
  const misionAsignada = firstActionCompleted
    ? null
    : await obtenerMisionAsignada().catch(() => null);

  const [resumen, categoriasGasto, cuentas, deudasDB, presupuestoDB, promediosDB, metasDB, scoreAnterior] =
    await Promise.all([
      getResumenMes(anio, mes).catch(() => null),
      getGastoPorCategoria(anio, mes).catch(() => []),
      getCuentas().catch(() => []),
      getDeudas().catch(() => []),
      getPresupuestoActual().catch(() => null),
      getPromedioAcumulado().catch(() => ({
        mesesConDatos: 0,
        promedioIngresosMensual: "0.00",
        promedioGastosMensual: "0.00",
        serie: [],
      })),
      getMetas().catch(() => []),
      getScoreSaludUltimoCierre().catch(() => null),
    ]);

  const lineasPresupuesto = presupuestoDB ? await getPresupuestoLineas(presupuestoDB.id).catch(() => []) : [];

  const saldos = cuentas.filter((c) => !c.cuenta_padre_id).map((c) => numericStringToDinero(c.saldo_actual, "DOP"));
  const disponibleTotalStr = saldos.length ? dineroToNumericString(sumarMontos(saldos)) : "0.00";

  const deudasMontos = deudasDB.map((d) => numericStringToDinero(d.saldo_actual, "DOP"));
  const totalDeudaStr = deudasMontos.length ? dineroToNumericString(sumarMontos(deudasMontos)) : "0.00";

  const presupuestadoTotalD = lineasPresupuesto.length
    ? sumarMontos(lineasPresupuesto.map((l) => numericStringToDinero(l.monto_presupuestado, "DOP")))
    : null;

  const gastadoPresupuestoD = lineasPresupuesto.length
    ? sumarMontos(lineasPresupuesto.map((l) => numericStringToDinero(l.monto_real, "DOP")))
    : null;

  const presupuestadoTotalNum = presupuestadoTotalD ? Number(dineroToNumericString(presupuestadoTotalD)) : 0;
  const pctPresupuesto =
    presupuestadoTotalD && presupuestadoTotalNum > 0
      ? Math.round((Number(dineroToNumericString(gastadoPresupuestoD!)) / presupuestadoTotalNum) * 100)
      : null;

  const aportesMensualesMetas = metasDB
    .map((m) => m.aporte_mensual_sugerido)
    .filter((v): v is string => !!v)
    .map((v) => numericStringToDinero(v, "DOP"));
  const metaAhorroMensual = aportesMensualesMetas.length
    ? Number(dineroToNumericString(sumarMontos(aportesMensualesMetas)))
    : null;

  const saludCalculada = calcularScoreSalud(
    {
      // Los montos van EXACTOS, tal y como salen de `NUMERIC`. Aquí había once
      // `Number(...)` seguidos: el borde de dinero del proyecto se cruzaba en
      // esta llamada, fuera de `money.ts` y fuera de `kpi.ts`, donde nadie lo
      // veía. Ahora `kpi.ts` recibe strings y convierte una sola vez por dentro.
      ingresosMes: resumen?.ingresos ?? "0",
      gastosMes: resumen?.gastos ?? "0",
      flujoMes: resumen?.flujo ?? "0",
      hormigaMes: resumen?.hormiga ?? "0",
      totalDeuda: totalDeudaStr,
      saldoTotalCuentas: disponibleTotalStr,
      presupuestadoMes: presupuestadoTotalD ? dineroToNumericString(presupuestadoTotalD) : undefined,
      gastadoPresupuestoMes: gastadoPresupuestoD ? dineroToNumericString(gastadoPresupuestoD) : undefined,
      promedioIngresosMensual: promediosDB.promedioIngresosMensual,
      promedioGastosMensual: promediosDB.promedioGastosMensual,
      mesesConDatos: promediosDB.mesesConDatos,
    },
    scoreAnterior ?? undefined,
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Saludo */}
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          ¡{saludo}, {nombre}! 👋
        </h1>
        <p className="text-sm text-muted-foreground">
          Aquí tienes un resumen de tu salud financiera.
        </p>
      </div>

      {/* Misión inicial: copy dinámico del motor de reglas §6.2 */}
      <MisionCard
        firstActionCompleted={firstActionCompleted}
        titulo={misionAsignada?.titulo}
        descripcion={misionAsignada?.descripcion}
      />

      <ScoreCard salud={saludCalculada} />

      {/* Banners contextuales post-dashboard — máx 2 simultáneos (§4.3) */}
      {!presupuestoDB && <BannerPresupuesto />}
      {metasDB.length === 0 && <BannerMeta />}

      <StatCards
        disponibleTotal={disponibleTotalStr}
        pctPresupuesto={pctPresupuesto}
        ahorroMes={resumen?.flujo ?? "0.00"}
        metaAhorroMensual={metaAhorroMensual}
      />
      <ResumenMes resumen={resumen} />

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <GastoCategoria categorias={categoriasGasto} />
        </div>
        <div className="lg:col-span-2">
          <CuentasMini cuentas={cuentas} />
        </div>
      </div>

      <SanWidget />
      <QuickActions />
      <BannerMotivacional ahorroMes={resumen?.flujo ?? "0.00"} />
    </div>
  );
}
