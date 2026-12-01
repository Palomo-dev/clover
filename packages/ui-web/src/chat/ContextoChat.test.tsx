import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ContextoChat } from "./ContextoChat";

describe("ContextoChat", () => {
  it("enlace a la rifa con datos en mono", () => {
    render(<ContextoChat titulo="Moto Yamaha MT-03 2027" detalle="$ 80.000 · 15/01/2027" href="/rifas/1" />);
    const enlace = screen.getByRole("link", { name: /Moto Yamaha MT-03 2027/ });
    expect(enlace).toHaveClass("cl-chat__contexto");
    expect(screen.getByText("$ 80.000 · 15/01/2027")).toHaveClass("cl-dato");
  });
});
