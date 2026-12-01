import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CuadriculaNumeros, type NumeroCuadricula } from "./CuadriculaNumeros";

const numeros: NumeroCuadricula[] = [
  { numero: "0400", estado: "vendido" },
  { numero: "0401", estado: "libre" },
  { numero: "0402", estado: "reservado" },
  { numero: "0403", estado: "libre" },
  { numero: "0404", estado: "seleccionado" },
  { numero: "0405", estado: "libre" },
  { numero: "0406", estado: "libre" },
  { numero: "0407", estado: "libre" },
];

describe("CuadriculaNumeros", () => {
  it("es un grid con filas y celdas, y una sola parada de Tab", () => {
    render(<CuadriculaNumeros numeros={numeros} alAlternar={() => undefined} etiqueta="Números de la rifa" columnas={3} />);
    const grid = screen.getByRole("grid", { name: "Números de la rifa" });
    expect(grid).toHaveClass("cl-numeros");
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getAllByRole("gridcell")).toHaveLength(8);
    const conTab = screen.getAllByRole("button").filter((b) => b.tabIndex === 0);
    expect(conTab).toHaveLength(1);
    expect(conTab[0]).toHaveTextContent("0404");
  });

  it("flechas, Inicio y Fin mueven el foco; Enter elige", async () => {
    const alAlternar = vi.fn();
    render(<CuadriculaNumeros numeros={numeros} alAlternar={alAlternar} etiqueta="Números" columnas={3} />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "0404", pressed: true })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "0405" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: "0405" })).toHaveFocus(); // no hay fila debajo en esa columna
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: "0402, reservado" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("button", { name: "0400, vendido" })).toHaveFocus();
    await userEvent.keyboard("{Control>}{End}{/Control}");
    expect(screen.getByRole("button", { name: "0407" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(alAlternar).toHaveBeenCalledWith("0407");
  });

  it("los vendidos y reservados no se eligen pero se pueden recorrer", async () => {
    const alAlternar = vi.fn();
    render(<CuadriculaNumeros numeros={numeros} alAlternar={alAlternar} etiqueta="Números" columnas={3} />);
    const vendido = screen.getByRole("button", { name: "0400, vendido" });
    expect(vendido).toHaveAttribute("aria-disabled", "true");
    expect(vendido).toHaveClass("is-vendido");
    await userEvent.click(vendido);
    expect(alAlternar).not.toHaveBeenCalled();
  });
});
