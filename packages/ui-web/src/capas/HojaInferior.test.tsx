import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { HojaInferior } from "./HojaInferior";

function Prueba() {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Boton onClick={() => setAbierta(true)}>Comprar</Boton>
      <HojaInferior abierta={abierta} alCerrar={() => setAbierta(false)} titulo="Confirma tu compra">
        <Boton variante="compra" bloque dato="$ 160.000">
          Pagar
        </Boton>
      </HojaInferior>
    </>
  );
}

describe("HojaInferior", () => {
  it("abre como dialog modal (cl-hoja sobre cl-velo) con el foco adentro", async () => {
    render(<Prueba />);
    await userEvent.click(screen.getByRole("button", { name: "Comprar" }));
    const hoja = screen.getByRole("dialog", { name: "Confirma tu compra" });
    expect(hoja).toHaveClass("cl-hoja");
    expect(hoja.parentElement).toHaveClass("cl-velo");
    expect(screen.getByRole("button", { name: "Pagar $ 160.000" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Pagar $ 160.000" })).toHaveFocus();
  });

  it("Escape cierra y devuelve el foco", async () => {
    render(<Prueba />);
    const abrir = screen.getByRole("button", { name: "Comprar" });
    await userEvent.click(abrir);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(abrir).toHaveFocus();
  });

  it("en línea (maquetas) no es modal", () => {
    render(
      <HojaInferior enLinea abierta alCerrar={() => undefined} titulo="Confirma tu compra">
        <p>Resumen</p>
      </HojaInferior>,
    );
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-modal");
  });
});
