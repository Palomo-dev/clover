import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { GrupoOpciones } from "./GrupoOpciones";
import { Opcion } from "./Opcion";
import { estilo } from "../utiles-prueba";

describe("GrupoOpciones", () => {
  it("agrupa radios bajo un radiogroup con nombre", async () => {
    await render(
      <GrupoOpciones etiqueta="Tipo de persona" testID="g">
        <Opcion seleccionada alElegir={() => undefined}>
          Natural
        </Opcion>
        <Opcion seleccionada={false} alElegir={() => undefined}>
          Jurídica
        </Opcion>
      </GrupoOpciones>,
    );
    const g = screen.getByTestId("g");
    expect(g.props.role).toBe("radiogroup");
    expect(g.props.accessibilityLabel).toBe("Tipo de persona");
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("cada opción es una tarjeta: la elegida en Menta con borde Pino", async () => {
    await render(
      <GrupoOpciones etiqueta="Tipo de persona">
        <Opcion seleccionada alElegir={() => undefined} testID="si">
          Natural
        </Opcion>
        <Opcion seleccionada={false} alElegir={() => undefined} testID="no">
          Jurídica
        </Opcion>
      </GrupoOpciones>,
    );
    expect(estilo(screen.getByTestId("si"))).toMatchObject({ backgroundColor: color.energia, borderColor: color.autoridad });
    expect(estilo(screen.getByTestId("no"))).toMatchObject({ backgroundColor: color.lienzo, borderWidth: 1 });
  });
});
