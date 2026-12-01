import { describe, expect, it } from "vitest";
import { color, contraste, esquina, esquinaCss, espacio, medida, temas, tipo } from "./index";

describe("tokens de Clover", () => {
  it("tiene los tres colores de marca oficiales", () => {
    expect(color.papel).toBe("#FFFFFF");
    expect(color.tinta).toBe("#000000");
    expect(color.verdeTrebol).toBe("#00B86B");
  });

  it("nunca permite texto blanco sobre verde (contraste insuficiente)", () => {
    expect(contraste(color.papel, color.verdeTrebol)).toBeLessThan(4.5);
    expect(contraste(color.sobreVerde, color.verdeTrebol)).toBeGreaterThanOrEqual(8);
  });

  it("el verde de texto cumple AA sobre blanco y Verde Trébol no", () => {
    expect(contraste(color.textoVerde, color.papel)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(color.verdeTrebol, color.papel)).toBeLessThan(4.5);
  });

  it("los textos semánticos cumplen AA en claro y en negativo", () => {
    for (const t of [temas.claro, temas.negativo]) {
      expect(contraste(t.texto, t.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.texto2, t.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.textoVerde, t.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.sobreAccion, t.accion)).toBeGreaterThanOrEqual(4.5);
    }
    // Bordes de controles: 3:1 sobre papel (WCAG 1.4.11).
    expect(contraste(temas.claro.lineaControl, temas.claro.fondo)).toBeGreaterThanOrEqual(3);
  });

  it("en negativo el verde de texto vuelve a ser Verde Trébol", () => {
    expect(temas.negativo.textoVerde).toBe(color.verdeTrebol);
    expect(temas.claro.textoVerde).toBe(color.textoVerde);
  });

  it("la esquina ganadora deja recta la superior derecha", () => {
    expect(esquina.m).toEqual({
      borderTopLeftRadius: 16,
      borderTopRightRadius: 0,
      borderBottomRightRadius: 16,
      borderBottomLeftRadius: 16,
    });
    expect(esquinaCss.m).toBe("16px 0 16px 16px");
  });

  it("la escala tipográfica es la del manual", () => {
    expect([tipo.display, tipo.h1, tipo.h2, tipo.h3, tipo.cuerpo, tipo.pie].map((t) => t.tamano)).toEqual([
      64, 40, 28, 20, 16, 12,
    ]);
    expect(tipo.dato).toMatchObject({ tamano: 14, peso: 500, mono: true });
    expect(tipo.cuerpo.alturaLinea).toBe(24);
  });

  it("controles de al menos 48 px y espacios del 4 al 64", () => {
    expect(medida.controlAlto).toBeGreaterThanOrEqual(48);
    expect(Object.values(espacio)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
  });
});
