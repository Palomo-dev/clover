import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { Perfil } from "./Perfil";

describe("Perfil", () => {
  it("tarjeta de rifador con insignia, alias y cifras en mono sin abreviar", () => {
    render(
      <Perfil
        nombre="Motos del Valle S.A.S."
        rifador
        verificado
        usuario="@motosdelvalle · Cali"
        cifras={[
          { valor: 12, etiqueta: "Rifas realizadas" },
          { valor: 3480, etiqueta: "Seguidores" },
        ]}
        acciones={<Boton>Seguir</Boton>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Motos del Valle S.A.S." })).toHaveClass("cl-perfil__nombre");
    expect(screen.getByText("Rifador verificado")).toHaveClass("cl-verificado");
    expect(screen.getByText("3.480").tagName).toBe("B");
    expect(screen.getByText("@motosdelvalle · Cali")).toHaveClass("cl-perfil__alias");
    expect(screen.getByRole("article")).toHaveClass("cl-perfil");
  });

  it("variante fila", () => {
    const { container } = render(<Perfil variante="fila" nombre="Motos del Valle S.A.S." rifador verificado />);
    expect(container.firstElementChild).toHaveClass("cl-perfil", "cl-perfil--fila");
    expect(screen.getByText("Verificado")).toBeInTheDocument();
  });
});
