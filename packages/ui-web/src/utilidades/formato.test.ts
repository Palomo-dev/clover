import { describe, expect, it } from "vitest";
import { formatearEntero, iniciales, porcentaje } from "./formato";

describe("formatearEntero", () => {
  it("pone punto de miles desde 1.000 y no abrevia", () => {
    expect(formatearEntero(640)).toBe("640");
    expect(formatearEntero(1000)).toBe("1.000");
    expect(formatearEntero(32000000)).toBe("32.000.000");
  });
});

describe("porcentaje", () => {
  it("redondea y solo da 100 cuando se vendió todo", () => {
    expect(porcentaje(640, 1000)).toBe(64);
    expect(porcentaje(999, 1000)).toBe(99);
    expect(porcentaje(1000, 1000)).toBe(100);
    expect(porcentaje(5, 0)).toBe(0);
  });
});

describe("iniciales", () => {
  it("toma las palabras con mayúscula y salta la razón social", () => {
    expect(iniciales("Motos del Valle S.A.S.")).toBe("MV");
    expect(iniciales("Laura Restrepo")).toBe("LR");
    expect(iniciales("andrea")).toBe("A");
  });
});
