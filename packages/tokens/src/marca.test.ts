import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { iconos, iconosOficiales, nombresIcono } from "./iconos";
import { logoDataUri, logos } from "./logos";

/** El manual de marca es interno y no está en el repositorio: se compara donde esté. */
const ORIGINAL = join(__dirname, "..", "..", "..", "diseno", "marca", "logo", "clover_horizontal_positivo.svg");

describe("íconos y logos", () => {
  it("trae los 99 íconos, con los 8 oficiales del manual", () => {
    expect(nombresIcono).toHaveLength(99);
    for (const n of iconosOficiales) expect(iconos[n]).toBeDefined();
  });

  it("los íconos usan currentColor y retícula de 24", () => {
    for (const n of nombresIcono) {
      expect(iconos[n].viewBox).toBe("0 0 24 24");
      expect(JSON.stringify(iconos[n].nodos)).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
  });

  it.skipIf(!existsSync(ORIGINAL))("los logos son el archivo original, sin redibujar", () => {
    expect(logos.horizontal_positivo.svg).toBe(readFileSync(ORIGINAL, "utf8"));
  });

  it("los logos salen listos para una etiqueta de imagen", () => {
    expect(logoDataUri("simbolo_positivo")).toMatch(/^data:image\/svg\+xml/);
  });
});
