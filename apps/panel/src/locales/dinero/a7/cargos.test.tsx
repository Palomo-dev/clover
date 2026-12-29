// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Parametros } from "@/datos/tipos/comun";
import { cargosDerechos, LiquidacionDerechos } from "./cargos";

afterEach(cleanup);

const ley = { fuente: "ley" as const };
const base: Parametros = {
  gastos_administracion_pb: { clave: "gastos_administracion_pb", valor: 100, texto: "1 % de los derechos", ...ley },
  timbre_pb: { clave: "timbre_pb", valor: 100, texto: "1 % de los derechos", ...ley },
  timbre_umbral_uvt: { clave: "timbre_umbral_uvt", valor: 6000, texto: "6.000 UVT", ...ley },
};
const conUvt = (uvt: number): Parametros => ({ ...base, uvt_valor: { clave: "uvt_valor", valor: uvt, fuente: "supuesto" } });

function filaTimbre() {
  const dt = screen.getByText("Impuesto de timbre").closest("div");
  return { texto: dt?.textContent ?? "", monto: dt?.querySelector("dd")?.textContent ?? "" };
}

describe("A7 · liquidación A-21 sobre los derechos", () => {
  it("sin el valor de la UVT, el timbre queda pendiente y sin monto", () => {
    const c = cargosDerechos(base, 3_500_000);
    expect(c.timbre.estado).toBe("pendiente_uvt");
    expect(c.gastosAdministracion.valor).toBe(35_000);
    expect(c.total).toBe(3_535_000);
    render(<LiquidacionDerechos derechos={3_500_000} cargos={c} />);
    expect(screen.getByText("Gastos de administración").closest("div")?.textContent).toContain("1 % de los derechos");
    const t = filaTimbre();
    expect(t.texto).toContain("falta el valor de la UVT, lo da el contador");
    expect(t.monto).toBe("—");
    expect(screen.getByText("Total a liquidar").closest("div")?.querySelector("dd")?.textContent).toBe("$ 3.535.000");
  });

  it("si los derechos no superan el umbral, el timbre no aplica (umbral de los parámetros)", () => {
    const c = cargosDerechos(conUvt(49_799), 3_500_000);
    expect(c.timbre.estado).toBe("no_aplica");
    expect(c.total).toBe(3_535_000);
    render(<LiquidacionDerechos derechos={3_500_000} cargos={c} />);
    expect(filaTimbre().texto).toContain("no aplica: los derechos no superan 6.000 UVT");
    expect(filaTimbre().monto).toBe("—");
  });

  it("si los superan, el timbre aplica con su valor y suma al total", () => {
    const c = cargosDerechos(conUvt(100), 3_500_000);
    expect(c.timbre.estado).toBe("aplica");
    expect(c.timbre.valor).toBe(35_000);
    expect(c.total).toBe(3_570_000);
    render(<LiquidacionDerechos derechos={3_500_000} cargos={c} />);
    expect(filaTimbre().monto).toBe("$ 35.000");
    expect(filaTimbre().texto).not.toContain("falta el valor");
    expect(screen.getByText("Total a liquidar").closest("div")?.querySelector("dd")?.textContent).toBe("$ 3.570.000");
  });
});
