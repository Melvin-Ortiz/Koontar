"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  ChevronLeft,
  Info,
  Loader2,
  Mail,
  Smartphone,
  TriangleAlert,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useHidratado } from "@/lib/use-hidratado";
import { CANALES_EDITABLES, valoresParaFormulario, type CanalEditable } from "@/lib/reglas-alerta";
import { actualizarReglaAlerta, type ReglaConEsquema } from "@/lib/queries/reglas-alerta";

const ESTILO_SEVERIDAD = {
  info: { icono: Info, color: "text-muted-foreground", fondo: "bg-muted", etiqueta: "Informativa" },
  aviso: { icono: TriangleAlert, color: "text-caution", fondo: "bg-caution/10", etiqueta: "Aviso" },
  critica: {
    icono: AlertTriangle,
    color: "text-destructive",
    fondo: "bg-destructive/10",
    etiqueta: "Crítica",
  },
} as const;

const ETIQUETA_CANAL: Record<CanalEditable, { texto: string; icono: typeof Mail }> = {
  push: { texto: "Notificación al teléfono", icono: Smartphone },
  correo: { texto: "Correo electrónico", icono: Mail },
};

/**
 * Reglas de alerta: qué vigila Koontar, con qué umbral y por dónde avisa.
 *
 * Todo lo que se pinta aquí sale de `alerta_condiciones`: la etiqueta, la
 * descripción, la severidad y —lo que importa— los campos del formulario, que
 * se construyen desde `parametros_schema`. Añadir una condición al catálogo la
 * hace aparecer en esta pantalla sin tocar este archivo, que es el punto entero
 * de que el evaluador esté dirigido por tabla (§3.3).
 */
