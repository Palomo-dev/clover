import { describe, expect, it } from "vitest";
import { color, contraste } from "./index";
import { coloresInsignia, dibujoInsignia, insigniaVerificado, insigniaVerificado16, svgInsignia } from "./insignia";

describe("insignia de rifador verificado", () => {
  it("sello Verde Trébol con chulo tinta (nunca blanco sobre verde)", () => {
    expect(coloresInsignia.silueta).toBe(color.verdeTrebol);
    expect(coloresInsignia.chulo).toBe(color.tinta);
    expect(contraste(coloresInsignia.chulo, coloresInsignia.silueta)).toBeGreaterThanOrEqual(8);
  });

  it("la silueta es un solo trazo de ocho ondas", () => {
    for (const d of [insigniaVerificado, insigniaVerificado16]) {
      expect(d.silueta.match(/M/g)).toHaveLength(1);
      expect(d.silueta.match(/A/g)).toHaveLength(8);
      expect(d.silueta.endsWith("Z")).toBe(true);
    }
  });

  it("a 16 usa la variante afinada, con chulo más grueso", () => {
    expect(dibujoInsignia(16)).toBe(insigniaVerificado16);
    expect(dibujoInsignia(24)).toBe(insigniaVerificado);
    expect(insigniaVerificado16.grosorChulo).toBeGreaterThan(insigniaVerificado.grosorChulo);
  });

  it("el SVG de texto no hereda currentColor", () => {
    expect(svgInsignia(24)).not.toMatch(/currentColor/);
    expect(svgInsignia(24)).toMatch(/fill="#00B86B"/);
  });
});
