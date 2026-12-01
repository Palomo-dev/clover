import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Resumen } from "./Resumen";

describe("Resumen", () => {
  it("lista de definiciones con total y valores en dd", () => {
    render(
      <Resumen
        filas={[
          { etiqueta: "Números", valor: "0427 · 0428" },
          { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
        ]}
        total={{ etiqueta: "Total", valor: "$ 160.000" }}
      />,
    );
    expect(screen.getByText("0427 · 0428").tagName).toBe("DD");
    expect(screen.getByText("Total").parentElement).toHaveClass("cl-resumen__fila", "cl-resumen__total");
    expect(screen.getAllByRole("definition")).toHaveLength(3);
  });
});
