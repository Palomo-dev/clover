import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MapaNumeros, type EstadoMapa } from "./MapaNumeros";

/** 640 vendidos, 12 reservados, el resto libre (como la rifa de ejemplo). */
function estadosDeEjemplo(): Record<string, EstadoMapa> {
  const e: Record<string, EstadoMapa> = {};
  for (let n = 0; n < 640; n++) e[String(n).padStart(4, "0")] = "vendido";
  for (let n = 640; n < 652; n++) e[String(n)] = "reservado";
  return e;
}

describe("MapaNumeros", () => {
  it("resume en texto lo que dibuja: «640 vendidos, 12 reservados, 348 libres»", () => {
    render(<MapaNumeros total={1000} estados={estadosDeEjemplo()} etiqueta="Mapa de números" />);
    const mapa = screen.getByRole("region", { name: "Mapa de números" });
    expect(mapa).toHaveAccessibleDescription("640 vendidos, 12 reservados, 348 libres");
    expect(screen.getByText("640 vendidos, 12 reservados, 348 libres")).toHaveClass("cl-dato");
  });

  it("tiene leyenda con conteos y diez bloques de 100 con números de cuatro cifras", () => {
    const { container } = render(<MapaNumeros total={1000} estados={estadosDeEjemplo()} etiqueta="Mapa" />);
    expect(screen.getByRole("list", { name: "Leyenda" })).toHaveTextContent("Vendido 640");
    expect(screen.getByText("Números 0600 a 0699: 40 vendidos, 12 reservados, 48 libres")).toBeInTheDocument();
    expect(container.querySelectorAll(".cl-mapa__bloque")).toHaveLength(10);
    expect(container.querySelectorAll(".cl-mapa__celdas i")).toHaveLength(1000);
    expect(container.querySelector(".cl-mapa__celdas")).toHaveAttribute("aria-hidden", "true");
  });

  it("las celdas no son botones; los bloques sí, si se pueden abrir", async () => {
    const alElegirBloque = vi.fn();
    render(<MapaNumeros total={100} estados={{ "0427": "vendido", "7": "ganador" }} etiqueta="Mapa" alElegirBloque={alElegirBloque} />);
    const botones = screen.getAllByRole("button");
    expect(botones).toHaveLength(1);
    expect(botones[0]).toHaveAccessibleName("Números 0000 a 0099: 0 vendidos, 0 reservados, 1 ganador, 99 libres");
    await userEvent.click(botones[0]!);
    expect(alElegirBloque).toHaveBeenCalledWith("0000", "0099");
  });
});
