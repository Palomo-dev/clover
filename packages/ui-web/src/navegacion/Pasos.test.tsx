import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarraPasos } from "./BarraPasos";
import { Pasos } from "./Pasos";

describe("Pasos", () => {
  it("lista ordenada con estados, paso actual y fechas en mono", () => {
    render(
      <Pasos
        pasos={[
          { titulo: "Enviada a revisión", fecha: "28/11/2026 10:42", estado: "hecho" },
          { titulo: "Con observaciones", detalle: "Súbela de nuevo.", estado: "observacion" },
          { titulo: "Radicada ante el operador", fecha: "En curso", estado: "actual" },
          { titulo: "Autorizada", fecha: "—", estado: "pendiente" },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveClass("cl-paso", "is-hecho");
    expect(items[1]).toHaveClass("is-observacion");
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[3]).toHaveTextContent("Pendiente: Autorizada");
    expect(items[3]!.querySelector(".cl-paso__marca")).toHaveTextContent("4");
    expect(screen.getByText("28/11/2026 10:42")).toHaveClass("cl-paso__fecha");
  });
});

describe("BarraPasos", () => {
  it("segmentos hechos, actual y pendientes, con «Paso 2 de 6»", () => {
    render(<BarraPasos actual={2} total={6} titulo="Números y precio" />);
    const barra = screen.getByRole("progressbar");
    expect(barra).toHaveAttribute("aria-valuetext", "Paso 2 de 6: Números y precio");
    const segmentos = barra.querySelectorAll("span");
    expect(segmentos).toHaveLength(6);
    expect(segmentos[0]).toHaveClass("is-hecho");
    expect(segmentos[1]).toHaveClass("is-actual");
    expect(segmentos[2]!.className).toBe("");
    expect(screen.getByText("Paso 2 de 6")).toBeInTheDocument();
  });
});
