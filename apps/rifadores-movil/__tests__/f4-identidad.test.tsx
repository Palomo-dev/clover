/** R3 con el servidor: revisa cada foto, dice por qué no sirve, hace la prueba de vida y envía las referencias. */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import type * as React from "react";
import { crearRepositorioEjemplo, ErrorRepositorio, type PasoVida, type PruebaVida, type RepositorioRifadores } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { enviarIdentidad, revisarCara } from "@/flujos/f4/acciones";
import { cambiarAlta, leerAlta, reiniciarAlta } from "@/flujos/f4/estado";
import Cedula from "../app/alta/verificacion/cedula";
import Selfie from "../app/alta/verificacion/selfie";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.setTimeout(60_000);

const mockParams: { current: Record<string, string> } = { current: {} };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissAll: jest.fn(), dismissTo: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams.current,
  useSegments: () => ["alta"],
  usePathname: () => "/alta",
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn(), isFocused: () => true }),
}));
jest.mock("@/permisos", () => ({ usePermiso: () => ({ estado: "concedido", pedir: jest.fn(), dialogo: null }) }));

let mockVisor: { onCameraReady?: () => void } = {};
const mockTomar = jest.fn(async () => ({ uri: "file:///toma.jpg" }));
jest.mock("expo-camera", () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual<Pick<typeof React, "forwardRef" | "useImperativeHandle">>("react");
  return {
    CameraView: forwardRef(function CameraView(props: typeof mockVisor, ref) {
      mockVisor = props;
      useImperativeHandle(ref, () => ({ takePictureAsync: mockTomar }));
      return null;
    }),
  };
});

const servidor = (cambios: Partial<RepositorioRifadores>): RepositorioRifadores => ({ ...crearRepositorioEjemplo({ latencia: 0 }), origen: "api", ...cambios });
const pintar = (ui: ReactNode, repo: RepositorioRifadores) =>
  render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp>{ui}</ProveedorApp>
    </ProveedorRepositorio>,
  );
const noEsCedula = () => new ErrorRepositorio("invalido", "No vemos una cédula. Pon tu cédula dentro del marco.", "DOCUMENTO_NO_SIRVE", { motivo: "no_es_cedula", titulo: "No vemos una cédula", lado: "frente" });

beforeEach(() => {
  reiniciarAlta();
  jest.clearAllMocks();
  mockParams.current = {};
});
afterEach(() => jest.useRealTimers());

