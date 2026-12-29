import { fireEvent, screen } from "@testing-library/react-native";
import C17Descubrir from "@/pantallas/f1/C17Descubrir";
import { crearRepoPrueba } from "../utilidades";
import { limpiar, MOTO, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

beforeEach(limpiar);

describe("C17 · Descubrir", () => {
  async function pintarConAlto() {
    await pintar(<C17Descubrir />);
    const area = await screen.findByTestId("c17-area");
    await fireEvent(area, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 761 } } });
  }

  it("muestra la rifa del video con sus datos legales y la línea de juego responsable", async () => {
    await pintarConAlto();
    expect((await screen.findAllByText("Moto Yamaha MT-03 2027")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sortea el 15 ene · 342 disponibles").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Verificada por Clover · +18 · Juega con responsabilidad").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Siguiendo").length).toBeGreaterThan(0);
  });

  it("«Elegir números» lleva al selector de esa rifa", async () => {
    await pintarConAlto();
    const [boton] = await screen.findAllByRole("button", { name: /^Elegir números/ });
    await fireEvent.press(boton!);
    expect(rutas.push).toHaveBeenCalledWith(`/numeros/${MOTO}`);
  });

  it("sin conexión muestra el estado en negativo con «Reintentar»", async () => {
    const repo = crearRepoPrueba();
    repo.descubrirPagina = () => Promise.reject(new Error("sin red"));
    await pintar(<C17Descubrir />, { repositorio: repo });
    expect(await screen.findByText("Sin conexión")).toBeTruthy();
    expect(screen.getByText("Revisa tu conexión a internet y vuelve a intentarlo.")).toBeTruthy();
  });
});
