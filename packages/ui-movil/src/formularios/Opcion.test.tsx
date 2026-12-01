import { fireEvent, render, screen } from "@testing-library/react-native";
import { Opcion } from "./Opcion";

describe("Opcion", () => {
  it("es un radio que avisa al elegirse", async () => {
    const alElegir = jest.fn();
    await render(
      <Opcion seleccionada={false} alElegir={alElegir}>
        Persona natural
      </Opcion>,
    );
    const r = screen.getByRole("radio");
    expect(r).not.toBeChecked();
    await fireEvent.press(r);
    expect(alElegir).toHaveBeenCalled();
  });

  it("seleccionada se anuncia como marcada", async () => {
    await render(
      <Opcion seleccionada alElegir={() => undefined}>
        Persona jurídica
      </Opcion>,
    );
    expect(screen.getByRole("radio")).toBeChecked();
  });
});
