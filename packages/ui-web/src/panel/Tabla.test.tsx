import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Tabla, type ColumnaTabla, type FilaTabla } from "./Tabla";

const columnas: ColumnaTabla[] = [
  { clave: "codigo", titulo: "Código", mono: true },
  { clave: "rifa", titulo: "Rifa", principal: true },
  { clave: "premio", titulo: "Premio", alineacion: "fin", mono: true },
];

const filas: FilaTabla[] = [
  { clave: "RF-0001", celdas: { codigo: "RF-0001", rifa: "Moto Yamaha MT-03 2027", premio: "$ 32.000.000" }, subs: { premio: "1.000 × $ 80.000" } },
  { clave: "RF-0002", celdas: { codigo: "RF-0002", rifa: "iPhone 17 Pro", premio: "$ 6.200.000" } },
  { clave: "RF-0003", celdas: { codigo: "RF-0003", rifa: "Nevera Samsung 400 L", premio: "$ 2.400.000" } },
];

describe("Tabla", () => {
  it("tiene nombre accesible y encabezados de columna con scope", () => {
    render(<Tabla etiqueta="Rifas por revisar" columnas={columnas} filas={filas} />);
    const tabla = screen.getByRole("table", { name: /Rifas por revisar/ });
    const encabezados = within(tabla).getAllByRole("columnheader");
    expect(encabezados.map((th) => th.textContent)).toEqual(["Código", "Rifa", "Premio"]);
    encabezados.forEach((th) => expect(th).toHaveAttribute("scope", "col"));
    expect(tabla).toHaveClass("cl-tabla");
  });

  it("pone los datos en mono sin partir y alinea los montos a la derecha", () => {
    render(<Tabla etiqueta="Rifas" columnas={columnas} filas={filas} />);
    const monto = screen.getByText("$ 32.000.000");
    expect(monto).toHaveClass("cl-tabla__dato");
    expect(monto.closest("td")).toHaveClass("cl-tabla__num");
    expect(screen.getByText("1.000 × $ 80.000")).toHaveClass("cl-tabla__sub", "cl-mono");
  });

  it("sin alElegir es una tabla estática, sin filas enfocables", () => {
    render(<Tabla etiqueta="Rifas" columnas={columnas} filas={filas} />);
    const fila = screen.getByText("RF-0001").closest("tr");
    expect(fila).not.toHaveAttribute("tabindex");
    expect(fila).not.toHaveAttribute("aria-selected");
  });

  it("marca la fila elegida con aria-selected y la deja como única parada de Tab", () => {
    render(<Tabla etiqueta="Rifas" columnas={columnas} filas={filas} seleccionada="RF-0002" alElegir={() => {}} />);
    const elegidas = screen.getAllByRole("row", { selected: true });
    expect(elegidas).toHaveLength(1);
    expect(elegidas[0]).toHaveTextContent("iPhone 17 Pro");
    expect(elegidas[0]).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("RF-0001").closest("tr")).toHaveAttribute("tabindex", "-1");
  });

  it("se recorre con flechas, Inicio y Fin y elige con Enter, Espacio o clic", async () => {
    const usuario = userEvent.setup();
    const alElegir = vi.fn();
    render(<Tabla etiqueta="Rifas" columnas={columnas} filas={filas} seleccionada="RF-0001" alElegir={alElegir} />);

    await usuario.tab();
    const primera = screen.getByText("RF-0001").closest("tr");
    expect(primera).toHaveFocus();

    await usuario.keyboard("{ArrowDown}");
    expect(screen.getByText("RF-0002").closest("tr")).toHaveFocus();
    await usuario.keyboard("{End}");
    expect(screen.getByText("RF-0003").closest("tr")).toHaveFocus();
    await usuario.keyboard("{ArrowDown}");
    expect(screen.getByText("RF-0003").closest("tr")).toHaveFocus();
    await usuario.keyboard("{Enter}");
    expect(alElegir).toHaveBeenLastCalledWith(filas[2]);
    await usuario.keyboard("{Home}");
    await usuario.keyboard(" ");
    expect(alElegir).toHaveBeenLastCalledWith(filas[0]);

    await usuario.click(screen.getByText("iPhone 17 Pro"));
    expect(alElegir).toHaveBeenLastCalledWith(filas[1]);
  });

  it("muestra el contenido vacío en una sola celda", () => {
    render(<Tabla etiqueta="Rifas" columnas={columnas} filas={[]} vacio="No hay rifas por revisar" />);
    const celda = screen.getByText("No hay rifas por revisar").closest("td");
    expect(celda).toHaveAttribute("colspan", "3");
  });
});
