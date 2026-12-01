import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icono } from "./Icono";
import { Logo } from "./Logo";

describe("Icono", () => {
  it("es decorativo sin etiqueta", () => {
    const { container } = render(<Icono nombre="boleto" />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("cl-icono");
  });

  it("con etiqueta es una imagen accesible y respeta el tamaño", () => {
    render(<Icono nombre="verificado" etiqueta="Verificado" tamano={16} />);
    expect(screen.getByRole("img", { name: "Verificado" })).toHaveClass("cl-icono--16");
  });
});

describe("Logo", () => {
  it("usa el archivo original con texto alternativo y proporción correcta", () => {
    render(<Logo variante="horizontal_positivo" alto={28} />);
    const img = screen.getByRole("img", { name: "Clover" });
    expect(img.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
    expect(Number(img.getAttribute("width"))).toBeGreaterThan(60);
  });
});
