// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { FechaSorteo } from "@/datos/tipos/lectura";
import type { DetalleSorteo } from "@/datos/tipos/operacion";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }));
import { FechaPorFirmar } from "./lecturas";

afterEach(cleanup);

const d = { id: "RF-00168", loteria: "medellin", vendidos: 40, boletos: 100, tamano: { regla: "Las 2 últimas cifras" } } as unknown as DetalleSorteo;
const f = (despues: string, diasDeJuego: string[]): FechaSorteo => ({
  conAutorizacion: true, puede: false, compradores: 12, cambios: [], diasDeJuego,
  pedido: {
    codigo: "AP-1", antes: "2027-01-01T23:00:00-05:00", despues, motivo: "La lotería cambió de día", acto: "Acto 0412 de 2026",
    primera: { quien: "vortiz", cuando: "2026-12-28T10:00:00-05:00" }, puedesFirmar: true, puedesRechazar: true,
  } as FechaSorteo["pedido"] & object,
});

describe("A6 · la segunda firma de un cambio de fecha", () => {
  it("avisa a quien firma si la lotería no juega ese día", () => {
    render(<FechaPorFirmar d={d} f={f("2027-01-06T23:00:00-05:00", ["2027-01-02", "2027-01-08"])} yo="Julián Torres" />);
    expect(screen.getByRole("status").textContent).toBe(
      "Según el calendario, la Lotería de Medellín no juega el miércoles 6 de enero. Revisa su aviso antes de firmar.",
    );
  });

  it("no dice nada si juega ese día, o si no se sabe cuándo juega", () => {
    render(<FechaPorFirmar d={d} f={f("2027-01-08T23:00:00-05:00", ["2027-01-02", "2027-01-08"])} yo="Julián Torres" />);
    render(<FechaPorFirmar d={d} f={f("2027-01-06T23:00:00-05:00", [])} yo="Julián Torres" />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
