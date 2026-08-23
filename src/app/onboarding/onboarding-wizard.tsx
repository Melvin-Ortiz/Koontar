"use client";

import { useReducer } from "react";
import { useRouter } from "next/navigation";
import { PantallaBienvenida } from "./pasos/pantalla-bienvenida";
import { PantallaNombre } from "./pasos/pantalla-nombre";
import { PantallaPais } from "./pasos/pantalla-pais";
import { PantallaFrecuencia } from "./pasos/pantalla-frecuencia";
import { PantallaCuenta } from "./pasos/pantalla-cuenta";
import { PantallaSaldo } from "./pasos/pantalla-saldo";
import { PantallaTransicion } from "./pasos/pantalla-transicion";
import { guardarPasoOnboarding, finalizarOnboardingAction, getBancosPorPais } from "@/lib/queries/onboarding";
import type { PaisOption } from "@/components/onboarding/pais-selector";
import type { BancoItem } from "@/components/onboarding/banco-selector";
import type { PasoOnboardingData } from "@/lib/schemas/onboarding";

/**
 * Tipos derivados del esquema Zod (`PasoOnboardingSchema`), que es la única
 * fuente de verdad de estos enums. Derivarlos en vez de repetirlos hace que
 * añadir o quitar un valor allí rompa la compilación aquí, en lugar de fallar
 * en validación con el usuario delante.
 */
type FrecuenciaIngreso = Extract<
  PasoOnboardingData,
  { paso: "frecuencia" }
>["incomeFrequency"];

type TipoCuentaOnboarding = Extract<PasoOnboardingData, { paso: "cuenta" }>["accountType"];

interface OnboardingState {
  currentScreen: 1 | 2 | 3 | 4 | 5 | 6 | 7;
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
      // El valor solo puede ser el de alguno de los campos del estado.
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
  balanceInitial: "0",
  balanceOmitted: false,
  isSaving: false,
  bancosCatalog: DEFAULT_BANCOS_DO,
  error: null,
};

/**
 * Datos que el Server Component puede pasar para reanudar el wizard
 * desde la pantalla correcta tras cierre del navegador (§16 criterio 5)
 */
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
      return { ...state, currentScreen: Math.min(7, state.currentScreen + 1) as OnboardingState["currentScreen"] };
    case "PREV_SCREEN":
      return { ...state, currentScreen: Math.max(1, state.currentScreen - 1) as OnboardingState["currentScreen"] };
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

/**
 * Componente principal OnboardingWizard v2.0
 * Ref: implementation_plan_onboarding_v2.md (Sección 9)
 */
interface OnboardingWizardProps {
  initialData?: OnboardingInitialData;
}

export function OnboardingWizard({ initialData }: OnboardingWizardProps = {}) {
  // Si viene initialData del SSR, mezcla con BASE_INITIAL_STATE para reanudar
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
      // Cargar el catálogo de bancos real del país elegido -- antes se
      // quedaba siempre con DEFAULT_BANCOS_DO sin importar el país.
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

    // Finalizar onboarding mediante RPC atómica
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

  return (
    <div className="w-full px-6">
      {state.error && (
        <div className="mb-4 rounded-lg border border-negative/30 bg-negative-subtle px-4 py-3 text-sm text-negative">
          {state.error}
        </div>
      )}

      {state.currentScreen === 1 && (
        <PantallaBienvenida onSiguiente={handlePaso1Siguiente} />
      )}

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

      {state.currentScreen === 7 && (
        <PantallaTransicion onFinalizar={handleFinalizarTransicion} />
      )}
    </div>
  );
}
