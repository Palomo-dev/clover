import { describe, expect, it } from "vitest";
import { frasesEn } from "./frases";

const huecos = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();

describe("frases de crear rifa y videos", () => {
  it.each(["en", "pt"] as const)("cada frase en %s lleva los mismos huecos que en español y ninguna está vacía", (idioma) => {
    const malas = Object.entries(frasesEn(idioma)).filter(([es, v]) => !v.trim() || huecos(es) !== huecos(v));
    expect(malas).toEqual([]);
  });
  it("ninguna clave es solo huecos: atraparía cualquier frase", () => {
    expect(Object.keys(frasesEn("en")).filter((k) => k.includes("{") && !/\p{L}/u.test(k.replace(/\{\w+\}/g, "")))).toEqual([]);
  });
});
