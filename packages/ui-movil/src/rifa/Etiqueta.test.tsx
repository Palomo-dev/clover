import { render, screen } from "@testing-library/react-native";
import { color, temas } from "@clover/tokens";
import { Etiqueta } from "./Etiqueta";
import { esBlancoSobreVerde, esMono, estilo } from "../utiles-prueba";

describe("Etiqueta", () => {
  it("ganador: Verde Trébol con texto en tinta, nunca blanco", async () => {
    await render(
      <Etiqueta tono="ganador" testID="e">
        Ganador
      </Etiqueta>,
    );
    const fondo = screen.getByTestId("e");
    const texto = screen.getByText("Ganador");
    expect(estilo(fondo).backgroundColor).toBe(color.verdeTrebol);
    expect(esBlancoSobreVerde(texto, fondo)).toBe(false);
  });

  it("éxito: verde de texto #00804A sin fondo verde", async () => {
    await render(
      <Etiqueta tono="exito" testID="e">
        Pagado
      </Etiqueta>,
    );
    expect(estilo(screen.getByText("Pagado")).color).toBe(color.textoVerde);
    expect(estilo(screen.getByTestId("e")).backgroundColor).toBe(temas.claro.fondo);
  });

  it("alerta: tinta con borde, nunca rojo", async () => {
    await render(
      <Etiqueta tono="alerta" testID="e">
        Rechazado
      </Etiqueta>,
    );
    expect(estilo(screen.getByText("Rechazado")).color).not.toBe(color.error);
    expect(estilo(screen.getByTestId("e")).borderColor).toBe(temas.claro.texto);
  });

  it("dato: mono en mayúsculas, completo", async () => {
    await render(<Etiqueta tono="dato">Res. 0000 de 2026</Etiqueta>);
    expect(esMono(screen.getByText("Res. 0000 de 2026"))).toBe(true);
  });
});
