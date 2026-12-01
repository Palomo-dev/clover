import { fireEvent, render, screen } from "@testing-library/react-native";
import C9Boletos from "@/pantallas/f2/C9Boletos";
import C10DetalleBoleto from "@/pantallas/f2/C10DetalleBoleto";
import C11Resultado from "@/pantallas/f2/C11Resultado";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, relojDeLaHistoria, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());

beforeEach(() => {
  relojDeLaHistoria();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe("C9 · Boletos", () => {
  it("agrupa por rifa con estado y cuenta regresiva, y «Reclamar mi premio» abre C12", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("4 rifas · 4 boletos")).toBeTruthy();
    expect(screen.getByText("Requiere tu acción")).toBeTruthy();
    expect(screen.getByText("Próximos sorteos")).toBeTruthy();
    expect(screen.getByText("Sorteos realizados")).toBeTruthy();
    expect(screen.getByText("Faltan 46 días")).toBeTruthy();
    expect(screen.getByText("Faltan 2 días")).toBeTruthy();
    expect(screen.getByText("Ganó el 0076")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });

  it("filtra «Por sortear» sin recargar", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    await screen.findByText("4 rifas · 4 boletos");
    await fireEvent.press(screen.getByText("Por sortear"));
    expect(screen.queryByText("Requiere tu acción")).toBeNull();
    expect(screen.getByText("iPhone 17 Pro")).toBeTruthy();
    expect(screen.queryByText("Televisor 55 pulgadas 4K")).toBeNull();
  });

  it("vacío con la línea de juego responsable, y error con reintento", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => [] })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Aún no tienes boletos")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("error con «Intentar de nuevo»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => Promise.reject(new Error("red")) })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("No pudimos cargar tus boletos")).toBeTruthy();
    expect(screen.getByText("Intentar de nuevo")).toBeTruthy();
  });
});

describe("C10 · Detalle de boleto", () => {
  it("muestra el boleto, cómo se elige y «Verificar» abre C15 con el código", async () => {
    parametros({ id: "b-0427" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("CLV-0427-7KQ2")).toBeTruthy();
    expect(screen.getAllByText("0427").length).toBeGreaterThan(0);
    expect(screen.getByText("Línea de tiempo de la rifa")).toBeTruthy();
    expect(screen.getByText("Laura Restrepo · C.C. terminada en 4821")).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificar"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificar/CLV-0427-7KQ2");
  });

  it("variante ganador: «Reclamar mi premio» y el resultado en la línea de tiempo", async () => {
    parametros({ id: "b-0058" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Premio mayor 4058, serie 117. Ganó el 0058.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });
});

describe("C11 · Resultado del sorteo", () => {
  it("Laura gana con el 0058 y puede reclamar", async () => {
    parametros({ id: "nevera-samsung-400" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Ganaste")).toBeTruthy();
    expect(screen.getByText("Número ganador")).toBeTruthy();
    expect(screen.getByText("Tienes hasta el 26/12/2026 para empezar. Reclamar no tiene costo.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });

  it("no ganador: sin verde ni compra, con la evidencia como acción principal", async () => {
    parametros({ id: "televisor-55-4k" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Esta vez no ganaste")).toBeTruthy();
    expect(screen.queryByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeNull();
    await fireEvent.press(screen.getAllByText("Ver la evidencia")[0]!);
    expect(await screen.findByText("Evidencia del resultado")).toBeTruthy();
  });

  it("sin resultado: estamos confirmando", async () => {
    parametros({ id: "iphone-17-pro" });
    jest.setSystemTime(new Date("2026-12-02T23:40:00-05:00"));
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Estamos confirmando el resultado")).toBeTruthy();
  });
});
