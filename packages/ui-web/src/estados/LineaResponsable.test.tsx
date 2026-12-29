import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineaResponsable, TEXTO_RESPONSABLE } from "./LineaResponsable";

describe("LineaResponsable", () => {
  it("lleva el texto obligatorio", () => {
    render(<LineaResponsable />);
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toHaveClass("cl-responsable");
    // Espacio duro antes de cada «·»: el corte de línea cae después del punto.
    expect(TEXTO_RESPONSABLE.match(/.·/gu)).toEqual(["\u00A0·", "\u00A0·"]);
  });
});
