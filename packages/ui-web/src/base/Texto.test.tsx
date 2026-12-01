import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Negativo } from "./Negativo";
import { Texto } from "./Texto";

describe("Texto", () => {
  it("usa el elemento y la clase del nivel", () => {
    render(<Texto nivel="h2">Moto Yamaha MT-03 2027</Texto>);
    expect(screen.getByRole("heading", { level: 2, name: "Moto Yamaha MT-03 2027" })).toHaveClass("cl-h2");
  });

  it("un dato va en mono y sin partirse", () => {
    render(<Texto nivel="dato">$ 80.000</Texto>);
    const dato = screen.getByText("$ 80.000");
    expect(dato.tagName).toBe("P");
    expect(dato).toHaveClass("cl-dato", "cl-sin-partir");
  });

  it("mono a otro tamaño suma cl-mono", () => {
    render(
      <Texto nivel="h2" mono como="span">
        $ 32.000.000
      </Texto>,
    );
    expect(screen.getByText("$ 32.000.000")).toHaveClass("cl-h2", "cl-mono", "cl-sin-partir");
  });

  it("el tono verde es Verde Texto, no Verde Trébol", () => {
    render(<Texto tono="verde">Autorizada</Texto>);
    expect(screen.getByText("Autorizada")).toHaveClass("cl-texto-verde");
  });
});

describe("Negativo", () => {
  it("envuelve en cl-negativo", () => {
    render(<Negativo data-testid="n">Hola</Negativo>);
    expect(screen.getByTestId("n")).toHaveClass("cl-negativo");
  });
});
