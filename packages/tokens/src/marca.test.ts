import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { iconos, iconosOficiales, nombresIcono } from "./iconos";
import { logoDataUri, logos } from "./logos";

describe("íconos y logos", () => {
  it("trae los 88 íconos, con los 8 oficiales del manual", () => {
    expect(nombresIcono).toHaveLength(88);
    for (const n of iconosOficiales) expect(iconos[n]).toBeDefined();
  });

  it("los íconos usan currentColor y retícula de 24", () => {
    for (const n of nombresIcono) {
      expect(iconos[n].viewBox).toBe("0 0 24 24");
      expect(JSON.stringify(iconos[n].nodos)).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
  });

  it("los logos son el archivo original, sin redibujar", () => {
    const original = readFileSync(
      join(__dirname, "..", "..", "..", "diseno", "marca", "logo", "clover_horizontal_positivo.svg"),
      "utf8",
    );
    expect(logos.horizontal_positivo.svg).toBe(original);
    expect(logoDataUri("simbolo_positivo")).toMatch(/^data:image\/svg\+xml/);
  });
});
