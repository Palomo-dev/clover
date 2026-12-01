import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { Dialogo } from "./Dialogo";

function Prueba() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton onClick={() => setAbierto(true)}>Soltar</Boton>
      <Dialogo
        abierto={abierto}
        alCerrar={() => setAbierto(false)}
        titulo="¿Soltar tus números?"
        descripcion="Los números 0427 y 0428 quedan libres."
        acciones={
          <>
            <Boton onClick={() => setAbierto(false)}>Soltar números</Boton>
            <Boton variante="texto">Seguir eligiendo</Boton>
          </>
        }
      />
    </>
  );
}

describe("Dialogo", () => {
  it("es un dialog modal con título y descripción", async () => {
    render(<Prueba />);
    await userEvent.click(screen.getByRole("button", { name: "Soltar" }));
    const dialogo = screen.getByRole("dialog", { name: "¿Soltar tus números?" });
    expect(dialogo).toHaveAttribute("aria-modal", "true");
    expect(dialogo).toHaveAccessibleDescription("Los números 0427 y 0428 quedan libres.");
    expect(dialogo.parentElement).toHaveClass("cl-velo", "cl-velo--fijo");
  });

  it("lleva el foco adentro, lo atrapa con Tab y Mayús+Tab", async () => {
    render(<Prueba />);
    await userEvent.click(screen.getByRole("button", { name: "Soltar" }));
    const cerrar = screen.getByRole("button", { name: "Cerrar" });
    expect(cerrar).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Soltar números" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Seguir eligiendo" })).toHaveFocus();
    await userEvent.tab();
    expect(cerrar).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Seguir eligiendo" })).toHaveFocus();
  });

  it("Escape cierra y el foco vuelve al botón que lo abrió", async () => {
    render(<Prueba />);
    const abrir = screen.getByRole("button", { name: "Soltar" });
    await userEvent.click(abrir);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(abrir).toHaveFocus();
  });
});
