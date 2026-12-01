import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Casilla } from "./Casilla";

describe("Casilla", () => {
  it("checkbox con su texto como etiqueta; toda la fila es tocable", async () => {
    const alCambiar = vi.fn();
    render(
      <Casilla marcada={false} alCambiar={alCambiar}>
        Declaro que soy mayor de 18 años.
      </Casilla>,
    );
    const casilla = screen.getByRole("checkbox", { name: "Declaro que soy mayor de 18 años." });
    expect(casilla.closest("label")).toHaveClass("cl-casilla");
    await userEvent.click(screen.getByText("Declaro que soy mayor de 18 años."));
    expect(alCambiar).toHaveBeenCalledWith(true);
  });

  it("con error: aria-invalid, descripción y is-error", () => {
    render(
      <Casilla marcada={false} alCambiar={() => undefined} error="Necesitamos esta autorización para verificarte.">
        Autorizo el tratamiento de mis datos biométricos.
      </Casilla>,
    );
    const casilla = screen.getByRole("checkbox", { name: /Autorizo/ });
    expect(casilla).toHaveAttribute("aria-invalid", "true");
    expect(casilla).toHaveAccessibleDescription("Necesitamos esta autorización para verificarte.");
    expect(casilla.closest("label")).toHaveClass("is-error");
  });
});