export function ReglasClient({ reglas }: { reglas: ReglaConEsquema[] }) {
  if (reglas.length === 0) {
    return (
      <div className="space-y-5 pb-6">
        <Encabezado />
        <Card className="p-5 text-center">
          <p className="text-sm text-muted-foreground">
            Todavía no hay reglas en este espacio. Abre la bandeja de avisos una vez y se crearán
            con los valores por defecto del catálogo.
          </p>
          <Link href="/alertas" className="mt-3 inline-block text-sm font-semibold text-primary">
            Ir a los avisos
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      <Encabezado />

      <div className="space-y-1.5 text-[11px] leading-snug text-muted-foreground">
        <p>
          Los avisos aparecen siempre en la campana de la app. Aquí eliges cuáles se evalúan, con
          qué umbral y si además salen al teléfono o al correo.
        </p>
        {/*
          Decir qué NO hace cada canal es la diferencia entre una preferencia y
          una promesa. «Notificación al teléfono» guarda que ESTA regla debe
          salir por push; no suscribe el navegador, que es otra cosa y vive en
          la bandeja. Y el correo todavía no tiene por dónde salir: falta el
          dominio remitente. Sin estas dos frases, encender los interruptores
          parecería suficiente y no llegaría nada.
        */}
        <p>
          Para que el push llegue de verdad, además hay que activar las notificaciones en{" "}
          <Link href="/alertas" className="font-semibold text-primary underline underline-offset-2">
            este dispositivo
          </Link>
          . El correo queda guardado como preferencia y empezará a salir cuando el remitente esté
          configurado.
        </p>
      </div>

      <section className="space-y-2.5">
        {reglas.map((regla) => (
          <TarjetaRegla key={regla.id} regla={regla} />
        ))}
      </section>
    </div>
  );
}

function Encabezado() {
  return (
    <div className="flex items-center gap-3">
      <Link
        href="/configuracion"
        className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Volver a Configuración"
      >
        <ChevronLeft className="size-5" />
      </Link>
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight sm:text-2xl">Reglas de alerta</h1>
        <p className="text-xs text-muted-foreground">Qué vigilar y por dónde avisarte</p>
      </div>
    </div>
  );
}

function TarjetaRegla({ regla }: { regla: ReglaConEsquema }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  /**
   * Nada se puede tocar hasta que React haya hidratado.
   *
   * Antes de eso los controles son HTML estático: el interruptor se pinta, se
   * deja pulsar y no ocurre NADA —ningún manejador está atado todavía—, y un
   * `<input>` acepta lo que se teclee para que React lo descarte al hidratar.
   * Es la misma familia que los cuatro fallos de §0: parece que funciona y no
   * hace nada. Deshabilitarlos hasta entonces lo hace visible, y de paso vuelve
   * determinista la suite E2E, que fallaba exactamente por esa ventana.
   */
  const hidratado = useHidratado();
  const bloqueado = isPending || !hidratado;

  const inicial = useMemo(
    () => valoresParaFormulario(regla.esquema, regla.parametros),
    [regla.esquema, regla.parametros],
  );

  /**
   * Lo que la base tiene AHORA, según la última respuesta del servidor.
   *
   * El interruptor y los canales se pintan desde aquí, no desde un estado
   * optimista, y eso es una decisión con motivo: la versión optimista movía el
   * interruptor antes de que la escritura confirmara, así que quien lo pulsaba
   * y cerraba la app —o recargaba— veía "apagado" y volvía a encontrárselo
   * encendido. La escritura se perdía sin que nada lo dijera, que es la misma
   * forma de los cuatro fallos de `DESIGN-produccion-v3.md` §0.
   *
   * Lo destapó la prueba E2E: pulsar y recargar acto seguido aborta el POST en
   * vuelo. Un usuario hace eso constantemente.
   *
   * Los parámetros SÍ llevan borrador —se teclean, y cada pulsación no puede
   * ser un viaje al servidor—, y por eso tienen su botón de Guardar.
   */
  const [persistido, setPersistido] = useState({
    activa: regla.activa,
    valores: inicial,
    canales: regla.canal,
  });
  const [valores, setValores] = useState<Record<string, string>>(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);

  const activa = persistido.activa;
  const canales = persistido.canales;
  const parametros = Object.entries(regla.esquema);

  const sucio = parametros.some(([clave]) => valores[clave] !== persistido.valores[clave]);

  const estilo = ESTILO_SEVERIDAD[regla.severidad] ?? ESTILO_SEVERIDAD.info;
  const Icono = estilo.icono;

  /**
   * Guarda, y luego se pinta con lo que el servidor dice que quedó escrito.
   *
   * Nunca con el borrador local, y ese fue el peor fallo de esta pantalla: el
   * servidor TRANSFORMA lo que recibe, así que darlo por guardado sin mirar la
   * respuesta hacía que el campo enseñara una cosa y la base tuviera otra, con
   * un "Guardado" en verde encima. Es §0 otra vez: "no hubo error" leído como
   * "se guardó lo que ves".
   *
   * `parametros` sale del argumento y no del estado a propósito. El interruptor
   * y los canales mandan lo PERSISTIDO; solo el botón de Guardar manda el
   * borrador. Antes todos mandaban el borrador, y eso tenía dos consecuencias
   * feas: un umbral a medio teclear se colaba al pulsar un canal, y un borrador
   * inválido dejaba la regla imposible de apagar —el guardado fallaba por el
   * campo y el interruptor se quedaba clavado— sin ninguna forma de descartarlo.
   */
  function guardar(
    siguienteActiva: boolean,
    siguientesCanales: string[],
    siguientesValores: Record<string, string>,
  ) {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      // Una Server Action rechaza si la red se cae o si el despliegue cambia a
      // mitad de vuelo. Sin este `catch`, la promesa quedaba sin atender: ni se
      // movía el interruptor ni aparecía mensaje alguno.
      const res = await actualizarReglaAlerta({
        id: regla.id,
        activa: siguienteActiva,
        parametros: siguientesValores,
        canal: siguientesCanales,
      }).catch(() => ({ ok: false, error: "No se pudo contactar con el servidor." }) as const);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      const escritos = valoresParaFormulario(regla.esquema, res.regla.parametros);
      setPersistido({ activa: res.regla.activa, valores: escritos, canales: res.regla.canal });
      setValores(escritos);
      setGuardado(true);
      router.refresh();
    });
  }

  function alternarActiva() {
    guardar(!activa, canales, persistido.valores);
  }

  function alternarCanal(canal: CanalEditable) {
    guardar(
      activa,
      canales.includes(canal) ? canales.filter((c) => c !== canal) : [...canales, canal],
      persistido.valores,
    );
  }

  return (
    <Card
      className={cn("space-y-3 p-4 transition-opacity", !activa && "opacity-70")}
      data-regla={regla.codigo}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full",
              estilo.fondo,
              estilo.color,
            )}
          >
            <Icono className="size-4.5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-bold">{regla.etiqueta}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{regla.descripcion}</p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={activa}
          aria-busy={isPending}
          aria-label={regla.etiqueta}
          disabled={bloqueado}
          onClick={alternarActiva}
          className={cn(
            "relative h-6.5 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background",
            activa ? "bg-primary" : "bg-muted",
            bloqueado && "opacity-60",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-5.5 rounded-full bg-white shadow-sm transition-transform",
              activa ? "translate-x-[22px]" : "translate-x-0.5",
            )}
          />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge size="sm" variant="outline">
          {estilo.etiqueta}
        </Badge>
        {regla.requiereHistorial && (
          <Badge size="sm" variant="outline">
            Necesita historial
          </Badge>
        )}
        <Badge size="sm" variant="primary" className="gap-1">
          <BellRing className="size-3" />
          En la app
        </Badge>
      </div>

      {activa && (
        <>
          {parametros.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {parametros.map(([clave, def]) => (
                <label key={clave} className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-foreground">
                    {def.etiqueta}
                    {def.tipo === "porcentaje" && " (%)"}
                  </span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step={def.tipo === "entero" ? 1 : "any"}
                    min={def.min}
                    max={def.max}
                    disabled={!hidratado}
                    value={valores[clave] ?? ""}
                    aria-label={def.etiqueta + " — " + regla.etiqueta}
                    onChange={(e) => {
                      setGuardado(false);
                      setValores((v) => ({ ...v, [clave]: e.target.value }));
                    }}
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {CANALES_EDITABLES.map((canal) => {
              const { texto, icono: IconoCanal } = ETIQUETA_CANAL[canal];
              const puesto = canales.includes(canal);
              return (
                <button
                  key={canal}
                  type="button"
                  aria-pressed={puesto}
                  disabled={bloqueado}
                  onClick={() => alternarCanal(canal)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    puesto
                      ? "border-primary/30 bg-primary/12 text-primary"
                      : "border-border text-muted-foreground hover:bg-muted/40",
                  )}
                >
                  <IconoCanal className="size-3" />
                  {texto}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div role="status" aria-live="polite" className="min-h-0">
        {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
        {guardado && !sucio && !error && (
          <p className="text-[11px] font-semibold text-positive">Guardado</p>
        )}
      </div>

      {activa && parametros.length > 0 && (
        <div className="flex items-center justify-end gap-2">
          {sucio && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={bloqueado}
              onClick={() => {
                setError(null);
                setValores(persistido.valores);
              }}
            >
              Descartar
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={bloqueado || !sucio}
            onClick={() => guardar(activa, canales, valores)}
          >
            {isPending && <Loader2 className="size-3.5 animate-spin" />}
            Guardar
          </Button>
        </div>
      )}
    </Card>
  );
}
