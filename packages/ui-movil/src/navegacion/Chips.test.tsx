import { render, screen } from "@testing-library/react-native";
import { Chip } from "./Chip";
import { Chips } from "./Chips";

describe("Chips", () => {
  it("es una fila desplazable de lado con su nombre", async () => {
    await render(
      <Chips etiqueta="Categorías" testID="f">
        <Chip>Todas</Chip>
        <Chip>Motos</Chip>
      </Chips>,
    );
    const f = screen.getByTestId("f");
    expect(f.props.horizontal).toBe(true);
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});
