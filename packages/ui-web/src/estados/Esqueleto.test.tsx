import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Esqueleto } from "./Esqueleto";

describe("Esqueleto", () => {
  it("por defecto es una línea de texto decorativa", () => {
    const { container } = render(<Esqueleto ancho="50%" />);
    const linea = container.firstElementChild!;
    expect(linea).toHaveClass("cl-esqueleto", "cl-esqueleto--texto");
    expect(linea).toHaveStyle({ width: "50%" });
    expect(linea).toHaveAttribute("aria-hidden", "true");
  });
});
