import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Boleto } from "./Boleto";

const datos = {
  numero: "0427",
  rifa: "Moto Yamaha MT-03 2027",
  sorteo: "15/01/2027 23:00",
  valor: "$ 80.000",
  titular: "Laura Restrepo",
  loteria: "Lotería de Medellín",
};

describe("Boleto", () => {
  it("vertical: estado, sello, número y sorteo arriba; código y QR en el talón", () => {
    render(<Boleto {...datos} rifador="Motos del Valle S.A.S." codigo="CLV-7F3K-0427" nivel="verificada" />);
    const boleto = screen.getByRole("article", { name: "Boleto N.º 0427, Moto Yamaha MT-03 2027" });
    expect(boleto).toHaveClass("cl-boleto");
    expect(boleto).not.toHaveClass("cl-boleto--horizontal");
    expect(within(boleto).getByText("Verificada por Clover")).toBeInTheDocument();
    expect(screen.getByText("Motos del Valle S.A.S.")).toBeInTheDocument();
    expect(screen.getByText("Lotería de Medellín")).toBeInTheDocument();
    expect(screen.getByText("0427")).toHaveClass("cl-boleto__numero");
    expect(screen.getByRole("img", { name: "Código QR de marcador" })).toHaveClass("cl-boleto__qr");
    expect(screen.getByText("CLV-7F3K-0427")).toHaveClass("cl-boleto__codigo");
  });

  it("con número al azar no habla de ninguna lotería", () => {
    render(<Boleto {...datos} loteria="Número aleatorio" />);
    expect(screen.getByText("Número aleatorio")).toBeInTheDocument();
    expect(screen.queryByText(/Lotería/)).toBeNull();
  });

  it("horizontal: sin código, con titular y valor a la vista", () => {
    render(<Boleto {...datos} codigo="CLV-7F3K-0427" orientacion="horizontal" />);
    expect(screen.getByRole("article")).toHaveClass("cl-boleto--horizontal");
    expect(screen.queryByText("CLV-7F3K-0427")).toBeNull();
    expect(screen.getByText("Escanéalo para verificar")).toBeInTheDocument();
  });

  it("copiar el código y ampliar el QR", async () => {
    const alCopiar = vi.fn();
    const alAbrirQr = vi.fn();
    render(<Boleto {...datos} alCopiar={alCopiar} alAbrirQr={alAbrirQr} />);
    screen.getByRole("button", { name: "Copiar el código" }).click();
    screen.getByRole("button", { name: /Código QR del boleto 0427/ }).click();
    expect(alCopiar).toHaveBeenCalledTimes(1);
    expect(alAbrirQr).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["vigente", "cl-bloque--trebol", "Pagado"],
    ["por-confirmar", "cl-bloque--trebol", "Por confirmar"],
    ["ganador", "cl-bloque--negro", "Ganador"],
    ["no-ganador", "cl-boleto__cuerpo--apagado", "Sorteado"],
    ["vencido", "cl-boleto__cuerpo--apagado", "Vencido"],
  ] as const)("%s: color de la cabecera y su palabra", (estado, clase, palabra) => {
    render(<Boleto {...datos} estado={estado} />);
    expect(screen.getByRole("article").querySelector(".cl-boleto__cuerpo")).toHaveClass(clase);
    expect(screen.getByText(palabra)).toBeInTheDocument();
  });

  it("las acciones van en el talón y son opcionales", () => {
    const { container, rerender } = render(<Boleto {...datos} />);
    expect(container.querySelector(".cl-boleto__acciones")).toBeNull();
    rerender(<Boleto {...datos} acciones={<button type="button">Compartir boleto</button>} />);
    expect(screen.getByRole("button", { name: "Compartir boleto" }).closest(".cl-boleto__talon")).not.toBeNull();
  });
});
