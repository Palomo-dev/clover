import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Verificado } from "./Verificado";

describe("Verificado", () => {
  it("muestra el texto en Verde Texto", () => {
    render(<Verificado etiqueta="Rifador verificado" />);
    expect(screen.getByText("Rifador verificado")).toHaveClass("cl-verificado");
  });

  it("solo ícono conserva el nombre accesible", () => {
    render(<Verificado soloIcono />);
    expect(screen.getByRole("img", { name: "Rifador verificado" })).toBeInTheDocument();
  });
});
