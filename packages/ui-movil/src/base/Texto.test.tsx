import { render, screen } from "@testing-library/react-native";
import { familiaMovil, temas, tipo } from "@clover/tokens";
import { Texto } from "./Texto";
import { Negativo } from "./tema";
import { esMono, estilo } from "../utiles-prueba";

describe("Texto", () => {
  it("aplica la escala y la familia por peso, sin fontWeight", async () => {
    await render(<Texto nivel="h2">Tus boletos</Texto>);
    const s = estilo(screen.getByText("Tus boletos"));
    expect(s.fontSize).toBe(tipo.h2.tamano);
    expect(s.lineHeight).toBe(tipo.h2.alturaLinea);
    expect(String(s.fontFamily)).toContain(familiaMovil.sansSeminegrita);
    expect(s.fontWeight).toBeUndefined();
  });

  it("los títulos se anuncian como encabezado", async () => {
    await render(<Texto nivel="h1">Hola</Texto>);
    expect(screen.getByRole("header", { name: "Hola" })).toBeTruthy();
  });

  it("los datos van en Geist Mono 14 y no se encogen", async () => {
    await render(<Texto nivel="dato">$ 80.000</Texto>);
    const el = screen.getByText("$ 80.000");
    expect(esMono(el)).toBe(true);
    expect(estilo(el).fontSize).toBe(14);
    expect(estilo(el).flexShrink).toBe(0);
  });

  it("mono combina con cualquier nivel de la escala", async () => {
    await render(<Texto nivel="h1" mono>0427</Texto>);
    const el = screen.getByText("0427");
    expect(esMono(el)).toBe(true);
    expect(estilo(el).fontSize).toBe(40);
  });

  it("el rótulo va en mayúsculas, mono 12 y gris", async () => {
    await render(<Texto nivel="rotulo">Boletos</Texto>);
    const s = estilo(screen.getByText("Boletos"));
    expect(s.textTransform).toBe("uppercase");
    expect(s.color).toBe(temas.claro.texto2);
  });

  it("el verde de texto es #00804A en papel y Verde Trébol en negativo", async () => {
    await render(
      <>
        <Texto tono="verde">Pagado</Texto>
        <Negativo>
          <Texto tono="verde">Ganador</Texto>
        </Negativo>
      </>,
    );
    expect(estilo(screen.getByText("Pagado")).color).toBe("#00804A");
    expect(estilo(screen.getByText("Ganador")).color).toBe(temas.negativo.textoVerde);
  });
});
