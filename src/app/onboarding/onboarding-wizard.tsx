"use client";

import { useReducer, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { PantallaBienvenida } from "./pasos/pantalla-bienvenida";
import { PantallaNombre } from "./pasos/pantalla-nombre";
import { PantallaPais } from "./pasos/pantalla-pais";
import { PantallaFrecuencia } from "./pasos/pantalla-frecuencia";
import { PantallaCuenta } from "./pasos/pantalla-cuenta";
import { PantallaSaldo } from "./pasos/pantalla-saldo";
import { PantallaTransicion } from "./pasos/pantalla-transicion";
import { VaultPassCard3D } from "@/components/onboarding/vault-pass-card-3d";
import { PAISES_CATALOGO, type PaisOption } from "@/components/onboarding/pais-selector";
import { guardarPasoOnboarding, finalizarOnboardingAction, getBancosPorPais } from "@/lib/queries/onboarding";
import type { BancoItem } from "@/components/onboarding/banco-selector";
import type { PasoOnboardingData } from "@/lib/schemas/onboarding";
import { Haptics } from "@/lib/ui/haptics";
import { SoundEngine } from "@/lib/ui/sound-effects";

type FrecuenciaIngreso = Extract<
  PasoOnboardingData,
  { paso: "frecuencia" }
>["incomeFrequency"];

type TipoCuentaOnboarding = Extract<PasoOnboardingData, { paso: "cuenta" }>["accountType"];

interface OnboardingState {
  currentScreen: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  direction: 1 | -1;
  espacioId: string | null;
  nombre: string;
  countryCode: string;
  countryName: string;
  locale: string;
  timezone: string;
  currencyCode: string;
  currencySymbol: string;
  incomeFrequency: string;
  accountType: string;
  accountName: string;
  bankId: string | null;
  balanceInitial: string;
  balanceOmitted: boolean;
  isSaving: boolean;
  bancosCatalog: BancoItem[];
  error: string | null;
}

type OnboardingAction =
  | { type: "NEXT_SCREEN" }
  | { type: "PREV_SCREEN" }
  | {
      type: "SET_FIELD";
      field: keyof OnboardingState;
      value: OnboardingState[keyof OnboardingState];
    }
  | { type: "SET_SAVING"; value: boolean }
  | { type: "SET_PAIS"; pais: PaisOption }
  | { type: "SET_BANCOS"; bancos: BancoItem[] }
  | { type: "SET_ERROR"; error: string | null };

const DEFAULT_BANCOS_DO = [
  { id: "bpd", nombre: "Banco Popular Dominicano", nombreCorto: "Popular", tipo: "banco" },
  { id: "banreservas", nombre: "Banreservas", nombreCorto: "Banreservas", tipo: "banco" },
  { id: "bhd", nombre: "Banco BHD", nombreCorto: "BHD", tipo: "banco" },
  { id: "scotia", nombre: "Scotiabank República Dominicana", nombreCorto: "Scotiabank", tipo: "banco" },
  { id: "apap", nombre: "Asociación Popular de Ahorros y Préstamos", nombreCorto: "APAP", tipo: "banco" },
];

const BASE_INITIAL_STATE: OnboardingState = {
  currentScreen: 1,
  direction: 1,
  espacioId: null,
  nombre: "Mis finanzas personales",
  countryCode: "DO",
  countryName: "República Dominicana",
  locale: "es-DO",
  timezone: "America/Santo_Domingo",
  currencyCode: "DOP",
  currencySymbol: "RD$",
  incomeFrequency: "biweekly",
  accountType: "bancaria",
  accountName: "Cuenta Principal",
  bankId: null,
  // NO "0". Este string llega directo a PantallaSaldo como `initialBalance`, y
  // ese componente lo usa como valor INICIAL del `<input>` controlado — un "0"
  // aquí deja el campo con el carácter "0" ya escrito (no un placeholder: texto
  // real, del mismo color que cualquier valor). El cursor tras el clic queda al
  // PRINCIPIO del campo, así que cada dígito que el usuario teclea se inserta
  // ANTES de ese "0" fantasma: querer escribir "50000" produce "500000", y
  // "7" luego "9" produce "790", no "79". Reproducido carácter a carácter en
  // producción, en escritorio y móvil, con dos mecanismos de tecleo distintos.
  // No lo detectaba `e2e/onboarding.spec.ts` porque usa `.fill()`, que escribe
  // el valor final de una vez y nunca pasa por el estado intermedio.
  // `VaultPassCard3D` ya trata `""` igual que `"0"` (`!saldo || saldo === "0"`),
  // y `handleOmitir`/`handleSubmit` de `PantallaSaldo` ya caen a `"0"` cuando el
  // campo está vacío — el default vacío no cambia el comportamiento de "Omitir"
  // ni el envío al backend, solo lo que se ve y se edita en el campo.
  balanceInitial: "",
  balanceOmitted: false,
  isSaving: false,
  bancosCatalog: DEFAULT_BANCOS_DO,
  error: null,
};

export interface OnboardingInitialData {
  currentScreen: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  espacioId: string;
  nombre: string;
  countryCode: string;
  countryName: string;
  locale: string;
  timezone: string;
  currencyCode: string;
  currencySymbol: string;
  incomeFrequency: string;
}

function onboardingReducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  switch (action.type) {
    case "NEXT_SCREEN":
      return {
        ...state,
        direction: 1,
        currentScreen: Math.min(7, state.currentScreen + 1) as OnboardingState["currentScreen"],
      };
    case "PREV_SCREEN":
      return {
        ...state,
        direction: -1,
        currentScreen: Math.max(1, state.currentScreen - 1) as OnboardingState["currentScreen"],
      };
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };
    case "SET_SAVING":
      return { ...state, isSaving: action.value };
    case "SET_PAIS":
      return {
        ...state,
        countryCode: action.pais.code,
        countryName: action.pais.name,
        locale: action.pais.locale,
        timezone: action.pais.timezone,
        currencyCode: action.pais.currency,
        currencySymbol: action.pais.currencySymbol,
      };
    case "SET_BANCOS":
      return { ...state, bancosCatalog: action.bancos };
    case "SET_ERROR":
      return { ...state, error: action.error };
    default:
      return state;
  }
}

