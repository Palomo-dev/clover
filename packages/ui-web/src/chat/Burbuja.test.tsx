import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Burbuja } from "./Burbuja";

describe("Burbuja", () => {
  it("propia con la hora en mono", () => {
    render(
      <Burbuja tipo="propia" hora="10:41">
        Hola. ¿La moto viene con SOAT?
      </Burbuja>,
    );
    expect(screen.getByText("10:41")).toHaveClass("cl-burbuja__hora");
    expect(screen.getByText("10:41").parentElement).toHaveClass("cl-burbuja", "cl-burbuja--propia");
  });

  it("el asistente siempre se identifica como IA", () => {
    render(<Burbuja tipo="asistente">Te quedan 360 boletos.</Burbuja>);
    expect(screen.getByText("Asistente de Clover")).toHaveClass("cl-burbuja__autor");
    expect(screen.getByTitle("Inteligencia artificial")).toHaveTextContent("IA");
  });

  it("la automática va marcada", () => {
    render(<Burbuja tipo="automatica">Sí. Se entrega con SOAT.</Burbuja>);
    expect(screen.getByText("Respuesta automática").parentElement).toHaveClass("cl-burbuja--automatica");
  });
});
