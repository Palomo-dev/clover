import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { Aviso } from "./Aviso";
import { Cuenta } from "./Cuenta";

describe("Aviso", () => {
  it("info es status, con ícono en caja y cuenta", () => {
    render(
      <Aviso icono="reloj">
        Tu reserva vence en <Cuenta>09:42</Cuenta>.
      </Aviso>,
    );
    const aviso = screen.getByRole("status");
    expect(aviso).toHaveClass("cl-aviso");
    expect(aviso).not.toHaveClass("cl-aviso--info");
    expect(aviso.querySelector(".cl-aviso__icono svg")).toHaveClass("cl-icono--20");
    expect(screen.getByText("09:42")).toHaveClass("cl-cuenta");
  });

  it("éxito con título en negrita", () => {
    render(
      <Aviso tono="exito" titulo="Pago aprobado.">
        Tu boleto N.º 0427 ya está a tu nombre.
      </Aviso>,
    );
    expect(screen.getByRole("status")).toHaveClass("cl-aviso--exito");
    expect(screen.getByText("Pago aprobado.").tagName).toBe("B");
  });

  it("alerta es role=alert y su texto no va en rojo", () => {
    render(<Aviso tono="alerta" titulo="El premio vale menos del 40 %." accion={<Boton variante="texto">Ajustar</Boton>} />);
    const alerta = screen.getByRole("alert");
    expect(alerta).toHaveClass("cl-aviso--alerta");
    expect(alerta.querySelector(".cl-texto-error")).toBeNull();
    expect(screen.getByRole("button", { name: "Ajustar" }).parentElement).toHaveClass("cl-aviso__cuerpo");
  });
});
