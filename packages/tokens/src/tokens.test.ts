import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  color,
  contraste,
  componer,
  esquina,
  esquinaCss,
  espacio,
  estadosNumero,
  familiaMovil,
  medida,
  movimiento,
  paresContraste,
  temas,
  tipo,
  tipoEscritorio,
  variablesCss,
  variablesObsoletas,
  vidrio,
} from "./index";
import { hojasPatron } from "./patron";

const css = readFileSync(join(__dirname, "..", "css", "tokens.css"), "utf8");
const bloqueCss = (selector: string): string => {
  const inicio = css.indexOf(`${selector}{`);
  return css.slice(inicio, css.indexOf("}", inicio));
};

/** Etiquetas de funciones OpenType de la tabla GSUB de un TTF. */
const funciones = (archivo: string): string[] => {
  const b = readFileSync(join(__dirname, "..", "fuentes", "movil", archivo));
  for (let i = 0; i < b.readUInt16BE(4); i += 1) {
    const t = 12 + i * 16;
    if (b.toString("latin1", t, t + 4) !== "GSUB") continue;
    const gsub = b.readUInt32BE(t + 8);
    const lista = gsub + b.readUInt16BE(gsub + 6);
    return Array.from({ length: b.readUInt16BE(lista) }, (_, k) =>
      b.toString("latin1", lista + 2 + k * 6, lista + 6 + k * 6),
    );
  }
  return [];
};

describe("color por papel", () => {
  it("usa los valores de la dirección 2026", () => {
    expect([temas.claro.pagina, color.lienzo, color.superficie, color.superficieHundida]).toEqual(["#F3F6F4", "#FFFFFF", "#F6F8F7", "#EEF2F0"]);
    expect([color.protagonista, color.energia, color.autoridad]).toEqual(["#00B86B", "#B8F5D4", "#063D27"]);
    expect([color.reserva, color.alerta]).toEqual(["#FFB800", "#E11D48"]);
  });

  it.each(paresContraste.map((p) => [p.nombre, p] as const))("cumple AA: %s", (_, p) => {
    expect(p.razon).toBeGreaterThanOrEqual(p.minimo);
  });

  it("nunca permite texto blanco sobre Verde Trébol ni Verde Trébol como texto", () => {
    expect(contraste("#FFFFFF", color.protagonista)).toBeLessThan(4.5);
    expect(color.sobreProtagonista).toBe("#000000");
    expect(Object.values(temas).some((t) => t.textoSecundario === color.protagonista || t.texto === color.protagonista)).toBe(false);
  });

  it("los textos cumplen AA sobre las tres superficies de cada bloque", () => {
    for (const t of Object.values(temas)) {
      for (const fondo of [t.pagina, t.fondo, t.superficie, t.superficieHundida]) {
        for (const texto of [t.texto, t.textoSecundario, t.textoTerciario, t.textoDeshabilitado, t.alertaTexto]) {
          expect(contraste(texto, fondo), `${texto} sobre ${fondo}`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contraste(t.foco, fondo), `foco ${t.foco} sobre ${fondo}`).toBeGreaterThanOrEqual(3);
      }
      expect(contraste(t.sobreAccion, t.accion)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.bordeControl, t.fondo)).toBeGreaterThanOrEqual(3);
    }
  });

  it("los siete estados del número llevan su nombre completo", () => {
    expect(Object.values(estadosNumero).map((e) => e.nombre)).toEqual([
      "Disponible", "Seleccionado", "Reservado", "Vendido", "Tuyo", "No vendido", "Ganador",
    ]);
  });
});

describe("vidrio", () => {
  it("sin velo el vidrio oscuro no pasaría sobre una foto blanca; con velo sí", () => {
    expect(contraste("#FFFFFF", componer([vidrio.oscuro.fondo], "#FFFFFF"))).toBeLessThan(4.5);
    expect(contraste("#FFFFFF", componer([vidrio.oscuro.velo, vidrio.oscuro.fondo], "#FFFFFF"))).toBeGreaterThanOrEqual(4.5);
  });

  it("pasa a sólido con «reducir transparencia» y con «aumentar contraste»", () => {
    for (const consulta of ["(prefers-reduced-transparency:reduce)", "(prefers-contrast:more)"]) {
      const parte = css.slice(css.indexOf(`@media ${consulta}`));
      expect(parte.slice(0, parte.indexOf("\n}"))).toContain("--cl-vidrio-filtro:none");
    }
  });
});

