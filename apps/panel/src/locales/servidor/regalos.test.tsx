// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { DetalleRegalo } from "@/datos/tipos/servidor";
import { SeccionesRegalo } from "./regalos";

afterEach(cleanup);

const prueba = (archivo: string, subida: string) => ({ archivo, subida, coincide: true, chequeos: [{ codigo: "legible", texto: "Se puede leer", cumple: true }] });
const detalle = {
  codigo: "RG-0200-1", rifa: "RF-00200", estado: "entregando", valor: 50_000, cantidad: 1, total: 50_000, participan: 30, elegidos: "2026-12-31T09:40:00-05:00",
  rifador: "Casa Norte", porFuera: { mismaCuenta: 0, mismaPersona: 0, rifadorYEquipo: 0, mismaDireccion: 0, otros: 0 },
  ganadores: [
    {
      id: "g-1", alias: "marta.r13", puesto: 2, boleto: "0014", suplente: false, estado: "en_revision", estadoTexto: "Por aclarar", diasAtraso: 0,
      persona: { motivo: "Dice que no le llegó" },
      pruebas: [prueba("ARC-nueva", "2026-12-31T09:56:00-05:00"), prueba("ARC-vieja", "2026-12-31T09:47:00-05:00")],
      acciones: { escribir: true, ultimoPlazo: false, sancionar: false, resolver: true, revisarPrueba: false, levantarFreno: false },
    },
  ],
} as unknown as DetalleRegalo;

it("con dos pruebas, se decide con la última, y abre en otra pestaña", () => {
  render(<SeccionesRegalo d={detalle} con={() => "#"} />);
  const enlace = screen.getByRole("link", { name: "Ver la prueba" });
  expect(enlace.getAttribute("href")).toBe("/rifas/archivo?ref=ARC-nueva");
  expect(enlace.getAttribute("target")).toBe("_blank");
  expect(document.body.textContent).toContain("09:56");
  expect(document.body.textContent).not.toContain("09:47");
});
