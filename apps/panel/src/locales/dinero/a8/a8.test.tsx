// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FilaEntrega, RevisionEntrega as TRevision } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { lineaRifa } from "./ColaEntregas";
import { ConMono, conPunto, fechaDia, HistorialG2, plural, SugerenciaG2 } from "./piezas";
import { RevisionEntrega, sinMarcar } from "./RevisionEntrega";

afterEach(cleanup);

const REVISION: TRevision[] = [
  { codigo: "acta_nombre_boleto", texto: "El acta tiene el nombre del ganador y el número de boleto", marcado: true },
  { codigo: "fecha_entrega", texto: "La fecha de entrega es 03/12/2026", marcado: true },
  { codigo: "serial_factura", texto: "El serial del premio coincide con la factura", marcado: false },
];

const fila = (x: Partial<FilaEntrega>): FilaEntrega => ({
  rifa: { id: "RF-00143", nombre: "Bicicleta", rifadorId: "US-101201", rifador: "Ruedas de Boyacá S.A.S.", loteria: "boyaca", sorteo: "2026-11-28T22:40:00-05:00" },
  estado: "acta_por_revisar",
  pausada: false,
  ...x,
});

describe("A8 · piezas", () => {
  it("la línea 2 de la cola usa el boleto con cuatro cifras o dice que el ganador está por confirmar", () => {
    expect(lineaRifa(fila({ ganador: { id: "US-100318", alias: "pao.v" }, boleto: 85 }))).toBe("RF-00143 · pao.v · N.º 0085");
    expect(lineaRifa(fila({ estado: "esperando_resultado" }))).toBe("RF-00143 · Ganador por confirmar");
  });

  it("las fechas sin hora no se corren un día y los textos no duplican el punto", () => {
    expect(fechaDia("2026-12-29")).toBe("29/12/2026");
    expect(conPunto("Ruedas de Boyacá S.A.S.")).toBe("Ruedas de Boyacá S.A.S.");
    expect(conPunto("Hogar")).toBe("Hogar.");
    expect(plural(1, "vencida", "vencidas")).toBe("1 vencida");
    expect(plural(6, "pendiente", "pendientes")).toBe("6 pendientes");
  });

  it("los números, ids y fechas van en Mono", () => {
    const { container } = render(<ConMono texto="Partida abierta de + $ 150.000 en MV-004801 el 03/12/2026 21:14" />);
    const mono = [...container.querySelectorAll(".cl-dato")].map((x) => x.textContent);
    expect(mono).toEqual(["$ 150.000", "MV-004801", "03/12/2026 21:14"]);
  });

  it("la sugerencia dice la confianza y que decide una persona, sin botones", () => {
    render(<SugerenciaG2 sugerencia={{ accion: "Revisar", motivo: "La foto no deja ver el serial.", confianza: 91 }} />);
    const s = screen.getByRole("region", { name: "Sugerencia del asistente" });
    expect(s.textContent).toContain("Confianza 91 %");
    expect(s.textContent).toContain("Es una sugerencia. Decide una persona.");
    expect(s.querySelector("button, a")).toBeNull();
  });

  it("el historial nombra al rifador por su razón social y a las reglas como «Regla automática»", () => {
    render(
      <HistorialG2
        eventos={[
          { cuando: "2026-12-03T18:22:00-05:00", actor: { tipo: "usuario", id: "US-101201" }, accion: "Subió el acta de entrega" },
          { cuando: "2026-12-03T19:52:00-05:00", actor: { tipo: "regla", nombre: "Chat" }, accion: "Bloqueó un enlace de pago" },
        ]}
        equipo={[]}
        nombres={{ "US-101201": "Ruedas de Boyacá S.A.S." }}
        hrefBitacora="/bitacora?rifa=RF-00143"
      />,
    );
    expect(screen.getByText("Ruedas de Boyacá S.A.S. · Subió el acta de entrega")).toBeTruthy();
    expect(screen.getByText("Regla automática · Bloqueó un enlace de pago")).toBeTruthy();
  });
});

describe("A8 · lista de revisión", () => {
  it("sinMarcar devuelve lo que quedó sin marcar, en orden", () => {
    expect(sinMarcar(REVISION, { acta_nombre_boleto: true, fecha_entrega: false }).map((r) => r.codigo)).toEqual(["fecha_entrega", "serial_factura"]);
  });

  it("sin permiso para cerrar, las casillas se ven pero no se marcan", () => {
    render(<RevisionEntrega documentos={null} revision={REVISION} cierre={null} />);
    const casillas = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(casillas).toHaveLength(3);
    expect(casillas.every((c) => c.disabled)).toBe(true);
    expect(casillas.map((c) => c.checked)).toEqual([true, true, false]);
  });

  it("quien puede cerrar marca y desmarca las casillas", () => {
    render(
      <RevisionEntrega
        documentos={null}
        revision={REVISION}
        cierre={{ abierto: false, hrefCerrar: "/entregas?id=RF-00143", rifa: "RF-00143", texto: "…", accion: async () => ({}) }}
      />,
    );
    const serial = screen.getByRole("checkbox", { name: "El serial del premio coincide con la factura" }) as HTMLInputElement;
    expect(serial.disabled).toBe(false);
    fireEvent.click(serial);
    expect(serial.checked).toBe(true);
  });
});
