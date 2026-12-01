import { render, screen } from "@testing-library/react-native";
import { Boleto } from "./Boleto";
import { esMono } from "../utiles-prueba";

const datos = {
  numero: "0427",
  rifa: "Moto Yamaha MT-03 2027",
  sorteo: "15/01/2027 23:00",
  valor: "$ 80.000",
  titular: "Laura Restrepo",
  loteria: "Medellín",
  codigo: "CLV-7F3K-0427",
};

describe("Boleto", () => {
  it("se lee completo como un solo elemento", async () => {
    await render(<Boleto {...datos} />);
    expect(
      screen.getByLabelText(
        "Boleto N.º 0427. Moto Yamaha MT-03 2027. Sorteo 15/01/2027 23:00. Valor $ 80.000. Titular Laura Restrepo. Lotería de Medellín. Código de verificación CLV-7F3K-0427.",
      ),
    ).toBeTruthy();
  });

  it("número, datos y código en mono, sin abreviar; lleva la línea responsable", async () => {
    await render(<Boleto {...datos} />);
    expect(esMono(screen.getByText("0427"))).toBe(true);
    expect(esMono(screen.getByText("15/01/2027 23:00"))).toBe(true);
    expect(esMono(screen.getByText("CLV-7F3K-0427"))).toBe(true);
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("ganador muestra la etiqueta", async () => {
    await render(<Boleto {...datos} estado="ganador" orientacion="horizontal" />);
    expect(screen.getByText("Ganador")).toBeTruthy();
  });
});
