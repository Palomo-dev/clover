import { fireEvent, render, screen } from "@testing-library/react-native";
import { Boton } from "../base/Boton";
import { Boleto, type EstadoBoleto } from "./Boleto";
import { esMono } from "../utiles-prueba";

const datos = {
  numero: "0427",
  rifa: "Moto Yamaha MT-03 2027",
  sorteo: "15/01/2027 23:00",
  valor: "$ 80.000",
  titular: "Laura Restrepo",
  loteria: "Lotería de Medellín",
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

  it("número y código en la familia de marca, sin abreviar", async () => {
    await render(<Boleto {...datos} />);
    expect(esMono(screen.getByText("0427"))).toBe(true);
    expect(esMono(screen.getByText("CLV-7F3K-0427"))).toBe(true);
  });

  it("ganador muestra la etiqueta", async () => {
    await render(<Boleto {...datos} estado="ganador" orientacion="horizontal" />);
    expect(screen.getByText("Ganador")).toBeTruthy();
  });

  it.each<[EstadoBoleto, string]>([
    ["vigente", "Pagado"],
    ["por-confirmar", "Por confirmar"],
    ["ganador", "Ganador"],
    ["no-ganador", "Sorteado"],
    ["vencido", "Vencido"],
  ])("«%s» se dice con palabra: %s", async (estado, texto) => {
    await render(<Boleto {...datos} estado={estado} />);
    expect(screen.getByText(texto)).toBeTruthy();
    if (estado === "no-ganador") expect(screen.getByLabelText(/Lotería de Medellín\. No ganador\./)).toBeTruthy();
  });

  it("las acciones quedan fuera de la lectura única y responden", async () => {
    const compartir = jest.fn();
    await render(<Boleto {...datos} acciones={<Boton onPress={compartir}>Compartir boleto</Boton>} testID="b" />);
    expect(screen.getByTestId("b").props.accessible).toBeFalsy();
    await fireEvent.press(screen.getByRole("button", { name: "Compartir boleto" }));
    expect(compartir).toHaveBeenCalled();
  });

  it("copiar el código y ampliar el QR responden aparte", async () => {
    const copiar = jest.fn();
    const abrir = jest.fn();
    await render(<Boleto {...datos} alCopiar={copiar} alAbrirQr={abrir} />);
    await fireEvent.press(screen.getByRole("button", { name: "Copiar el código" }));
    await fireEvent.press(screen.getByRole("button", { name: /Código QR del boleto 0427/ }));
    expect(copiar).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it("lleva el sello de la rifa solo mientras juega", async () => {
    const { rerender } = await render(<Boleto {...datos} nivel="verificada" />);
    expect(screen.getByText("Verificada por Clover")).toBeTruthy();
    await rerender(<Boleto {...datos} nivel="verificada" estado="no-ganador" />);
    expect(screen.queryByText("Verificada por Clover")).toBeNull();
  });
});
