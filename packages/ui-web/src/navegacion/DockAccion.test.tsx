import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Boton } from "../base/Boton";
import { LineaResponsable } from "../estados/LineaResponsable";
import { DockAccion } from "./DockAccion";

const boton = (
  <Boton variante="compra" grande dato="$ 160.000">
    Comprar
  </Boton>
);

function Prueba() {
  const [numeros, setNumeros] = useState(["0003", "0427"]);
  return (
    <DockAccion
      data-testid="dock"
      fichas={numeros.map((n) => ({ clave: n, texto: n }))}
      alQuitarFicha={(clave) => setNumeros((v) => v.filter((n) => n !== clave))}
    >
      {boton}
    </DockAccion>
  );
}

describe("DockAccion", () => {
  it("el botón va sobre vidrio claro y el precio, dentro del botón", () => {
    render(<DockAccion data-testid="dock">{boton}</DockAccion>);
    const comprar = screen.getByRole("button", { name: "Comprar $ 160.000" });
    expect(comprar.closest(".cl-vidrio")).toHaveClass("cl-vidrio--claro", "cl-vidrio--dock");
    expect(screen.getByText("$ 160.000").closest("button")).toBe(comprar);
    expect(screen.getByTestId("dock")).not.toHaveClass("cl-dock--fijo");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("la línea legal queda fuera del vidrio", () => {
    render(
      <DockAccion fijo modo="oscuro" legal={<LineaResponsable />} data-testid="dock">
        {boton}
      </DockAccion>,
    );
    const legal = screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones");
    expect(legal.closest(".cl-vidrio")).toBeNull();
    expect(legal.parentElement).toHaveClass("cl-dock__legal", "cl-negativo");
    expect(screen.getByTestId("dock")).toHaveClass("cl-dock--fijo", "cl-dock--oscuro");
  });

  it("cada ficha se quita con un botón que dice cuál", async () => {
    const alQuitarFicha = vi.fn();
    render(
      <DockAccion
        fichas={[
          { clave: "a", texto: "0003" },
          { clave: "b", texto: "0427", etiqueta: "Soltar el 0427" },
        ]}
        alQuitarFicha={alQuitarFicha}
        nota="Guardamos tus números 10 minutos"
      >
        {boton}
      </DockAccion>,
    );
    expect(within(screen.getByRole("list", { name: "Elegidos" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Guardamos tus números 10 minutos")).toHaveClass("cl-dock__nota");
    await userEvent.click(screen.getByRole("button", { name: "Quitar el 0003" }));
    expect(alQuitarFicha).toHaveBeenCalledExactlyOnceWith("a");
    expect(screen.getByRole("button", { name: "Soltar el 0427" })).toBeInTheDocument();
  });

  it("sin alQuitarFicha las fichas solo se leen", () => {
    render(<DockAccion fichas={[{ clave: "a", texto: "0003" }]}>{boton}</DockAccion>);
    expect(screen.getByText("0003")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quitar/ })).toBeNull();
  });

  it("al quitar una ficha el foco no se pierde: va a la vecina y al final al dock", async () => {
    render(<Prueba />);
    await userEvent.click(screen.getByRole("button", { name: "Quitar el 0003" }));
    expect(screen.queryByText("0003")).toBeNull();
    expect(screen.getByRole("button", { name: "Quitar el 0427" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByTestId("dock")).toHaveFocus();
  });
});
