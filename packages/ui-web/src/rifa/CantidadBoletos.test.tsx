import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CantidadBoletos, NumerosElegidos } from "./CantidadBoletos";

describe("CantidadBoletos", () => {
  it("no deja bajar del mínimo de la rifa y lo dice", async () => {
    const alCambiar = vi.fn();
    render(<CantidadBoletos cantidad={5} minimo={5} maximo={100} alCambiar={alCambiar} />);
    expect(screen.getByRole("button", { name: "Quitar un boleto" })).toBeDisabled();
    expect(screen.getByText("El mínimo de esta rifa es 5")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Agregar un boleto" }));
    expect(alCambiar).toHaveBeenLastCalledWith(6);
    await userEvent.click(screen.getByRole("button", { name: "10 boletos" }));
    expect(alCambiar).toHaveBeenLastCalledWith(10);
  });

  it("si quedan menos que el mínimo, se venden sueltos", () => {
    render(<CantidadBoletos cantidad={2} minimo={5} maximo={3} alCambiar={() => undefined} />);
    expect(screen.getByRole("button", { name: "Quitar un boleto" })).toBeEnabled();
    expect(screen.queryByText(/El mínimo/)).toBeNull();
  });

  it("no pasa del máximo ni ofrece atajos que no caben", () => {
    render(<CantidadBoletos cantidad={12} maximo={12} alCambiar={() => undefined} />);
    expect(screen.getByRole("button", { name: "Agregar un boleto" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "20 boletos" })).toBeNull();
  });
});

describe("NumerosElegidos", () => {
  it("dice cuántos llevas, deja los puestos que faltan y completa al azar", async () => {
    const alCompletar = vi.fn();
    const alQuitar = vi.fn();
    const { container } = render(<NumerosElegidos numeros={["0427", "1180"]} minimo={5} alCompletar={alCompletar} alQuitar={alQuitar} />);
    expect(screen.getByText("Llevas 2 de 5")).toBeInTheDocument();
    expect(container.querySelectorAll(".cl-elegidos__hueco")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Completar al azar" }));
    expect(alCompletar).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Quitar el 0427" }));
    expect(alQuitar).toHaveBeenCalledWith("0427");
  });

  it("completo no ofrece completar", () => {
    render(<NumerosElegidos numeros={["1", "2"]} minimo={2} alCompletar={() => undefined} />);
    expect(screen.getByText("Tus 2 números")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
