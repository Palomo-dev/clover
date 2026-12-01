import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LeyendaNumeros } from "./LeyendaNumeros";
import { Numero } from "./Numero";

describe("Numero", () => {
  it("libre es un botón de alternar de 48 px en mono", async () => {
    const alAlternar = vi.fn();
    render(<Numero numero="0421" alAlternar={alAlternar} />);
    const boton = screen.getByRole("button", { name: "0421", pressed: false });
    expect(boton).toHaveClass("cl-numero");
    await userEvent.click(boton);
    expect(alAlternar).toHaveBeenCalledWith("0421");
  });

  it("seleccionado: verde con texto negro, aria-pressed", () => {
    render(<Numero numero="0427" estado="seleccionado" />);
    expect(screen.getByRole("button", { name: "0427", pressed: true })).toHaveClass("is-seleccionado");
  });

  it("estático para «tu boleto» y ganador", () => {
    render(<Numero numero="0427" estado="ganador" estatico />);
    expect(screen.getByRole("img", { name: "0427, ganador" })).toHaveClass("cl-numero", "is-ganador");
  });
});

describe("LeyendaNumeros", () => {
  it("lista los cuatro estados con su muestra decorativa", () => {
    render(<LeyendaNumeros />);
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Disponible", "Reservado", "Vendido", "Tu elección"]);
  });
});
