import { fireEvent, render, screen } from "@testing-library/react-native";
import { AreaTexto } from "./AreaTexto";
import { Campo } from "./Campo";

describe("AreaTexto", () => {
  it("es multilínea, toma la etiqueta del Campo y escribe", async () => {
    const alCambiar = jest.fn();
    await render(
      <Campo etiqueta="Describe el premio">
        <AreaTexto valor="" onChangeText={alCambiar} filas={4} />
      </Campo>,
    );
    const a = screen.getByLabelText("Describe el premio");
    expect(a.props.multiline).toBe(true);
    await fireEvent.changeText(a, "Moto 0 km");
    expect(alCambiar).toHaveBeenCalledWith("Moto 0 km");
  });
});
