import { describe, expect, it } from "vitest";
import { boleto, diaSemana, fecha, fechaHora, hora, numero, pesos, porcentaje } from "./formato";

describe("formatos de Clover", () => {
  it("pesos con punto de miles y espacio tras el signo", () => {
    expect(pesos(80_000)).toBe("$ 80.000");
    expect(pesos(32_000_000)).toBe("$ 32.000.000");
    expect(pesos(0)).toBe("$ 0");
    expect(pesos(-12_000)).toBe("−$ 12.000");
  });
  it("números y porcentajes", () => {
    expect(numero(1000)).toBe("1.000");
    expect(porcentaje(64)).toBe("64 %");
    expect(porcentaje(2.9)).toBe("2,9 %");
    expect(porcentaje(38.33, 1)).toBe("38,3 %");
  });
  it("fechas y horas de Bogotá", () => {
    const iso = "2026-12-04T10:42:00-05:00";
    expect(fecha(iso)).toBe("04/12/2026");
    expect(hora(iso)).toBe("10:42");
    expect(fechaHora(iso)).toBe("04/12/2026 10:42");
    expect(diaSemana(iso)).toBe("viernes");
    expect(fechaHora("2027-01-15T23:00:00-05:00")).toBe("15/01/2027 23:00");
  });
  it("una fecha vacía o mal escrita se muestra «—», nunca NaN", () => {
    expect(fecha("")).toBe("—");
    expect(hora("no es fecha")).toBe("—");
    expect(fechaHora("")).toBe("—");
  });
  it("boleto con cuatro cifras", () => {
    expect(boleto(427)).toBe("0427");
  });
});
