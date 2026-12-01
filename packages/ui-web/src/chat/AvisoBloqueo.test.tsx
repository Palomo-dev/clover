import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvisoBloqueo } from "./AvisoBloqueo";
import { DatoOculto } from "./DatoOculto";

describe("AvisoBloqueo", () => {
  it("es una nota con candado", () => {
    render(
      <AvisoBloqueo>
        <b>Ocultamos un número de teléfono.</b> Por tu seguridad, habla y paga solo dentro de Clover.
      </AvisoBloqueo>,
    );
    const nota = screen.getByRole("note");
    expect(nota).toHaveClass("cl-chat__bloqueo");
    expect(nota.querySelector("svg")).toHaveClass("cl-icono--20");
  });
});

describe("DatoOculto", () => {
  it("dice «número oculto» por defecto", () => {
    render(<DatoOculto />);
    expect(screen.getByText("número oculto")).toHaveClass("cl-dato-oculto");
  });
});
