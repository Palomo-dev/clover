/** «Tu control» dicho completo en los otros dos idiomas, con lo que va dentro de cada frase. */
import { describe, expect, it } from "vitest";
import { TEXTOS_CONTROL } from "../../../datos-compradores/src/textos/control";
import { crearTraductor } from "./traductor";

const en = crearTraductor("en", TEXTOS_CONTROL.en);
const pt = crearTraductor("pt", TEXTOS_CONTROL.pt);
const S = "\u00A0";

describe("«Tu control» en inglés y portugués", () => {
  it("los dos dicen lo mismo, con los mismos huecos y sin dejar uno sin usar", () => {
    const huecos = (t: string) => [...new Set(t.match(/\{\w+\}/g) ?? [])].sort().join();
    for (const idioma of ["en", "pt"] as const)
      for (const [es, otro] of Object.entries(TEXTOS_CONTROL[idioma])) {
        expect(otro, es).not.toBe("");
        expect(huecos(otro), es).toBe(huecos(es));
      }
  });
  it("traduce lo que va dentro de otra frase", () => {
    expect(en("¿Todavía quieres subirlo a $ 500.000? Tienes hasta el 06/01.")).toBe(`Do you still want to raise it to COP${S}500,000? You have until Jan 6.`);
    expect(pt("Pediste quitarlo. Confírmalo el 30/12.")).toBe("Você pediu para remover. Confirme em 30/12.");
    expect(en("Es de $ 300.000 por mes. Pediste quitarlo. Confírmalo el 30/12.")).toBe(`It is COP${S}300,000 per month. You asked to remove it. Confirm it on Dec 30.`);
    expect(en("Esta semana ya gastaste los $ 100.000 que decidiste. Puedes volver a comprar el lunes 28.")).toBe(`This week you already spent the COP${S}100,000 you chose. You can buy again on Monday 28.`);
    expect(pt("Hasta el miércoles 30 a las 18:20")).toBe("Até quarta-feira 30 às 18:20");
    expect(en("Hasta mañana a las 18:20")).toBe("Until tomorrow at 6:20 PM");
    expect(en("Esta semana ya llevas $ 60.000. Si lo pones, no puedes comprar hasta el lunes 28.")).toBe(`This week you have already spent COP${S}60,000. If you set it, you cannot buy until Monday 28.`);
  });
  it("en otra moneda conserva la suya", () => {
    expect(en("Es más que tu límite del mes: MXN 1.500.")).toBe("It is more than your monthly limit: MXN 1,500.");
    expect(pt("Llevas MXN 500 de MXN 1.500")).toBe("Você gastou MXN 500 de MXN 1.500");
  });
  it("no toca el nombre de una rifa", () => {
    for (const t of ["Moto Yamaha MT-03 2027", "Combo de cocina por piezas", "Viaje a San Andrés para dos personas"]) expect(en(t)).toBe(t);
  });
});
