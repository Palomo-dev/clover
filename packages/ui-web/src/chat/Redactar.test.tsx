import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Redactar } from "./Redactar";

describe("Redactar", () => {
  it("envía con Enter y vacía; el botón de enviar se apaga sin texto", async () => {
    const alEnviar = vi.fn();
    function Prueba() {
      const [v, setV] = useState("");
      return (
        <Redactar
          valor={v}
          alCambiar={setV}
          alEnviar={(t) => {
            alEnviar(t);
            setV("");
          }}
          alAdjuntar={() => undefined}
        />
      );
    }
    render(<Prueba />);
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Adjuntar" })).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Mensaje" }), "¿Cuándo es el sorteo?{Enter}");
    expect(alEnviar).toHaveBeenCalledWith("¿Cuándo es el sorteo?");
    expect(screen.getByRole("textbox", { name: "Mensaje" })).toHaveValue("");
  });
});
