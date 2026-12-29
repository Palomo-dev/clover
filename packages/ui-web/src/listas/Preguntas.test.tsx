import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Preguntas } from "./Preguntas";

it("cada pregunta abre su respuesta", () => {
  render(<Preguntas preguntas={[{ clave: "a", pregunta: "¿Cuándo?", respuesta: "En 10 minutos." }]} />);
  const caja = screen.getByText("¿Cuándo?").closest("details")!;
  expect(caja.open).toBe(false);
  screen.getByText("¿Cuándo?").click();
  expect(caja.open).toBe(true);
  expect(screen.getByText("En 10 minutos.")).toBeVisible();
});
