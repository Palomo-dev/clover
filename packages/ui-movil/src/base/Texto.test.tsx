import { Platform } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { familiaMovil, temas, tipo } from "@clover/tokens";
import { Texto } from "./Texto";
import { Bloque } from "./Bloque";
import { Negativo } from "./tema";
import { estiloTexto } from "./tipografia";
import { esMono, estilo } from "../utiles-prueba";

afterEach(() => jest.restoreAllMocks());

describe("Texto", () => {
  it("los titulares van en Plus Jakarta Sans, un peso por familia y sin fontWeight", async () => {
    await render(<Texto nivel="h2">Tus boletos</Texto>);
    const s = estilo(screen.getByText("Tus boletos"));
    expect(s.fontSize).toBe(tipo.h2.tamano);
    expect(s.lineHeight).toBe(tipo.h2.alturaLinea);
    expect(s.fontFamily).toBe(familiaMovil.marcaExtra);
    expect(s.fontWeight).toBeUndefined();
  });

  it("en iOS el cuerpo usa la fuente del sistema; en Android, Inter", () => {
    expect(estiloTexto("cuerpo-fuerte")).toMatchObject({ fontWeight: "600" });
    expect(estiloTexto("cuerpo-fuerte").fontFamily).toBeUndefined();
    jest.replaceProperty(Platform, "OS", "android");
    expect(estiloTexto("cuerpo-fuerte").fontFamily).toBe(familiaMovil.textoSeminegrita);
  });

  it("los títulos se anuncian como encabezado", async () => {
    await render(<Texto nivel="h1">Hola</Texto>);
    expect(screen.getByRole("header", { name: "Hola" })).toBeTruthy();
  });

  it("los datos van en la familia de marca, con cifras tabulares, y no se encogen", async () => {
    await render(<Texto nivel="dato">$ 80.000</Texto>);
    const el = screen.getByText("$ 80.000");
    expect(esMono(el)).toBe(true);
    expect(estilo(el).fontVariant).toEqual(["tabular-nums"]);
    expect(estilo(el).flexShrink).toBe(0);
  });

  it("mono combina con cualquier nivel de la escala", async () => {
    await render(<Texto nivel="h1" mono>0427</Texto>);
    const el = screen.getByText("0427");
    expect(esMono(el)).toBe(true);
    expect(estilo(el).fontSize).toBe(tipo.h1.tamano);
  });

  it("el rótulo es un metadato en Verde Pino, sin mayúsculas sostenidas", async () => {
    await render(<Texto nivel="rotulo">Boletos</Texto>);
    const s = estilo(screen.getByText("Boletos"));
    expect(s.textTransform).toBeUndefined();
    expect(s.color).toBe(temas.claro.textoSecundario);
  });

  it("el texto verde es Pino sobre blanco y Menta sobre negro, nunca Verde Trébol", async () => {
    await render(
      <>
        <Texto tono="verde">Pagado</Texto>
        <Negativo>
          <Texto tono="verde">Ganador</Texto>
        </Negativo>
      </>,
    );
    expect(estilo(screen.getByText("Pagado")).color).toBe("#063D27");
    expect(estilo(screen.getByText("Ganador")).color).toBe("#B8F5D4");
  });

  it("dentro de un bloque el texto toma el color del bloque", async () => {
    await render(<Bloque tono="pino"><Texto>Recaudo</Texto></Bloque>);
    expect(estilo(screen.getByText("Recaudo")).color).toBe(temas.pino.texto);
  });
});
