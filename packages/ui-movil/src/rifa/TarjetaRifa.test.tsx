import { fireEvent, render, screen } from "@testing-library/react-native";
import { TarjetaRifa } from "./TarjetaRifa";
import { esMono } from "../utiles-prueba";

const base = {
  titulo: "Moto Yamaha MT-03 2027",
  precio: "$ 80.000",
  fechaSorteo: "15/01/2027",
  boletos: "1.000 boletos",
  vendidos: 640,
  total: 1000,
};

describe("TarjetaRifa", () => {
  it("se anuncia con precio, sorteo y porcentaje, y responde", async () => {
    const alPulsar = jest.fn();
    await render(<TarjetaRifa {...base} onPress={alPulsar} />);
    const t = screen.getByRole("button", {
      name: "Moto Yamaha MT-03 2027, boleto $ 80.000, sorteo 15/01/2027, 64 % vendido",
    });
    await fireEvent.press(t);
    expect(alPulsar).toHaveBeenCalled();
  });

  it("precio y fecha en mono, completos; siempre lleva el sello", async () => {
    await render(<TarjetaRifa {...base} />);
    expect(esMono(screen.getByText("$ 80.000"))).toBe(true);
    expect(esMono(screen.getByText("15/01/2027"))).toBe(true);
    expect(screen.getByText("5/5")).toBeTruthy();
  });

  it("destacada: etiqueta Destacada, cifras y premio", async () => {
    await render(<TarjetaRifa {...base} destacada premio="$ 32.000.000" />);
    expect(screen.getByText("Destacada")).toBeTruthy();
    expect(esMono(screen.getByText("$ 32.000.000"))).toBe(true);
  });
});
