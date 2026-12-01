import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AreaTexto } from "./AreaTexto";
import { Campo } from "./Campo";

describe("AreaTexto", () => {
  it("se enlaza con el Campo", () => {
    render(
      <Campo etiqueta="Describe el premio" ayuda="Sin promesas ni frases como «gana seguro».">
        <AreaTexto defaultValue="Moto Yamaha MT-03" filas={4} />
      </Campo>,
    );
    const area = screen.getByRole("textbox", { name: "Describe el premio" });
    expect(area.tagName).toBe("TEXTAREA");
    expect(area).toHaveAccessibleDescription(/Sin promesas/);
  });
});
