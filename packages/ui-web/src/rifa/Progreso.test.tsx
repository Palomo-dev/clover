import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Progreso } from "./Progreso";

describe("Progreso", () => {
  it("es una barra de progreso con valor y texto accesible", () => {
    render(<Progreso vendidos={640} total={1000} />);
    const barra = screen.getByRole("progressbar", { name: "Boletos vendidos" });
    expect(barra).toHaveAttribute("aria-valuenow", "64");
    expect(barra).toHaveAttribute("aria-valuetext", "64 % vendido, 640 de 1.000");
    expect(barra.querySelector("span")?.getAttribute("style")).toContain("--valor: 64%");
  });

  it("no redondea a 100 si falta vender", () => {
    render(<Progreso vendidos={999} total={1000} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "99");
  });

  it("4 de 1.000 no es «0 %»: «Menos del 1 %» y la barra con algo", () => {
    render(<Progreso vendidos={4} total={1000} />);
    const barra = screen.getByRole("progressbar");
    expect(barra).toHaveAttribute("aria-valuetext", "Menos del 1 % vendido, 4 de 1.000");
    expect(barra.querySelector("span")?.getAttribute("style")).toContain("--valor: 2%");
    expect(screen.getByText("Menos del 1 %")).toBeInTheDocument();
  });

  it("fina y con texto propio", () => {
    render(<Progreso vendidos={120} total={1000} fina texto="Fina, para listas" />);
    expect(screen.getByText("Fina, para listas")).toBeInTheDocument();
    expect(screen.getByRole("progressbar").parentElement).toHaveClass("cl-progreso--fina");
  });
});
