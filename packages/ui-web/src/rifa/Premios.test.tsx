import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BloqueCombo, ListaPremios } from "./Premios";

describe("Combo", () => {
  it("aclara que una sola persona gana todo", () => {
    render(<BloqueCombo cantidad={3} />);
    expect(screen.getByRole("heading", { name: "Una persona gana los 3" })).toBeInTheDocument();
    expect(screen.getByText("Con un solo boleto. No se reparten.")).toBeInTheDocument();
  });

  it("lista cada premio con su valor", () => {
    render(<ListaPremios premios={[{ clave: "a", nombre: "Moto", valor: "$ 18.000.000" }, { clave: "b", nombre: "Celular", detalle: "Nuevo" }]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("$ 18.000.000")).toBeInTheDocument();
  });
});
