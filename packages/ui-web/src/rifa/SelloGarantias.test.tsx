import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelloGarantias } from "./SelloGarantias";

describe("SelloGarantias", () => {
  it("compacto: Garantías 5/5 con la cuenta en mono", () => {
    render(<SelloGarantias />);
    expect(screen.getByText("5/5")).toHaveClass("cl-sello__cuenta");
    expect(screen.getByText("5/5").parentElement).toHaveClass("cl-sello");
  });

  it("con resolución dice Autorizada", () => {
    render(<SelloGarantias resolucion="Res. 0000 de 2026" />);
    expect(screen.getByText("Res. 0000 de 2026").parentElement).toHaveTextContent("Autorizada · Res. 0000 de 2026");
  });
});
