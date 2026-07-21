import { createClient } from "@/lib/supabase/server";
import { ScoreCard } from "@/components/dashboard/score-card";
import { StatCards } from "@/components/dashboard/stat-cards";
import { ResumenMes } from "@/components/dashboard/resumen-mes";
import { GastoCategoria } from "@/components/dashboard/gasto-categoria";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { CuentasMini } from "@/components/dashboard/cuentas-mini";
import { BannerMotivacional } from "@/components/dashboard/banner-motivacional";
import { getResumenMes, getGastoPorCategoria } from "@/lib/queries/resumen";
import { getCuentas } from "@/lib/queries/cuentas";
import { numericStringToDinero, sumarMontos, dineroToNumericString, ceroMonto } from "@/lib/money";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  const emailName = authData.user?.email ? authData.user.email.split("@")[0] : "Usuario";
  const nombre = authData.user?.user_metadata?.full_name
    ? authData.user.user_metadata.full_name.split(" ")[0]
    : emailName.charAt(0).toUpperCase() + emailName.slice(1);

  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = ahora.getMonth() + 1;

  const [resumen, categoriasGasto, cuentas] = await Promise.all([
    getResumenMes(anio, mes).catch(() => null),
    getGastoPorCategoria(anio, mes).catch(() => []),
    getCuentas().catch(() => []),
  ]);

  const saldos = cuentas.filter((c) => !c.cuenta_padre_id).map((c) => numericStringToDinero(c.saldo_actual, "DOP"));
  const disponibleTotal = saldos.length ? dineroToNumericString(sumarMontos(saldos)) : "0.00";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Saludo */}
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">
          ¡Buenos días, {nombre}! 👋
        </h1>
        <p className="text-sm text-muted-foreground">
          Aquí tienes un resumen de tu salud financiera.
        </p>
      </div>

      <ScoreCard />
      <StatCards disponibleTotal={disponibleTotal} />
      <ResumenMes resumen={resumen} />

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <GastoCategoria categorias={categoriasGasto} />
        </div>
        <div className="lg:col-span-2">
          <CuentasMini cuentas={cuentas} />
        </div>
      </div>

      <QuickActions />
      <BannerMotivacional />
    </div>
  );
}

