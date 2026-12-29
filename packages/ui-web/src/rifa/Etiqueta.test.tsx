import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Etiqueta } from "./Etiqueta";

describe("Etiqueta", () => {
  it.each(["activa", "ganador", "exito", "pendiente", "neutra", "alerta", "dato"] as const)("tono %s", (tono) => {
    render(<Etiqueta tono={tono}>Estado</Etiqueta>);
    expect(screen.getByText("Estado")).toHaveClass("cl-etiqueta", `cl-etiqueta--${tono}`);
  });

  it("dice el estado con palabra e ícono de 16", () => {
    render(
      <Etiqueta tono="alerta" icono="error-circulo">
        Rechazado
      </Etiqueta>,
    );
    const etiqueta = screen.getByText("Rechazado");
    expect(etiqueta.querySelector("svg")).toHaveClass("cl-icono--16");
  });

  it("la de alerta siempre lleva ícono", () => {
    render(<Etiqueta tono="alerta">Riesgo alto</Etiqueta>);
    expect(screen.getByText("Riesgo alto").querySelector("svg")).not.toBeNull();
  });
});