interface OnboardingWizardProps {
  initialData?: OnboardingInitialData;
}

// Variantes cinemáticas direccionales
const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 30 : -30,
    opacity: 0,
    scale: 0.98,
    filter: "blur(4px)",
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    filter: "blur(0px)",
    transition: {
      x: { type: "spring" as const, stiffness: 380, damping: 32 },
      opacity: { duration: 0.22 },
      scale: { type: "spring" as const, stiffness: 350, damping: 28 },
      filter: { duration: 0.18 },
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -30 : 30,
    opacity: 0,
    scale: 0.98,
    filter: "blur(4px)",
    transition: {
      x: { type: "spring" as const, stiffness: 380, damping: 32 },
      opacity: { duration: 0.16 },
      filter: { duration: 0.14 },
    },
  }),
};

export function OnboardingWizard({ initialData }: OnboardingWizardProps = {}) {
  const hydratedState: OnboardingState = initialData
    ? { ...BASE_INITIAL_STATE, ...initialData }
    : BASE_INITIAL_STATE;

  const [state, dispatch] = useReducer(onboardingReducer, hydratedState);
  const router = useRouter();

  // Paso 1: Bienvenida -> Pantalla 2
  const handlePaso1Siguiente = () => {
    dispatch({ type: "NEXT_SCREEN" });
  };

  // Paso 2: Nombre
  const handlePaso2Siguiente = async (nombre: string) => {
    dispatch({ type: "SET_FIELD", field: "nombre", value: nombre });
    dispatch({ type: "SET_ERROR", error: null });
    dispatch({ type: "SET_SAVING", value: true });

    const res = await guardarPasoOnboarding({
      paso: "nombre",
      nombre,
    });

    dispatch({ type: "SET_SAVING", value: false });
    if (res.ok) {
      if (res.espacioId) dispatch({ type: "SET_FIELD", field: "espacioId", value: res.espacioId });
      dispatch({ type: "NEXT_SCREEN" });
    } else {
      dispatch({ type: "SET_ERROR", error: res.error ?? "No se pudo guardar. Intenta de nuevo." });
    }
  };

  // Paso 3: País
  const handlePaso3Siguiente = async (pais: PaisOption) => {
    dispatch({ type: "SET_PAIS", pais });
    dispatch({ type: "SET_ERROR", error: null });
    dispatch({ type: "SET_SAVING", value: true });

    const res = await guardarPasoOnboarding({
      paso: "pais",
      countryCode: pais.code,
      countryName: pais.name,
      locale: pais.locale,
      timezone: pais.timezone,
      currencyCode: pais.currency,
      currencySymbol: pais.currencySymbol,
    });

    if (res.ok) {
      const bancos = await getBancosPorPais(pais.code);
      if (bancos.length > 0) {
        dispatch({
          type: "SET_BANCOS",
          bancos: bancos.map((b) => ({ id: b.id, nombre: b.nombre, nombreCorto: b.nombre_corto, tipo: b.tipo })),
        });
      }
    }

    dispatch({ type: "SET_SAVING", value: false });
    if (res.ok) {
      dispatch({ type: "NEXT_SCREEN" });
    } else {
      dispatch({ type: "SET_ERROR", error: res.error ?? "No se pudo guardar. Intenta de nuevo." });
    }
  };

  // Paso 4: Frecuencia
  const handlePaso4Siguiente = async (incomeFrequency: string) => {
    dispatch({ type: "SET_FIELD", field: "incomeFrequency", value: incomeFrequency });
    dispatch({ type: "SET_ERROR", error: null });
    dispatch({ type: "SET_SAVING", value: true });

    const res = await guardarPasoOnboarding({
      paso: "frecuencia",
      incomeFrequency: incomeFrequency as FrecuenciaIngreso,
    });

    dispatch({ type: "SET_SAVING", value: false });
    if (res.ok) {
      dispatch({ type: "NEXT_SCREEN" });
    } else {
      dispatch({ type: "SET_ERROR", error: res.error ?? "No se pudo guardar. Intenta de nuevo." });
    }
  };

  // Paso 5: Cuenta
  const handlePaso5Siguiente = async (datos: { accountType: string; accountName: string; bankId: string | null }) => {
    dispatch({ type: "SET_FIELD", field: "accountType", value: datos.accountType });
    dispatch({ type: "SET_FIELD", field: "accountName", value: datos.accountName });
    dispatch({ type: "SET_FIELD", field: "bankId", value: datos.bankId });
    dispatch({ type: "SET_ERROR", error: null });
    dispatch({ type: "SET_SAVING", value: true });

    const res = await guardarPasoOnboarding({
      paso: "cuenta",
      accountType: datos.accountType as TipoCuentaOnboarding,
      accountName: datos.accountName,
      bankId: datos.bankId,
    });

    dispatch({ type: "SET_SAVING", value: false });
    if (res.ok) {
      dispatch({ type: "NEXT_SCREEN" });
    } else {
      dispatch({ type: "SET_ERROR", error: res.error ?? "No se pudo guardar. Intenta de nuevo." });
    }
  };

  // Paso 6: Saldo
  const handlePaso6Siguiente = async (montoString: string, omitido: boolean) => {
    dispatch({ type: "SET_FIELD", field: "balanceInitial", value: montoString });
    dispatch({ type: "SET_FIELD", field: "balanceOmitted", value: omitido });
    dispatch({ type: "SET_ERROR", error: null });
    dispatch({ type: "SET_SAVING", value: true });

    const resPaso = await guardarPasoOnboarding({
      paso: "saldo",
      balanceString: montoString,
      omitido,
    });

    if (!resPaso.ok) {
      dispatch({ type: "SET_SAVING", value: false });
      dispatch({ type: "SET_ERROR", error: resPaso.error ?? "No se pudo guardar. Intenta de nuevo." });
      return;
    }

    const resFinal = await finalizarOnboardingAction({
      countryCode: state.countryCode,
      countryName: state.countryName,
      locale: state.locale,
      timezone: state.timezone,
      currencyCode: state.currencyCode,
      incomeFrequency: state.incomeFrequency,
      accountType: state.accountType,
      accountName: state.accountName,
      bankId: state.bankId,
      balanceString: montoString,
    });

    dispatch({ type: "SET_SAVING", value: false });

    if (resFinal.ok) {
      dispatch({ type: "NEXT_SCREEN" });
    } else {
      dispatch({ type: "SET_ERROR", error: resFinal.error ?? "No se pudo finalizar el onboarding. Intenta de nuevo." });
    }
  };

  // Paso 7: Transición -> Dashboard
  const handleFinalizarTransicion = () => {
    router.push("/dashboard");
  };

  // Atajos de teclado en escritorio (Escape para volver)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && state.currentScreen > 1 && state.currentScreen < 7) {
        dispatch({ type: "PREV_SCREEN" });
        Haptics.selection();
        SoundEngine.playClick();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state.currentScreen]);

  // Obtener bandera y nombre de banco seleccionado para la tarjeta 3D
  const paisFlag = PAISES_CATALOGO.find((p) => p.code === state.countryCode)?.flag || "🇩🇴";
  const bancoNombre =
    state.bancosCatalog.find((b) => b.id === state.bankId)?.nombreCorto ||
    state.bancosCatalog.find((b) => b.id === state.bankId)?.nombre ||
    undefined;

  // Determinar si mostramos la tarjeta 3D (en pantallas 2 a 6)
  const showVaultCard = state.currentScreen >= 2 && state.currentScreen <= 6;

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6">
      {state.error && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive font-semibold shadow-sm">
          {state.error}
        </div>
      )}

      {/* Pantalla 1: Bienvenida (Full Hero centrado) */}
      {state.currentScreen === 1 && (
        <div className="w-full max-w-xl mx-auto">
          <div className="rounded-3xl border border-white/10 bg-card/60 backdrop-blur-2xl p-6 sm:p-10 shadow-2xl">
            <PantallaBienvenida onSiguiente={handlePaso1Siguiente} />
          </div>
        </div>
      )}

      {/* Pantalla 7: Activación de Bóveda (Celebración centrada) */}
      {state.currentScreen === 7 && (
        <div className="w-full max-w-xl mx-auto">
          <div className="rounded-3xl border border-white/10 bg-card/60 backdrop-blur-2xl p-6 sm:p-10 shadow-2xl">
            <PantallaTransicion onFinalizar={handleFinalizarTransicion} />
          </div>
        </div>
      )}

      {/* Pantallas 2 a 6: Layout interactivo con Split-Screen en Desktop y Hero Card en Mobile */}
      {showVaultCard && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Columna Izquierda: Formulario dentro de Glassmorphism Card */}
          <div className="lg:col-span-7 order-2 lg:order-1">
            <div className="rounded-3xl border border-white/10 bg-card/60 backdrop-blur-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <AnimatePresence mode="wait" custom={state.direction}>
                <motion.div
                  key={state.currentScreen}
                  custom={state.direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="w-full"
                >
                  {state.currentScreen === 2 && (
                    <PantallaNombre
                      initialValue={state.nombre}
                      onSiguiente={handlePaso2Siguiente}
                      onAtras={() => dispatch({ type: "PREV_SCREEN" })}
                      isSaving={state.isSaving}
                    />
                  )}

                  {state.currentScreen === 3 && (
                    <PantallaPais
                      initialCode={state.countryCode}
                      onSiguiente={handlePaso3Siguiente}
                      onAtras={() => dispatch({ type: "PREV_SCREEN" })}
                      isSaving={state.isSaving}
                    />
                  )}

                  {state.currentScreen === 4 && (
                    <PantallaFrecuencia
                      initialValue={state.incomeFrequency}
                      onSiguiente={handlePaso4Siguiente}
                      onAtras={() => dispatch({ type: "PREV_SCREEN" })}
                      isSaving={state.isSaving}
                    />
                  )}

                  {state.currentScreen === 5 && (
                    <PantallaCuenta
                      countryCode={state.countryCode}
                      bancos={state.bancosCatalog}
                      initialType={state.accountType}
                      initialName={state.accountName}
                      initialBankId={state.bankId}
                      onSiguiente={handlePaso5Siguiente}
                      onAtras={() => dispatch({ type: "PREV_SCREEN" })}
                      isSaving={state.isSaving}
                    />
                  )}

                  {state.currentScreen === 6 && (
                    <PantallaSaldo
                      accountName={state.accountName}
                      currencySymbol={state.currencySymbol}
                      initialBalance={state.balanceInitial}
                      onSiguiente={handlePaso6Siguiente}
                      onAtras={() => dispatch({ type: "PREV_SCREEN" })}
                      isSaving={state.isSaving}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Columna Derecha: Tarjeta 3D Viva (Vault Pass) */}
          <div className="lg:col-span-5 order-1 lg:order-2 flex flex-col items-center justify-center">
            <div className="w-full max-w-sm space-y-2">
              <div className="text-center lg:text-left text-[11px] font-bold text-[#2EC486] tracking-wider uppercase flex items-center justify-center lg:justify-start gap-1 px-1">
                <span>Tu Bóveda Personal en Vivo</span>
              </div>
              <VaultPassCard3D
                nombreEspacio={state.nombre}
                paisNombre={state.countryName}
                paisFlag={paisFlag}
                monedaSimbolo={state.currencySymbol}
                monedaCodigo={state.currencyCode}
                nombreCuenta={state.accountName}
                tipoCuenta={state.accountType}
                saldo={state.balanceInitial}
                saldoOmitido={state.balanceOmitted}
                bancoNombre={bancoNombre}
              />
              <div className="text-center text-[10px] text-muted-foreground/60 hidden lg:block">
                <span>✦ Mueve el cursor sobre la tarjeta para interactuar con la perspectiva 3D</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
