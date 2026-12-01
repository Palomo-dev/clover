import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineaResponsable } from "./LineaResponsable";

describe("LineaResponsable", () => {
  it("lleva el texto obligatorio", () => {
    render(<LineaResponsable />);
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toHaveClass("cl-responsable");
  });
});
