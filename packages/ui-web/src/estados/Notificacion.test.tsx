import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Notificacion } from "./Notificacion";

describe("Notificacion", () => {
  it("cápsula negra con role=status", () => {
    render(<Notificacion>Enlace copiado</Notificacion>);
    expect(screen.getByRole("status")).toHaveClass("cl-toast");
    expect(screen.getByRole("status")).toHaveTextContent("Enlace copiado");
  });

  it("con cierre accesible", async () => {
    const alCerrar = vi.fn();
    render(<Notificacion alCerrar={alCerrar}>Número soltado</Notificacion>);
    await userEvent.click(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });
});
