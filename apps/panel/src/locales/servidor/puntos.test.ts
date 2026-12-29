import { describe, expect, it } from "vitest";
import { puntosEscritos } from "./puntos";

describe("los puntos de un texto legal", () => {
  it("cada bloque es un punto, con su título en el primer renglón", () => {
    expect(puntosEscritos("1. Objeto\r\nQué hace Clover.\r\nY qué no.\r\n\r\n\r\n2. Pagos\nCómo se paga.\n")).toEqual([
      { titulo: "1. Objeto", texto: "Qué hace Clover. Y qué no." },
      { titulo: "2. Pagos", texto: "Cómo se paga." },
    ]);
  });
  it("sin título o sin texto no pasa", () => {
    expect(puntosEscritos("")).toBeNull();
    expect(puntosEscritos("Solo un título")).toBeNull();
  });
});
