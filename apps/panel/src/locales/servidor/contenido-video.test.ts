/** Qué es cada premio y qué tipo de video es: cómo se dice y qué viaja al guardar. */
import { describe, expect, it } from "vitest";
import { cambioDe, conArticulo, elegidoDe, fraseSugerido, fuenteDe, NO_SE_SABE, segundosVistos } from "./contenido-video";

describe("cómo se dice", () => {
  it("de dónde salió cada dato", () => {
    expect(fuenteDe({ codigo: "moto-scooter", nombre: "Scooter", origen: "declarado" })).toBe("Lo escribió el rifador");
    expect(fuenteDe({ codigo: "moto-scooter", nombre: "Scooter", origen: "reconocido", seguridadPb: 9200 })).toBe("Se vio en el video · 92 %");
    expect(fuenteDe({ origen: "persona" })).toBe("Lo dijo el equipo");
    expect(fuenteDe({})).toBeUndefined();
  });

  it("el artículo va con el nombre", () => {
    expect(["Moto deportiva", "Nevera", "Televisor", "iPhone", "Audífonos y parlantes", "Otro instrumento", "Decoración", "Camioneta SUV"].map(conArticulo)).toEqual([
      "una moto deportiva", "una nevera", "un televisor", "un iPhone", "unos audífonos y parlantes", "otro instrumento", "decoración", "una camioneta SUV",
    ]);
  });

  it("lo sugerido dice qué parece; si contradice, qué escribió el rifador", () => {
    const s = { codigo: "moto-deportiva", nombre: "Moto deportiva", seguridadPb: 7000, contradice: false };
    expect(fraseSugerido({}, s)).toBe("Parece una moto deportiva (70 %)");
    const scooter = { codigo: "moto-scooter", nombre: "Scooter" };
    expect(fraseSugerido({ ...scooter, origen: "declarado" }, { ...s, contradice: true })).toBe("El rifador escribió scooter, pero en el video se ve una moto deportiva");
    expect(fraseSugerido({ ...scooter, origen: "reconocido", seguridadPb: 9000 }, { ...s, contradice: true })).toBe("Antes se vio scooter, pero en el video se ve una moto deportiva");
  });

  it("los segundos en que se ve otra cosa", () => {
    expect(segundosVistos([6, 8, 12])).toBe("segundos 6 a 12");
    expect(segundosVistos([4])).toBe("segundo 4");
    expect(segundosVistos([])).toBeUndefined();
  });
});

describe("qué viaja al guardar", () => {
  it("la lista empieza en lo que hay; «No se sabe» solo si lo dijo una persona", () => {
    expect(elegidoDe({ codigo: "nevera", nombre: "Nevera", origen: "declarado" })).toBe("nevera");
    expect(elegidoDe({ origen: "persona" })).toBe(NO_SE_SABE);
    expect(elegidoDe({})).toBe("");
  });

  it("sin cambiar ni confirmar no viaja; «No se sabe» viaja como null", () => {
    expect(cambioDe("nevera", "nevera", false)).toBeUndefined();
    expect(cambioDe("", "", false)).toBeUndefined();
    expect(cambioDe("", "", true)).toBeUndefined();
    expect(cambioDe("nevera", "nevera", true)).toBe("nevera");
    expect(cambioDe("lavadora", "nevera", false)).toBe("lavadora");
    expect(cambioDe(NO_SE_SABE, "", false)).toBeNull();
    expect(cambioDe(NO_SE_SABE, NO_SE_SABE, false)).toBeUndefined();
  });
});
