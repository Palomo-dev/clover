import { describe, expect, it } from "vitest";
import { crearTraductor, localizar } from "./traductor";

const t = crearTraductor("en", {
  "Mis rifas": "My raffles",
  "Responde {n} preguntas": "Answer {n} questions",
  "Sortea el {f}": "Draw on {f}",
  "Te queda 1 rifa en {mes}": "1 raffle left in {mes}",
  "{a} de {b} vendidos": "{a} of {b} sold",
  "En venta": "On sale",
  "{x}, enviada el {f}": "{x}, sent on {f}",
});

describe("crearTraductor", () => {
  it("traduce por el texto en español y deja igual lo que no conoce", () => {
    expect(t("Mis rifas")).toBe("My raffles");
    expect(t("Moto Yamaha MT-03 2027")).toBe("Moto Yamaha MT-03 2027");
    expect(crearTraductor("es", {})("Mis rifas")).toBe("Mis rifas");
  });
  it("traduce frases ya armadas y localiza lo que llevan dentro", () => {
    expect(t("Responde 4 preguntas")).toBe("Answer 4 questions");
    expect(t("640 de 1.000 vendidos")).toBe("640 of 1,000 sold");
    expect(t("Te queda 1 rifa en diciembre")).toBe("1 raffle left in December");
    expect(t("En venta, enviada el 10/11/2026")).toBe("On sale, sent on Nov 10, 2026");
  });
  it("lo que cuenta algo necesita una cifra: sin ella no mezcla idiomas", () => {
    const c = crearTraductor("en", { "{n} premios": "{n} prizes", "{n} vendidos": "{n} sold", "Hola, {n}": "Hi, {n}" });
    expect(c("3 premios")).toBe("3 prizes");
    expect(c("Todos los premios")).toBe("Todos los premios");
    expect(c("Boletos no vendidos")).toBe("Boletos no vendidos");
    expect(c("Hola, Laura")).toBe("Hi, Laura");
  });
  it("traduce por partes las líneas con punto medio", () => {
    expect(t("Sortea el 15/01/2027 · Lotería de Medellín · $ 80.000")).toBe("Draw on Jan 15, 2027 · Lotería de Medellín · COP\u00A080,000");
    const d = crearTraductor("en", { "Faltan {n} días": "{n} days left", "{n} días {h}": "{n} days {h}" });
    expect(d("Faltan 46 días · 23:00")).toBe("46 days left · 11:00 PM");
    expect(d("45 días 13:06:59")).toBe("45 days 13:06:59");
  });
});

describe("localizar", () => {
  it("escribe plata, fechas, horas y miles como en cada idioma, sin cambiar la moneda", () => {
    expect(localizar("$ 3.040.000", "en")).toBe("COP\u00A03,040,000");
    expect(localizar("$ 3.040.000", "pt")).toBe("COP\u00A03.040.000");
    expect(localizar("14/01/2027 · 23:00", "en")).toBe("Jan 14, 2027 · 11:00 PM");
    expect(localizar("00:05", "en")).toBe("12:05 AM");
    expect(localizar("14/01/2027 · 23:00", "pt")).toBe("14/01/2027 · 23:00");
    expect(localizar("64 %", "en")).toBe("64%");
    // Una cuenta regresiva no es una hora.
    expect(localizar("13:06:59", "en")).toBe("13:06:59");
    // Ni un NIT es una cantidad.
    expect(localizar("NIT 900.000.000-0", "en")).toBe("NIT 900.000.000-0");
  });
  it("dice las fechas escritas con palabras como en cada idioma y deja quietos los números sueltos", () => {
    expect(localizar("miércoles 30 de diciembre de 2026", "en")).toBe("Wednesday, December 30, 2026");
    expect(localizar("miércoles 30 de diciembre", "pt")).toBe("quarta-feira, 30 de dezembro");
    expect(localizar("22 de enero", "en")).toBe("January 22");
    expect(localizar("lunes 28", "en")).toBe("Monday 28");
    expect(localizar("lunes 28", "pt")).toBe("segunda-feira 28");
    expect(localizar("28 boletos", "en")).toBe("28 boletos");
    expect(localizar("Yamaha MT-03 2027", "en")).toBe("Yamaha MT-03 2027");
  });
});
