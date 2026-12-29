/** C13 · La prueba de vida: sigue los pasos del servidor, dice por qué no sirvió una foto y entrega la selfie. */
import { ErrorDatos, type PasoVida, type PruebaVida } from "@clover/datos-compradores";
import { act, render, screen } from "@testing-library/react-native";
import type * as React from "react";
import { Text } from "react-native";
import C13Selfie from "@/pantallas/f2/C13Selfie";
import { autorizar, borrarCapturas, useCapturas } from "@/pantallas/f2/comun/estado";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());
jest.mock("@/permisos/permisos", () => (jest.requireActual("../compra2026/ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

let mockVisor: { onCameraReady?: () => void; mirror?: boolean } = {};
const mockTomar = jest.fn(async () => ({ uri: "file:///rostro.jpg" }));
jest.mock("expo-camera", () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<Pick<typeof React, "forwardRef" | "useImperativeHandle">>("react");
  return {
    CameraView: forwardRef(function CameraView(props: typeof mockVisor, ref) {
      // eslint-disable-next-line react-hooks/globals -- el doble guarda los avisos que recibe la cámara
      mockVisor = props;
      useImperativeHandle(ref, () => ({ takePictureAsync: mockTomar }));
      return null;
    }),
  };
});

const PASOS: PasoVida[] = ["frente", "derecha"];
const con = (hechos: number): PruebaVida => ({ id: "p", pasos: PASOS, hechos, siguiente: PASOS[hechos] ?? null, selfie: hechos === 2 ? "ARC-SELFIE" : null });
const permisos = () => jest.requireMock<{ __permiso: { estado: string } }>("@/permisos/permisos");

function Guardada() {
  const { selfie } = useCapturas("b-0058");
  return <Text>{selfie ? `${selfie.ref} ${selfie.uri}` : "sin selfie"}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  parametros({ boletoId: "b-0058" });
  permisos().__permiso.estado = "concedido";
});
afterEach(() => {
  jest.useRealTimers();
  borrarCapturas("b-0058");
});

const pintar = (repo: Parameters<typeof repoCon>[0]) =>
  render(
    <ProveedorDePrueba repositorio={repoCon({ empezarPruebaVida: async () => con(0), ...repo })}>
      <C13Selfie />
      <Guardada />
    </ProveedorDePrueba>,
  );
const pasar = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

it("hace los pasos, repite el que no salió y guarda la referencia de la selfie", async () => {
  autorizar("b-0058", true);
  let giros = 0;
  await pintar({
    pasoPruebaVida: async (_id, paso) => {
      if (paso === "derecha" && ++giros === 1) throw new ErrorDatos("rostro_no_sirve", "Gira un poco más. Despacio.", { codigoApi: "ROSTRO_NO_SIRVE", detalles: { motivo: "falta_girar", titulo: "Gira un poco más" } });
      return con(PASOS.indexOf(paso) + 1);
    },
  });
  await act(async () => mockVisor.onCameraReady?.());
  expect(mockVisor.mirror).toBe(false);
  expect(screen.getByText("Pon tu cara en el marco")).toBeTruthy();
  await pasar(1900);
  expect(screen.getByText("Gira la cabeza a tu derecha")).toBeTruthy();
  await pasar(1900);
  expect(screen.getByText("Gira un poco más")).toBeTruthy();
  await pasar(2700);
  expect(screen.getByText("Listo")).toBeTruthy();
  expect(screen.getByText("ARC-SELFIE file:///rostro.jpg")).toBeTruthy();
});

it("sin conexión se detiene y ofrece intentar otra vez", async () => {
  autorizar("b-0058", true);
  await pintar({
    pasoPruebaVida: async () => {
      throw new ErrorDatos("sin_conexion");
    },
  });
  await act(async () => mockVisor.onCameraReady?.());
  await pasar(1900);
  expect(screen.getByText("Intentar otra vez")).toBeTruthy();
  expect(screen.getByText("sin selfie")).toBeTruthy();
});

it("sin la autorización no abre la cámara", async () => {
  mockVisor = {};
  await pintar({});
  expect(routerMock().replace).toHaveBeenCalledWith("/verificacion/b-0058");
  expect(mockVisor.onCameraReady).toBeUndefined();
});
