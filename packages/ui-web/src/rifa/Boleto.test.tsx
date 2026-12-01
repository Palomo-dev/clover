import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boleto } from "./Boleto";

const datos = {
  numero: "0427",
  rifa: "Moto Yamaha MT-03 2027",
  sorteo: "15/01/2027 23:00",
  valor: "$ 80.000",
  titular: "Laura Restrepo",
  loteria: "Medellín",
};

describe("Boleto", () => {
  it("vertical: cuerpo con firma negativa, datos y legal; talón con número, QR y código", () => {
    render(<Boleto {...datos} codigo="CLV-7F3K-0427" />);
    const boleto = screen.getByRole("article", { name: "Boleto N.º 0427, Moto Yamaha MT-03 2027" });
    expect(boleto).toHaveClass("cl-boleto");
    expect(boleto).not.toHaveClass("cl-boleto--horizontal");
    expect(within(boleto).getByRole("img", { name: "Clover" })).toBeInTheDocument();
    expect(screen.getByText("15/01/2027 23:00").tagName).toBe("DD");
    expect(screen.getByText("0427")).toHaveClass("cl-boleto__numero");
    expect(screen.getByRole("img", { name: "Código QR de marcador" })).toHaveClass("cl-boleto__qr");
    expect(screen.getByText("CLV-7F3K-0427")).toHaveClass("cl-boleto__codigo");
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toHaveClass("cl-boleto__legal");
  });

  it("horizontal: sin código y con «Verificación»", () => {
    render(<Boleto {...datos} codigo="CLV-7F3K-0427" orientacion="horizontal" />);
    expect(screen.getByRole("article")).toHaveClass("cl-boleto--horizontal");
    expect(screen.queryByText("CLV-7F3K-0427")).toBeNull();
    expect(screen.getByText("Verificación")).toBeInTheDocument();
  });

  it("ganador lleva la etiqueta verde con texto negro y la muesca toma el color pedido", () => {
    render(<Boleto {...datos} estado="ganador" colorMuesca="#F5F5F5" />);
    expect(screen.getByText("Ganador")).toHaveClass("cl-etiqueta--ganador");
    expect(screen.getByRole("article").getAttribute("style")).toContain("--cl-boleto-muesca: #F5F5F5");
  });
});
