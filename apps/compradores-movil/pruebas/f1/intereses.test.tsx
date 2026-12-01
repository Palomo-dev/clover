import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import C18Intereses from "@/pantallas/f1/C18Intereses";
import { limpiar, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

beforeEach(limpiar);

describe("C18 · Intereses", () => {
  it("primer ingreso: sin elegir, «Guardar» está deshabilitado; al elegir guarda y va a Descubrir", async () => {
    const repo = await pintar(<C18Intereses />, { primerIngreso: true });
    const espia = jest.spyOn(repo, "guardarIntereses");
    expect(await screen.findByText("¿Qué premios te interesan?")).toBeTruthy();
    expect(screen.getByText("0 elegidas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Motos" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Hogar" }));
    expect(screen.getByText("2 elegidas")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith("/descubrir"));
    expect(espia).toHaveBeenCalledWith(["Motos", "Hogar"]);
  });

  it("«Omitir» va a Descubrir sin guardar", async () => {
    await pintar(<C18Intereses />, { primerIngreso: true });
    await fireEvent.press(await screen.findByRole("button", { name: "Omitir" }));
    expect(rutas.replace).toHaveBeenCalledWith("/descubrir");
  });

  it("editable: trae las elegidas de Laura y «Guardar» espera un cambio", async () => {
    await pintar(<C18Intereses editable />);
    expect(await screen.findByText("3 elegidas")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Motos" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Viajes" }));
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(rutas.back).toHaveBeenCalled());
  });
});
