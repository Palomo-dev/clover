import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelloGarantias } from "./SelloGarantias";

describe("SelloGarantias", () => {
  it("sin nivel promete lo mínimo: Verificada por Clover", () => {
    const { container } = render(<SelloGarantias />);
    expect(container.firstChild).toHaveTextContent("Verificada por Clover");
    expect(container.firstChild).toHaveClass("cl-sello--verificada");
  });

  it("con las cinco dice 5 garantías y la resolución", () => {
    const { container } = render(<SelloGarantias nivel="cinco" resolucion="Res. 0000 de 2026" />);
    expect(container.firstChild).toHaveTextContent("5 garantías · Res. 0000 de 2026");
    expect(container.firstChild).toHaveClass("cl-sello--cinco");
  });

  it("una rifa sin autorización nunca muestra una resolución ni promete de más", () => {
    const { container } = render(<SelloGarantias nivel="verificada" resolucion="Res. 0000 de 2026" />);
    expect(container.textContent).not.toMatch(/Res\.|5|legal|autorizada|oficial|Coljuegos/i);
    expect(screen.queryByText(/Res\./)).toBeNull();
  });
});
