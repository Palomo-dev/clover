import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pasarela, type MedioPago } from "./Pasarela";

const medios: MedioPago[] = [
  { clave: "pse", etiqueta: "PSE" },
  { clave: "tarjeta", etiqueta: "Tarjeta débito o crédito" },
  { clave: "nequi", etiqueta: "Nequi" },
];

const base = {
  concepto: "Boleto 0427 · Moto Yamaha MT-03 2027",
  total: "$ 80.000",
  medios,
  proveedor: "Wompi",
  alElegirMedio: () => {},
  alPagar: () => {},
};

describe("Pasarela", () => {
  it("dice quién procesa el pago, el total en mono y la línea de juego responsable", () => {
    render(<Pasarela {...base} medio="pse" />);
    expect(screen.getByRole("region", { name: "Pago procesado por Wompi" })).toBeInTheDocument();
    expect(screen.getByText("$ 80.000", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toHaveClass("cl-responsable");
  });

  it("nunca pide datos de tarjeta: no hay campos de texto", () => {
    const { container } = render(<Pasarela {...base} medio="tarjeta" />);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(container.querySelector('[autocomplete^="cc-"]')).toBeNull();
    expect(screen.getByText(/no ve ni guarda los datos de tu tarjeta/)).toBeInTheDocument();
  });

  it("elige el medio en un grupo de radio y paga con el botón de compra (verde con texto tinta)", async () => {
    const alElegirMedio = vi.fn();
    const alPagar = vi.fn();
    const { rerender } = render(<Pasarela {...base} alElegirMedio={alElegirMedio} alPagar={alPagar} />);
    const pagar = screen.getByRole("button", { name: /Ir a pagar/ });
    expect(pagar).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Nequi" }));
    expect(alElegirMedio).toHaveBeenCalledWith("nequi");

    rerender(<Pasarela {...base} medio="nequi" alElegirMedio={alElegirMedio} alPagar={alPagar} />);
    expect(screen.getByRole("radio", { name: "Nequi" })).toBeChecked();
    const listo = screen.getByRole("button", { name: "Ir a pagar $ 80.000" });
    expect(listo).toHaveClass("cl-btn--compra");
    expect(listo.querySelector(".cl-btn__dato")).toHaveTextContent("$ 80.000");
    await userEvent.click(listo);
    expect(alPagar).toHaveBeenCalled();
  });

  it("cargando: deshabilita y dice que abre la pasarela", () => {
    render(<Pasarela {...base} medio="pse" cargando />);
    expect(screen.getByRole("button", { name: "Abriendo Wompi…" })).toBeDisabled();
    expect(screen.getByRole("region")).toHaveAttribute("aria-busy", "true");
  });
});
