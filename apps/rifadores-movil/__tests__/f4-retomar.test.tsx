/** Con la sesión abierta y la identidad sin enviar, la app lleva a terminarla y nunca la da por hecha. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores, type Sesion } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { retomarIdentidad } from "@/flujos/f4/acciones";
import { cambiarAlta, leerAlta, reiniciarAlta } from "@/flujos/f4/estado";
import Inicio from "../app/(pestanas)/inicio";
import Codigo from "../app/alta/codigo";
import Estado from "../app/alta/estado";
import Verificacion from "../app/alta/verificacion/index";
import Entrada from "../app/index";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.setTimeout(60_000);
jest.mock("@/datos/api", () => ({ ...jest.requireActual("@/datos/api"), haySesionGuardada: () => true }));

const mockParams: { current: Record<string, string> } = { current: {} };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissAll: jest.fn(), dismissTo: jest.fn() };
const mockLlevaA = jest.fn();
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  Redirect: ({ href }: { href: string }) => {
    mockLlevaA(href);
    return null;
  },
  useLocalSearchParams: () => mockParams.current,
  useSegments: () => ["alta"],
  usePathname: () => "/inicio",
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn(), isFocused: () => true }),
}));

/** Una cuenta del servidor; `enviada` dice si ya mandó su identidad. */
async function pintar(ui: ReactNode, enviada: boolean, params: Record<string, string> = {}, cambios: Partial<RepositorioRifadores> = {}) {
  const ejemplo = crearRepositorioEjemplo({ latencia: 0 });
  const base = await ejemplo.obtenerRifador();
  const { verificacion, ...sinEnviar } = base;
  const rifador = enviada ? base : { ...sinEnviar, verificado: false };
  mockParams.current = params;
  const repo: RepositorioRifadores = {
    ...ejemplo,
    origen: "api",
    obtenerRifador: async () => rifador,
    obtenerSesion: async () => ({ rifador, hoy: "2026-12-29", ensayo: true }) as Sesion,
    obtenerVerificacion: async () => (enviada ? (verificacion ?? null) : null),
    ...cambios,
  };
  await render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp>{ui}</ProveedorApp>
    </ProveedorRepositorio>,
  );
}

beforeEach(() => {
  reiniciarAlta();
  jest.clearAllMocks();
});

describe("al abrir la app con la sesión guardada", () => {
  it("si no ha enviado su identidad, sigue ahí", async () => {
    await pintar(<Entrada />, false);
    await waitFor(() => expect(mockLlevaA).toHaveBeenCalledWith("/alta/verificacion"));
    expect(mockLlevaA).not.toHaveBeenCalledWith("/inicio");
  });

  it("si ya la envió, entra a Inicio", async () => {
    await pintar(<Entrada />, true);
    await waitFor(() => expect(mockLlevaA).toHaveBeenCalledWith("/inicio"));
    expect(mockLlevaA).not.toHaveBeenCalledWith("/alta/verificacion");
  });

  it("sin conexión no adivina: deja reintentar", async () => {
    await pintar(<Entrada />, false, {}, { obtenerSesion: () => Promise.reject(new ErrorRepositorio("red", "sin red")) });
    expect(await screen.findByText("No pudimos abrir tu cuenta")).toBeTruthy();
    expect(mockLlevaA).not.toHaveBeenCalled();
  });
});

it.each([{ modo: "ingreso" }, {}])("con el código validado, la entrada decide a dónde va (%j)", async (params) => {
  await pintar(<Codigo />, false, params as Record<string, string>, { verificarCodigo: async () => ({ valido: true }) });
  await fireEvent.changeText(screen.getByLabelText("Código de verificación"), "481027");
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/"), { timeout: 3000 });
});

it("Inicio pide terminar la verificación", async () => {
  await pintar(<Inicio />, false);
  expect(await screen.findByText("Termina tu verificación")).toBeTruthy();
});

it("el estado de una verificación sin enviar no dice «Aprobada»: lleva a hacerla", async () => {
  await pintar(<Estado />, false);
  await waitFor(() => expect(mockLlevaA).toHaveBeenCalledWith("/alta/verificacion"));
  expect(screen.queryByText(/aprobad|verificad/i)).toBeNull();
});

it("al volver a abrir, lo que el servidor ya aceptó no se pide otra vez", async () => {
  const enviar = jest.fn(crearRepositorioEjemplo({ latencia: 0 }).enviarIdentidad);
  await pintar(<Verificacion />, false, {}, { avanceIdentidad: async () => ({ frente: "ARC-F", reverso: "ARC-R" }), enviarIdentidad: enviar });
  expect(await screen.findByText("2 de 4 listos")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Dar la autorización" })).toBeTruthy();
  await act(async () => cambiarAlta((e) => ({ pasos: { ...e.pasos, biometria: "lista", selfie: "lista" }, revisadas: { ...e.revisadas, selfie: "ARC-S" } })));
  await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
  expect(enviar).toHaveBeenCalledWith({ frente: "ARC-F", reverso: "ARC-R", selfie: "ARC-S", autorizaBiometricos: true });
});

it("lo retomado no pisa una foto nueva ni una que falló", async () => {
  cambiarAlta((e) => ({ pasos: { ...e.pasos, frente: "lista", reverso: "error" }, revisadas: { frente: "ARC-NUEVA" } }));
  await retomarIdentidad({ ...crearRepositorioEjemplo({ latencia: 0 }), avanceIdentidad: async () => ({ frente: "ARC-F", reverso: "ARC-R", selfie: "ARC-S" }) });
  expect(leerAlta().revisadas).toEqual({ frente: "ARC-NUEVA", selfie: "ARC-S" });
  expect(leerAlta().pasos).toEqual({ frente: "lista", reverso: "error", biometria: "lista", selfie: "lista" });
});
