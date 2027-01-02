import { describe, expect, it } from "vitest";
import { anchoAvance, formatearEntero, iniciales, porcentaje, textoPorcentaje } from "./formato";

describe("formatearEntero", () => {
  it("pone punto de miles desde 1.000 y no abrevia", () => {
    expect(formatearEntero(640)).toBe("640");
    expect(formatearEntero(1000)).toBe("1.000");
    expect(formatearEntero(32000000)).toBe("32.000.000");
  });
});

describe("porcentaje", () => {
  it("no redondea hacia arriba y solo da 100 cuando se vendió todo", () => {
    expect(porcentaje(217, 1000)).toBe(21);
    expect(porcentaje(57, 100)).toBe(57);
    expect(porcentaje(640, 1000)).toBe(64);
    expect(porcentaje(999, 1000)).toBe(99);
    expect(porcentaje(1000, 1000)).toBe(100);
    expect(porcentaje(5, 0)).toBe(0);
  });

  it("con la primera venta ya no dice «0 %» y la barra se alcanza a ver", () => {
    expect([0, 4, 10, 640].map((n) => textoPorcentaje(n, 1000))).toEqual(["0 %", "Menos del 1 %", "1 %", "64 %"]);
    expect([0, 4, 10, 640].map((n) => anchoAvance(n, 1000))).toEqual([0, 2, 2, 64]);
  });
});

describe("iniciales", () => {
  it("toma las palabras con mayúscula y salta la razón social", () => {
    expect(iniciales("Motos del Valle S.A.S.")).toBe("MV");
    expect(iniciales("Laura Restrepo")).toBe("LR");
    expect(iniciales("andrea")).toBe("A");
  });
});
