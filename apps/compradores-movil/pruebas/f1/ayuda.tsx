/**
 * Ayudas de las pruebas del flujo 1. Los `jest.mock` van en cada archivo (se elevan al inicio) y usan
 * `routerSimulado.ts`; aquí, el acceso al router simulado y cómo pintar una pantalla.
 */
import { type RepositorioCompradores } from "@clover/datos-compradores";
import { configure, render } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactElement } from "react";
import { AccessibilityInfo } from "react-native";
import { guardarPreferencia } from "@/datos/preferencias";
import { compra } from "@/pantallas/f1/comun/compra";
import { crearRepoPrueba, ProveedorDePrueba } from "../utilidades";

/* La app carga muchos módulos y el equipo puede estar ocupado: más margen para esperar. */
configure({ asyncUtilTimeout: 30000 });
jest.setTimeout(180000);
/* Con «reducir movimiento» no arrancan las animaciones en bucle (esqueletos, símbolo, punto en vivo). */
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);

export const MOTO = "moto-yamaha-mt03";
export const CARRO = "carro-electrico-2027";

export const rutas = router as unknown as Record<"push" | "replace" | "back" | "navigate" | "dismissAll" | "dismissTo", jest.Mock>;

export function conParametros(p: Record<string, string>) {
  (useLocalSearchParams as jest.Mock).mockReturnValue(p);
}

export function limpiar() {
  jest.clearAllMocks();
  (useLocalSearchParams as jest.Mock).mockReturnValue({});
  compra.reiniciar();
  /* La explicación de los toques de Descubrir ya se vio; quien la prueba la vuelve a pedir. */
  guardarPreferencia("toques-video-2", "1");
}

export async function pintar(ui: ReactElement, opciones: { repositorio?: RepositorioCompradores; primerIngreso?: boolean } = {}) {
  const repositorio = opciones.repositorio ?? crearRepoPrueba();
  await render(
    <ProveedorDePrueba repositorio={repositorio} primerIngreso={opciones.primerIngreso}>
      {ui}
    </ProveedorDePrueba>,
  );
  return repositorio;
}
