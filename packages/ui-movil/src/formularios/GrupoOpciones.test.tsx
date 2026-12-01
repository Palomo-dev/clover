import { render, screen } from "@testing-library/react-native";
import { GrupoOpciones } from "./GrupoOpciones";
import { Opcion } from "./Opcion";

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
});
