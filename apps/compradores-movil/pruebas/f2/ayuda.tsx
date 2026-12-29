/**
 * Ayudas de las pruebas del flujo 2: simulación de expo-router y del reloj (hoy es 30/11/2026).
 * Uso: `jest.mock("expo-router", () => require("./ayuda").routerSimulado());` al inicio del archivo.
 */
import { type RepositorioCompradores } from "@clover/datos-compradores";
import { configure } from "@testing-library/react-native";
import type React from "react";
import { crearRepoPrueba } from "../utilidades";

export const HOY = "2026-11-30T10:50:00-05:00";

/** El equipo de pruebas es lento: más margen para las esperas. */
configure({ asyncUtilTimeout: 30000 });
jest.setTimeout(180000);

export function routerSimulado() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const R = require("react") as typeof React;
  const parametros: { actuales: Record<string, string> } = { actuales: {} };
  return {
    __parametros: parametros,
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      navigate: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
    },
    useSegments: () => [],
    usePathname: () => "/",
    useCanGoBack: () => true,
    useLocalSearchParams: () => parametros.actuales,
    useIsFocused: () => true,
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
    Stack: { Screen: () => null },
  };
}

/** Cambia los parámetros de la ruta simulada. */
export function parametros(valores: Record<string, string>) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("expo-router") as { __parametros: { actuales: Record<string, string> } }).__parametros.actuales = valores;
}

export function routerMock() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("expo-router") as { router: Record<"push" | "replace" | "navigate" | "back", jest.Mock> }).router;
}

/** Repositorio de ejemplo con el reloj de la historia y métodos reemplazados. */
export function repoCon(cambios: Partial<RepositorioCompradores> = {}): RepositorioCompradores {
  const base = crearRepoPrueba({ ahora: () => new Date(HOY) });
  return Object.assign(Object.create(Object.getPrototypeOf(base) as object) as RepositorioCompradores, base, cambios);
}

export function relojDeLaHistoria() {
  jest.useFakeTimers({ now: new Date(HOY), advanceTimers: true });
}
