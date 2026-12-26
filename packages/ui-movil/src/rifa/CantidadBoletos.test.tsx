import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { CantidadBoletos, NumerosElegidos } from "./CantidadBoletos";

function Prueba({ inicial, minimo, maximo }: { inicial: number; minimo?: number; maximo: number }) {
  const [n, setN] = useState(inicial);
  return <CantidadBoletos cantidad={n} alCambiar={setN} minimo={minimo} maximo={maximo} />;
}

describe("CantidadBoletos", () => {
  it("sube y baja, sin pasar del mínimo de la rifa ni de lo que queda", async () => {
    await render(<Prueba inicial={5} minimo={5} maximo={6} />);
    expect(screen.getByText("El mínimo de esta rifa es 5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quitar un boleto" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar un boleto" }));
    expect(screen.getByLabelText("6 boletos")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Agregar un boleto" })).toBeDisabled();
  });

  it("si quedan menos que el mínimo, se venden sueltos", async () => {
    await render(<Prueba inicial={3} minimo={5} maximo={3} />);
    expect(screen.queryByText(/El mínimo/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar un boleto" }));
    expect(screen.getByLabelText("2 boletos")).toBeTruthy();
  });

  it("los atajos que no caben no salen", async () => {
    await render(<Prueba inicial={5} minimo={5} maximo={12} />);
    await fireEvent.press(screen.getByRole("button", { name: "10 boletos" }));
    expect(screen.getByRole("button", { name: "10 boletos" })).toBeSelected();
    expect(screen.queryByRole("button", { name: "20 boletos" })).toBeNull();
  });
});

describe("NumerosElegidos", () => {
  it("muestra los puestos que faltan y los completa al azar", async () => {
    const alCompletar = jest.fn();
    const alQuitar = jest.fn();
    await render(<NumerosElegidos numeros={["0427", "0912"]} minimo={5} alQuitar={alQuitar} alCompletar={alCompletar} />);
    expect(screen.getByText("Llevas 2 de 5")).toBeTruthy();
    expect(screen.getAllByTestId("puesto-libre", { includeHiddenElements: true })).toHaveLength(3);
    await fireEvent.press(screen.getByRole("button", { name: "Quitar el 0427" }));
    expect(alQuitar).toHaveBeenCalledWith("0427");
    await fireEvent.press(screen.getByRole("button", { name: "Completar al azar" }));
    expect(alCompletar).toHaveBeenCalled();
  });

  it("con el mínimo completo ya no ofrece completar", async () => {
    await render(<NumerosElegidos numeros={["1", "2"]} minimo={2} alCompletar={() => undefined} />);
    expect(screen.getByText("Tus 2 números")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Completar al azar" })).toBeNull();
  });
});
