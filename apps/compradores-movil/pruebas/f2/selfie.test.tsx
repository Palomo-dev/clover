/** C13 · La prueba de vida: sigue los pasos del servidor, dice por qué no sirvió una foto y entrega la selfie. */
import { ErrorDatos, type PasoVida, type PruebaVida } from "@clover/datos-compradores";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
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
let mockTomadas = 0;
const mockTomar = jest.fn(async (): Promise<{ uri: string }> => ({ uri: `file:///rostro-${++mockTomadas}.jpg` }));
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
  mockTomadas = 0;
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
const empezar = async () => {
  await act(async () => mockVisor.onCameraReady?.());
  expect(screen.getByText("Así es la selfie")).toBeTruthy();
  await fireEvent.press(screen.getByText("Empezar"));
};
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
  await empezar();
  expect(mockVisor.mirror).toBe(false);
  expect(screen.getByText("Pon tu cara en el óvalo")).toBeTruthy();
  await pasar(2300);
  expect(screen.getByText("No te muevas")).toBeTruthy();
  expect(mockTomar).not.toHaveBeenCalled(); // la foto sale al terminar la cuenta
  await pasar(2400);
  expect(screen.getByText("¡Quedó bien!")).toBeTruthy();
  await pasar(1100);
  expect(screen.getByText("Gira la cabeza a tu derecha")).toBeTruthy();
  await pasar(4700);
  expect(screen.getByText("Gira un poco más")).toBeTruthy();
  await pasar(5600);
  expect(screen.getByText("Foto 2 de 2")).toBeTruthy();
  await pasar(1100);
  expect(screen.getByText("Ya tenemos tu selfie")).toBeTruthy();
  // Se ve la de frente, la que se guarda, y nada se manda hasta que la persona la acepta.
  expect(screen.getByLabelText("Tu selfie").props.source).toEqual({ uri: "file:///rostro-1.jpg" });
  expect(screen.getByText("sin selfie")).toBeTruthy();
  await fireEvent.press(screen.getByText("Usar esta"));
  expect(screen.getByText("ARC-SELFIE file:///rostro-1.jpg")).toBeTruthy();
});

it("sin conexión se detiene y ofrece intentar otra vez", async () => {
  autorizar("b-0058", true);
  await pintar({
    pasoPruebaVida: async () => {
      throw new ErrorDatos("sin_conexion");
    },
  });
  await empezar();
  await pasar(4700);
  expect(screen.getByText("Intentar otra vez")).toBeTruthy();
  expect(screen.getByText("sin selfie")).toBeTruthy();
});

const tramos = () => screen.queryAllByTestId("tramo-listo", { includeHiddenElements: true }).length;

it("si la respuesta de una foto se pierde, avisa, no se queda quieta y termina", async () => {
  autorizar("b-0058", true);
  let hechos = 0;
  await pintar({
    pasoPruebaVida: async (_id, paso) => {
      if (PASOS.indexOf(paso) < hechos) throw new ErrorDatos("paso_no_disponible", "Ese no es el paso que sigue.", { codigoApi: "PASO_EQUIVOCADO", detalles: { siguiente: PASOS[hechos] } });
      hechos += 1;
      return hechos === 1 ? new Promise(() => undefined) : con(hechos);
    },
  });
  await fireEvent(screen.getByTestId("zona-selfie", { includeHiddenElements: true }), "layout", { nativeEvent: { layout: { width: 375, height: 380 } } });
  await empezar();
  expect(tramos()).toBe(0);
  await pasar(10_500);
  expect(screen.getByText("Se está demorando un poco. Seguimos revisando")).toBeTruthy();
  await pasar(5_000);
  expect(tramos()).toBe(1);
  await pasar(6_000);
  expect(screen.getByText("Ya tenemos tu selfie")).toBeTruthy();
  expect(screen.getByLabelText("Tu selfie").props.source).toEqual({ uri: "file:///rostro-1.jpg" });
});

it("si la cámara no devuelve la foto, la abre otra vez sin mover la caja y sigue", async () => {
  autorizar("b-0058", true);
  await pintar({ pasoPruebaVida: async (_id, paso) => con(PASOS.indexOf(paso) + 1) });
  const caja = screen.getByTestId("caja-camara");
  mockTomar.mockImplementationOnce(() => new Promise(() => undefined));
  await empezar();
  await pasar(11_700);
  expect(screen.getByText("La cámara no respondió. La estamos abriendo otra vez")).toBeTruthy();
  await act(async () => mockVisor.onCameraReady?.());
  expect(screen.getByTestId("caja-camara")).toBe(caja);
  await pasar(12_000);
  expect(screen.getByText("Ya tenemos tu selfie")).toBeTruthy();
});

it("si la cámara nunca abre, lo dice y deja intentar otra vez", async () => {
  autorizar("b-0058", true);
  await pintar({});
  await fireEvent.press(screen.getByText("Empezar"));
  for (let i = 0; i < 3; i += 1) await pasar(6_100);
  expect(screen.getByText("No pudimos abrir la cámara")).toBeTruthy();
  await fireEvent.press(screen.getByText("Intentar otra vez"));
  await act(async () => mockVisor.onCameraReady?.());
  await pasar(100);
  expect(screen.getByText("Pon tu cara en el óvalo")).toBeTruthy();
});

it("sin la autorización no abre la cámara", async () => {
  mockVisor = {};
  await pintar({});
  expect(routerMock().replace).toHaveBeenCalledWith("/verificacion/b-0058");
  expect(mockVisor.onCameraReady).toBeUndefined();
});
