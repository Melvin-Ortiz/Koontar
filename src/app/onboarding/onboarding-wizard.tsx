"use client";

import { useReducer, useState } from "react";
import { useRouter } from "next/navigation";
import { PantallaBienvenida } from "./pasos/pantalla-bienvenida";
import { PantallaNombre } from "./pasos/pantalla-nombre";
import { PantallaPais, type PaisItem } from "./pasos/pantalla-pais";
import { PantallaFrecuencia } from "./pasos/pantalla-frecuencia";
import { PantallaCuenta } from "./pasos/pantalla-cuenta";
import { PantallaSaldo } from "./pasos/pantalla-saldo";
import { PantallaTransicion } from "./pasos/pantalla-transicion";
import {
  guardarPasoOnboarding,
  finalizarOnboarding,
} from "@/lib/queries/onboarding";

export interface OnboardingState {
  currentScreen: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  nombre: string;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  incomeFrequency: string;
  accountType: string;
  accountName: string;
  bankName: string | null;
  balanceString: string;
  balanceOmitted: boolean;
  isSaving: boolean;
}

type Action =
  | { type: "SET_SCREEN"; screen: 1 | 2 | 3 | 4 | 5 | 6 | 7 }
  | { type: "SET_SAVING"; saving: boolean }
  | { type: "UPDATE_DATA"; data: Partial<OnboardingState> };

function reducer(state: OnboardingState, action: Action): OnboardingState {
  switch (action.type) {
    case "SET_SCREEN":
      return { ...state, currentScreen: action.screen, isSaving: false };
    case "SET_SAVING":
      return { ...state, isSaving: action.saving };
    case "UPDATE_DATA":
      return { ...state, ...action.data };
    default:
      return state;
  }
}

const initialState: OnboardingState = {
  currentScreen: 1,
  nombre: "Mis finanzas personales",
  countryCode: "DO",
  countryName: "República Dominicana",
  currencyCode: "DOP",
  currencySymbol: "RD$",
  incomeFrequency: "biweekly",
  accountType: "bancaria",
  accountName: "Cuenta Principal",
  bankName: "Banco Popular",
  balanceString: "0.00",
  balanceOmitted: false,
  isSaving: false,
};

export function OnboardingWizard() {
  const router = useRouter();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [toastError, setToastError] = useState<string | null>(null);

  // Avanzar a la siguiente pantalla llamando al Server Action correspondiente
  const handleAvanzarNombre = async (nombre: string) => {
    dispatch({ type: "SET_SAVING", saving: true });
    dispatch({ type: "UPDATE_DATA", data: { nombre } });

    const res = await guardarPasoOnboarding({ paso: "nombre", nombre });
    if (res.ok) {
      dispatch({ type: "SET_SCREEN", screen: 3 });
    } else {
      setToastError(res.error ?? "Error al guardar el nombre del espacio");
      dispatch({ type: "SET_SAVING", saving: false });
    }
  };

  const handleAvanzarPais = async (pais: PaisItem) => {
    dispatch({ type: "SET_SAVING", saving: true });
    dispatch({
      type: "UPDATE_DATA",
      data: {
        countryCode: pais.code,
        countryName: pais.nombre,
        currencyCode: pais.monedaCode,
        currencySymbol: pais.monedaSimbolo,
      },
    });

    const res = await guardarPasoOnboarding({
      paso: "pais",
      countryCode: pais.code,
      countryName: pais.nombre,
      currencyCode: pais.monedaCode,
      currencySymbol: pais.monedaSimbolo,
    });

    if (res.ok) {
      dispatch({ type: "SET_SCREEN", screen: 4 });
    } else {
      setToastError(res.error ?? "Error al guardar la configuración regional");
      dispatch({ type: "SET_SAVING", saving: false });
    }
  };

  const handleAvanzarFrecuencia = async (frecuencia: string) => {
    dispatch({ type: "SET_SAVING", saving: true });
    dispatch({ type: "UPDATE_DATA", data: { incomeFrequency: frecuencia } });

    const res = await guardarPasoOnboarding({
      paso: "frecuencia",
      incomeFrequency: frecuencia as any,
    });

    if (res.ok) {
      dispatch({ type: "SET_SCREEN", screen: 5 });
    } else {
      setToastError(res.error ?? "Error al guardar la frecuencia de ingresos");
      dispatch({ type: "SET_SAVING", saving: false });
    }
  };

  const handleAvanzarCuenta = async (datos: {
    accountType: string;
    accountName: string;
    bankName: string | null;
  }) => {
    dispatch({ type: "SET_SAVING", saving: true });
    dispatch({ type: "UPDATE_DATA", data: datos });

    const res = await guardarPasoOnboarding({
      paso: "cuenta",
      accountType: datos.accountType,
      accountName: datos.accountName,
      bankName: datos.bankName,
    });

    if (res.ok) {
      dispatch({ type: "SET_SCREEN", screen: 6 });
    } else {
      setToastError(res.error ?? "Error al registrar la cuenta");
      dispatch({ type: "SET_SAVING", saving: false });
    }
  };

  const handleAvanzarSaldo = async (saldo: string, omitido: boolean) => {
    dispatch({ type: "SET_SAVING", saving: true });
    dispatch({
      type: "UPDATE_DATA",
      data: { balanceString: saldo, balanceOmitted: omitido },
    });

    const res = await guardarPasoOnboarding({
      paso: "saldo",
      balanceString: saldo,
      omitido,
    });

    if (res.ok) {
      dispatch({ type: "SET_SCREEN", screen: 7 });
    } else {
      setToastError(res.error ?? "Error al guardar el saldo inicial");
      dispatch({ type: "SET_SAVING", saving: false });
    }
  };

  const handleFinalizar = async () => {
    await finalizarOnboarding().catch(() => null);
    router.push("/dashboard");
  };

  return (
    <div className="relative min-h-dvh flex flex-col justify-between w-full">
      {/* Toast Error si la conexión falla */}
      {toastError && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 w-11/12 max-w-sm rounded-xl bg-[#FF5A5F] text-white p-3 text-xs font-bold text-center shadow-lg flex items-center justify-between">
          <span>{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="ml-2 font-black text-sm"
          >
            ✕
          </button>
        </div>
      )}

      {/* Renderizado condicional por pantalla */}
      {state.currentScreen === 1 && (
        <PantallaBienvenida onComenzar={() => dispatch({ type: "SET_SCREEN", screen: 2 })} />
      )}

      {state.currentScreen === 2 && (
        <PantallaNombre
          nombreInicial={state.nombre}
          onContinuar={handleAvanzarNombre}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScreen === 3 && (
        <PantallaPais
          paisInicial={state.countryCode}
          onContinuar={handleAvanzarPais}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScreen === 4 && (
        <PantallaFrecuencia
          frecuenciaInicial={state.incomeFrequency}
          onContinuar={handleAvanzarFrecuencia}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScreen === 5 && (
        <PantallaCuenta
          countryCode={state.countryCode}
          onContinuar={handleAvanzarCuenta}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScreen === 6 && (
        <PantallaSaldo
          nombreCuenta={state.accountName}
          currencySymbol={state.currencySymbol}
          onGuardarSaldo={handleAvanzarSaldo}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScreen === 7 && (
        <PantallaTransicion onFinalizar={handleFinalizar} />
      )}
    </div>
  );
}
