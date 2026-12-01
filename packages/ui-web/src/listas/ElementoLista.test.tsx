import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ElementoLista } from "./ElementoLista";

describe("ElementoLista", () => {
  it("fila fija sin flecha cuando no navega", () => {
    const { container } = render(<ElementoLista titulo="Lotería" detalle="Medellín" />);
    expect(container.firstElementChild).toHaveClass("cl-lista__fila");
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByText("Medellín").tagName).toBe("SMALL");
  });
});
