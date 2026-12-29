import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cuenta } from "./Cuenta";

describe("Cuenta", () => {
  it("tiempo con ícono y versión grande", () => {
    render(
      <Cuenta icono="reloj" grande>
        09:42
      </Cuenta>,
    );
    const cuenta = screen.getByText("09:42");
    expect(cuenta).toHaveClass("cl-cuenta", "cl-cuenta--grande");
    expect(cuenta.querySelector("svg")).toHaveClass("cl-icono--16");
  });

  it("lleva el reloj aunque no se pida: la reserva no se dice solo con color", () => {
    render(<Cuenta>09:42</Cuenta>);
    expect(screen.getByText("09:42").querySelector("svg")).not.toBeNull();
  });
});
