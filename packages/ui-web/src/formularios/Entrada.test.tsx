import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";
import { Entrada } from "./Entrada";

describe("Entrada", () => {
  it("es controlada con valor y alCambiar", async () => {
    const alCambiar = vi.fn();
    function Prueba() {
      const [v, setV] = useState("");
      return (
        <Campo etiqueta="Nombre completo">
          <Entrada
            valor={v}
            alCambiar={(x) => {
              setV(x);
              alCambiar(x);
            }}
          />
        </Campo>
      );
    }
    render(<Prueba />);
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre completo" }), "Laura");
    expect(alCambiar).toHaveBeenLastCalledWith("Laura");
    expect(screen.getByRole("textbox")).toHaveValue("Laura");
  });

  it("prefijo y sufijo en mono, valor en mono", () => {
    render(
      <Campo etiqueta="Valor del premio">
        <Entrada mono prefijo="$" sufijo="COP" defaultValue="32.000.000" tipo="numero" />
      </Campo>,
    );
    const entrada = screen.getByRole("textbox", { name: "Valor del premio" });
    expect(entrada).toHaveAttribute("inputmode", "numeric");
    expect(entrada.parentElement).toHaveClass("cl-entrada", "cl-entrada--mono");
    expect(screen.getByText("$")).toHaveClass("cl-entrada__prefijo");
    expect(screen.getByText("COP")).toHaveClass("cl-entrada__sufijo");
  });

  it("tipos: correo, teléfono, clave y buscar", () => {
    render(
      <>
        <Entrada tipo="correo" aria-label="Correo" />
        <Entrada tipo="telefono" aria-label="Celular" />
        <Entrada tipo="buscar" icono="buscar" aria-label="Buscar" />
      </>,
    );
    expect(screen.getByRole("textbox", { name: "Correo" })).toHaveAttribute("type", "email");
    expect(screen.getByRole("textbox", { name: "Celular" })).toHaveAttribute("type", "tel");
    expect(screen.getByRole("searchbox", { name: "Buscar" })).toBeInTheDocument();
  });

  it("la de buscar es píldora, por el tipo o por el ícono", () => {
    render(
      <>
        <Entrada tipo="buscar" aria-label="Por tipo" />
        <Entrada icono="buscar" aria-label="Por ícono" />
        <Entrada aria-label="Nombre" />
      </>,
    );
    expect(screen.getByLabelText("Por tipo").parentElement).toHaveClass("cl-entrada--buscar");
    expect(screen.getByLabelText("Por ícono").parentElement).toHaveClass("cl-entrada--buscar");
    expect(screen.getByLabelText("Nombre").parentElement).not.toHaveClass("cl-entrada--buscar");
  });

  it("error sin Campo marca aria-invalid", () => {
    render(<Entrada error aria-label="Cédula" />);
    expect(screen.getByRole("textbox", { name: "Cédula" })).toHaveAttribute("aria-invalid", "true");
  });
});
