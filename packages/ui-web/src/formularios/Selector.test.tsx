import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";
import { Selector } from "./Selector";

describe("Selector", () => {
  it("lista las opciones y avisa el cambio", async () => {
    const alCambiar = vi.fn();
    render(
      <Campo etiqueta="Categoría">
        <Selector
          opciones={[
            { valor: "motos", etiqueta: "Motos" },
            { valor: "tecnologia", etiqueta: "Tecnología" },
          ]}
          defaultValue="motos"
          alCambiar={alCambiar}
        />
      </Campo>,
    );
    const lista = screen.getByRole("combobox", { name: "Categoría" });
    await userEvent.selectOptions(lista, "tecnologia");
    expect(alCambiar).toHaveBeenCalledWith("tecnologia");
  });
});
