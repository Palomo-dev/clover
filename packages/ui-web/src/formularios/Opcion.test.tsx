import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { GrupoOpciones } from "./GrupoOpciones";
import { Opcion } from "./Opcion";

function Prueba() {
  const [v, setV] = useState("natural");
  return (
    <GrupoOpciones etiqueta="Tipo de persona">
      <Opcion seleccionada={v === "natural"} alElegir={() => setV("natural")}>
        Persona natural
      </Opcion>
      <Opcion seleccionada={v === "juridica"} alElegir={() => setV("juridica")} descripcion="Con NIT">
        Persona jurídica
      </Opcion>
    </GrupoOpciones>
  );
}

describe("GrupoOpciones y Opcion", () => {
  it("radiogroup con nombre; radios con el mismo name", () => {
    render(<Prueba />);
    expect(screen.getByRole("radiogroup", { name: "Tipo de persona" })).toHaveClass("cl-campo");
    const radios = screen.getAllByRole("radio");
    expect(radios[0]).toBeChecked();
    expect(radios[0]!.getAttribute("name")).toBe(radios[1]!.getAttribute("name"));
    expect(radios[1]).toHaveAccessibleDescription("Con NIT");
  });

  it("las flechas mueven la elección (radios nativos)", async () => {
    render(<Prueba />);
    await userEvent.click(screen.getByRole("radio", { name: /Persona natural/ }));
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: /Persona jurídica/ })).toBeChecked();
  });
});
