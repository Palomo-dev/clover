import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BandaEnsayo } from "./BandaEnsayo";

describe("BandaEnsayo", () => {
  it("dice «Ensayo» y que ninguna compra es real", () => {
    render(<BandaEnsayo />);
    const banda = screen.getByRole("status");
    expect(banda).toHaveClass("cl-banda-ensayo");
    expect(banda).toHaveTextContent("EnsayoNinguna compra es real. Los pagos son de prueba.");
  });
});