it("la foto que no es de una cédula se rechaza; la que sirve deja su referencia", async () => {
  const revisarCedula = jest.fn<Promise<string>, unknown[]>().mockRejectedValueOnce(noEsCedula()).mockResolvedValue("ARC-F");
  mockParams.current = { cara: "frente", variante: "capturando" };
  await pintar(<Cedula />, servidor({ revisarCedula: revisarCedula as never }));
  await act(async () => mockVisor.onCameraReady?.());
  await fireEvent.press(screen.getByLabelText("Tomar foto"));
  expect(await screen.findByText("No vemos una cédula")).toBeTruthy();
  expect(screen.getByText("Pon tu cédula dentro del marco.")).toBeTruthy();
  expect(leerAlta().pasos.frente).toBe("error");
  expect(leerAlta().revisadas.frente).toBeUndefined();

  await fireEvent.press(screen.getByText("Repetir"));
  await act(async () => mockVisor.onCameraReady?.());
  await fireEvent.press(screen.getByLabelText("Tomar foto"));
  expect(await screen.findByText("Se lee bien")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Usar esta foto"));
  expect(leerAlta().pasos.frente).toBe("lista");
  expect(leerAlta().revisadas.frente).toBe("ARC-F");
  expect(revisarCedula).toHaveBeenCalledWith("frente", { uri: "file:///toma.jpg", name: "cedula-frente.jpg", type: "image/jpeg" });
});

it("la selfie sigue los pasos que manda el servidor", async () => {
  jest.useFakeTimers();
  const pasos: PasoVida[] = ["frente", "izquierda"];
  const con = (hechos: number): PruebaVida => ({ id: "p", pasos, hechos, siguiente: pasos[hechos] ?? null, selfie: hechos === 2 ? "ARC-S" : null });
  mockParams.current = { variante: "capturando" };
  await pintar(<Selfie />, servidor({ empezarPruebaVida: async () => con(0), pasoPruebaVida: async (_id, paso) => con(pasos.indexOf(paso) + 1) }));
  const caja = () => screen.getByTestId("caja-camara", { includeHiddenElements: true });
  const antes = caja();
  expect(antes.props.collapsable).toBe(false);
  await act(async () => mockVisor.onCameraReady?.());
  // En iPhone, si la cámara cambia de sitio al abrir, la primera foto cierra la app.
  expect(caja()).toBe(antes);
  expect(caja().props.collapsable).toBe(false);
  expect(screen.getByText("Pon tu cara en el óvalo")).toBeTruthy();
  await act(async () => jest.advanceTimersByTimeAsync(2300));
  expect(screen.getByText("No te muevas")).toBeTruthy();
  expect(caja()).toBe(antes);
  await act(async () => jest.advanceTimersByTimeAsync(3500));
  expect(screen.getByText("Gira la cabeza a tu izquierda")).toBeTruthy();
  await act(async () => jest.advanceTimersByTimeAsync(5800));
  expect(screen.getByText("Ya tenemos tu selfie")).toBeTruthy();
  expect(leerAlta().revisadas.selfie).toBe("ARC-S");
});

it("si la selfie se detiene, sigue en la misma foto; a la tercera ofrece la videollamada", async () => {
  jest.useFakeTimers();
  const pasos: PasoVida[] = ["frente", "izquierda"];
  const con = (hechos: number): PruebaVida => ({ id: "p", pasos, hechos, siguiente: pasos[hechos] ?? null, selfie: null });
  const empezarPruebaVida = jest.fn(async () => con(0));
  mockParams.current = { variante: "capturando" };
  await pintar(
    <Selfie />,
    servidor({
      empezarPruebaVida,
      pasoPruebaVida: async (_id, paso) => {
        if (paso === "izquierda") throw new ErrorRepositorio("red", "Sin conexión");
        return con(1);
      },
    }),
  );
  await act(async () => mockVisor.onCameraReady?.());
  await act(async () => jest.advanceTimersByTimeAsync(11_000));
  for (let i = 0; i < 2; i += 1) {
    expect(screen.queryByText("Verificarme por videollamada")).toBeNull();
    expect(screen.getByText("Foto 2 de 2")).toBeTruthy();
    await fireEvent.press(screen.getByText("Intentar otra vez"));
    await act(async () => jest.advanceTimersByTimeAsync(6_000));
  }
  expect(screen.getByText("Verificarme por videollamada")).toBeTruthy();
  expect(screen.getByText("Intentar otra vez")).toBeTruthy();
  expect(empezarPruebaVida).toHaveBeenCalledTimes(1);
});

it("envía las referencias revisadas y, si falta una, dice cuál", async () => {
  const enviar = jest.fn(async () => ({ estado: "Aprobada" }));
  const repo = servidor({ revisarCedula: async (lado) => `ARC-${lado}`, enviarIdentidad: enviar as never });
  await revisarCara(repo, "frente", "file:///a.jpg");
  await expect(enviarIdentidad(repo)).rejects.toThrow("Falta el reverso de la cédula");
  await revisarCara(repo, "reverso", "file:///b.jpg");
  cambiarAlta((e) => ({ revisadas: { ...e.revisadas, selfie: "ARC-S" } }));
  await enviarIdentidad(repo);
  expect(enviar).toHaveBeenCalledWith({ frente: "ARC-frente", reverso: "ARC-respaldo", selfie: "ARC-S", autorizaBiometricos: true });
  expect(leerAlta().revisadas).toEqual({});
});
