import { render, screen } from "@testing-library/react-native";
import { color, temas } from "@clover/tokens";
import { Etiqueta } from "./Etiqueta";
import { esBlancoSobreVerde, esMono, estilo } from "../utiles-prueba";

const conIcono = (n: unknown): boolean =>
  (n as { queryAll: (f: (x: { props: Record<string, unknown> }) => boolean) => unknown[] }).queryAll(
    (x) => typeof x.props.d === "string" || x.props.r !== undefined,
  ).length > 0;

describe("Etiqueta", () => {
  it("ganador: Verde Trébol con texto negro, nunca blanco", async () => {
    await render(
      <Etiqueta tono="ganador" testID="e">
        Ganador
      </Etiqueta>,
    );
    const fondo = screen.getByTestId("e");
    const texto = screen.getByText("Ganador");
    expect(estilo(fondo).backgroundColor).toBe(color.protagonista);
    expect(esBlancoSobreVerde(texto, fondo)).toBe(false);
  });

  it("éxito: Menta con texto Pino", async () => {
    await render(
      <Etiqueta tono="exito" testID="e">
        Pagado
      </Etiqueta>,
    );
    expect(estilo(screen.getByText("Pagado")).color).toBe(color.sobreEnergia);
    expect(estilo(screen.getByTestId("e")).backgroundColor).toBe(color.energia);
  });

  it("alerta: alerta suave y siempre con ícono", async () => {
    await render(
      <Etiqueta tono="alerta" testID="e">
        Rechazado
      </Etiqueta>,
    );
    expect(estilo(screen.getByText("Rechazado")).color).toBe(temas.claro.alertaTexto);
    expect(estilo(screen.getByTestId("e")).backgroundColor).toBe(temas.claro.alertaSuave);
    expect(conIcono(screen.getByTestId("e"))).toBe(true);
  });

  it("dato: en la familia de marca, completo y sin mayúsculas sostenidas", async () => {
    await render(<Etiqueta tono="dato">Res. 0000 de 2026</Etiqueta>);
    const t = screen.getByText("Res. 0000 de 2026");
    expect(esMono(t)).toBe(true);
    expect(estilo(t).textTransform).toBeUndefined();
  });
});
