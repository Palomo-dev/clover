import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cargando } from "./Cargando";

describe("Cargando", () => {
  it("es un status con el símbolo que gira (decorativo) y el texto en mono", () => {
    const { container } = render(<Cargando texto="Cargando rifas" />);
    expect(screen.getByRole("status", { name: "Cargando rifas" })).toHaveClass("cl-cargando");
    const simbolo = container.querySelector("img");
    expect(simbolo).toHaveClass("cl-giro");
    expect(simbolo).toHaveAttribute("alt", "");
    expect(screen.getByText("Cargando rifas")).toHaveClass("cl-cargando__texto");
  });
});
