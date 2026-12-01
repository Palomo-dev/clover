import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Interruptor } from "./Interruptor";

describe("Interruptor", () => {
  it("es un switch con su etiqueta y cambia con Espacio", async () => {
    const alCambiar = vi.fn();
    render(<Interruptor etiqueta="Avisarme el día del sorteo" activo={false} alCambiar={alCambiar} />);
    const interruptor = screen.getByRole("switch", { name: "Avisarme el día del sorteo" });
    expect(interruptor).toHaveClass("cl-interruptor");
    expect(interruptor).not.toBeChecked();
    interruptor.focus();
    await userEvent.keyboard(" ");
    expect(alCambiar).toHaveBeenCalledWith(true);
  });

  it("activo y deshabilitado", () => {
    render(<Interruptor etiqueta="Sonido" activo alCambiar={() => undefined} deshabilitado />);
    const interruptor = screen.getByRole("switch", { name: "Sonido" });
    expect(interruptor).toBeChecked();
    expect(interruptor).toBeDisabled();
  });
});