describe("tipografía", () => {
  it("la escala es la de la dirección, en celular y en escritorio", () => {
    const pares = (t: typeof tipo) =>
      (["monumental", "h1", "h2", "precio", "cuerpo", "compacto", "metadato", "legal"] as const).map((n) => [t[n].tamano, t[n].alturaLinea]);
    expect(pares(tipo)).toEqual([[56, 56], [34, 38], [22, 27], [24, 28], [16, 24], [15, 22], [12, 16], [11, 14]]);
    expect(pares(tipoEscritorio)).toEqual([[72, 72], [40, 44], [24, 30], [28, 32], [16, 24], [14, 20], [12, 16], [12, 16]]);
  });

  it("los tamaños de la web van en rem para respetar el tamaño de letra de la persona", () => {
    expect(variablesCss["--cl-tipografia-escala-h1-size"]).toBe("2.125rem");
    expect(css).toContain("--cl-tipografia-escala-h1-size:2.5rem");
  });

  it.each([...new Set(Object.values(familiaMovil))])("%s trae cifras tabulares", (nombre) => {
    expect(funciones(`${nombre}.ttf`)).toContain("tnum");
  });

  it("la única monoespaciada es la del sistema", () => {
    expect(css).not.toMatch(/Geist/);
    expect(variablesCss["--cl-familia-tecnica"]).toMatch(/^ui-monospace/);
  });
});

describe("forma, espacio y movimiento", () => {
  it("la Esquina Ganadora deja recta la superior derecha en los cuatro tamaños", () => {
    expect([esquina.celda, esquina.chica, esquina.tarjeta, esquina.bloque].map((e) => [e.borderTopLeftRadius, e.borderTopRightRadius])).toEqual([
      [14, 0], [16, 0], [24, 0], [28, 0],
    ]);
    expect(esquinaCss.tarjeta).toBe("24px 0 24px 24px");
  });

  it("controles de al menos 48 px, margen de 20 y retícula de 4", () => {
    expect(medida.controlAlto).toBeGreaterThanOrEqual(48);
    expect(medida.margenMovil).toBe(20);
    expect(Object.values(espacio).every((e) => e % 4 === 0)).toBe(true);
  });

  it("los tiempos y el Giro son los del manual", () => {
    expect([movimiento.microMs, movimiento.transicionMs, movimiento.confirmacionMs, movimiento.celebracionMs]).toEqual([150, 300, 420, 600]);
    expect(movimiento.giro.anguloGrados).toBe(12);
    expect(bloqueCss('[data-cl-movimiento="reducido"]')).toContain("--cl-mov-giro:0deg");
  });

  it("el patrón Giro tiene una sola hoja verde", () => {
    const hojas = hojasPatron({ ancho: 390, alto: 200 });
    expect(hojas.filter((h) => h.acento)).toHaveLength(1);
    expect(hojas.every((h) => h.x > 0 && h.x < 390 && h.y > 0 && h.y < 200)).toBe(true);
  });
});

describe("tema por app", () => {
  it("el panel es denso y conserva la Esquina Ganadora", () => {
    const panel = bloqueCss('[data-cl-tema="panel"]');
    expect(panel).toContain("--cl-control-alto:40px");
    expect(panel).toContain("--cl-esquina-tarjeta:20px 0 20px 20px");
    expect(panel).toContain("--cl-forma-esquina-m:var(--cl-esquina-tarjeta)");
  });
});

describe("nombres de 2025", () => {
  it("todos siguen vivos y con valor", () => {
    for (const n of variablesObsoletas) {
      expect(css, n).toContain(`${n}:`);
      expect((variablesCss as Record<string, string>)[n], n).toBeTruthy();
    }
  });

  it("dentro de un bloque los nombres viejos cambian con los nuevos", () => {
    expect(bloqueCss(".cl-negativo,.cl-bloque--negro")).toContain("--cl-fondo:var(--cl-lienzo)");
    expect(temas.negativo.texto2).toBe(temas.negativo.textoTerciario);
  });
});
