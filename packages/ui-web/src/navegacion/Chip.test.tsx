import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./Chip";
import { Chips } from "./Chips";

describe("Chips y Chip", () => {
  it("el chip activo usa aria-pressed y la cuenta va en mono", async () => {
    const alPresionar = vi.fn();
    render(
      <Chips etiqueta="Categoría">
        <Chip seleccionado>Todas</Chip>
        <Chip cuenta={12} alPresionar={alPresionar} seleccionado={false}>
          Motos
        </Chip>
      </Chips>,
    );
    expect(screen.getByRole("group", { name: "Categoría" })).toHaveClass("cl-chips");
    expect(screen.getByRole("button", { name: "Todas", pressed: true })).toHaveClass("cl-chip");
    const motos = screen.getByRole("button", { name: "Motos 12", pressed: false });
    expect(screen.getByText("12")).toHaveClass("cl-chip__cuenta");
    await userEvent.click(motos);
    expect(alPresionar).toHaveBeenCalledOnce();
  });

  it("chip de desplegable sin aria-pressed y deshabilitado", () => {
    render(
      <>
        <Chip iconoFinal="abajo">Precio</Chip>
        <Chip deshabilitado>Sin rifas</Chip>
      </>,
    );
    expect(screen.getByRole("button", { name: "Precio" })).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Sin rifas" })).toBeDisabled();
  });

  it("sugerencias del chat", () => {
    render(
      <Chips sugerencias etiqueta="Sugerencias">
        <Chip>Ver garantías</Chip>
      </Chips>,
    );
    expect(screen.getByRole("group", { name: "Sugerencias" })).toHaveClass("cl-sugerencias");
  });
});
