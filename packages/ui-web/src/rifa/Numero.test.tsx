import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { estadosNumero } from "@clover/tokens";
import { LeyendaNumeros } from "./LeyendaNumeros";
import { Numero } from "./Numero";

describe("Numero", () => {
  it("libre es un botón de alternar", async () => {
    const alAlternar = vi.fn();
    render(<Numero numero="0421" alAlternar={alAlternar} />);
    const boton = screen.getByRole("button", { name: "0421", pressed: false });
    expect(boton).toHaveClass("cl-numero");
    await userEvent.click(boton);
    expect(alAlternar).toHaveBeenCalledWith("0421");
  });

  it("seleccionado: aria-pressed", () => {
    render(<Numero numero="0427" estado="seleccionado" />);
    expect(screen.getByRole("button", { name: "0427", pressed: true })).toHaveClass("is-seleccionado");
  });

  it("estático para «tu boleto» y ganador", () => {
    render(<Numero numero="0427" estado="ganador" estatico />);
    expect(screen.getByRole("img", { name: "0427, ganador" })).toHaveClass("cl-numero", "is-ganador");
  });
});

describe("Numero, estados nuevos", () => {
  it("no vendido se anuncia y no se puede elegir", async () => {
    const alAlternar = vi.fn();
    render(<Numero numero="0499" estado="no-vendido" alAlternar={alAlternar} />);
    const boton = screen.getByRole("button", { name: "0499, no vendido" });
    expect(boton).toHaveClass("is-no-vendido");
    expect(boton).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(boton);
    expect(alAlternar).not.toHaveBeenCalled();
  });

  it("«tuyo» es el mismo estado que «mio»", () => {
    render(
      <>
        <Numero numero="0431" estado="tuyo" estatico />
        <Numero numero="0432" estado="mio" estatico />
      </>,
    );
    expect(screen.getByRole("img", { name: "0431, tu boleto" })).toHaveClass("is-mio");
    expect(screen.getByRole("img", { name: "0432, tu boleto" })).toHaveClass("is-mio");
  });

  it("solo el reservado lleva reloj, y las cinco cifras van completas", () => {
    const { container } = render(
      <>
        <Numero numero="04270" estado="reservado" />
        <Numero numero="04271" estado="vendido" />
      </>,
    );
    expect(container.querySelectorAll(".cl-numero__reloj")).toHaveLength(1);
    const reservado = screen.getByRole("button", { name: "04270, reservado" });
    expect(reservado).toHaveTextContent("04270");
    expect(reservado.querySelector(".cl-numero__reloj")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("LeyendaNumeros", () => {
  it("va plegada y, abierta, lista los siete estados con su nombre completo", () => {
    const { container, rerender } = render(<LeyendaNumeros />);
    const detalles = container.querySelector("details");
    expect(detalles).not.toHaveAttribute("open");
    expect(screen.getByText("Qué significa cada número").tagName).toBe("SUMMARY");
    rerender(<LeyendaNumeros abierta />);
    expect(detalles).toHaveAttribute("open");
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(
      Object.values(estadosNumero).map((e) => e.nombre),
    );
  });

  it("cada muestra repite la forma de su estado y es decorativa", () => {
    render(<LeyendaNumeros abierta />);
    const muestra = (texto: string) => screen.getByText(texto).querySelector(".cl-numero");
    expect(muestra("Vendido")).toHaveClass("is-vendido");
    expect(muestra("No vendido")).toHaveClass("is-no-vendido");
    expect(muestra("Reservado")?.querySelector("svg")).not.toBeNull();
    expect(muestra("Tuyo")).toHaveAttribute("aria-hidden", "true");
  });

  it("con items propios explica solo esos", () => {
    render(<LeyendaNumeros abierta items={[{ estado: "seleccionado", texto: "Tu elección" }]} />);
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Tu elección"]);
  });
});
