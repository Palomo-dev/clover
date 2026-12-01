import { fireEvent, render, screen } from "@testing-library/react-native";
import { CodigoVerificacion } from "./CodigoVerificacion";
import { esMono } from "../utiles-prueba";

describe("CodigoVerificacion", () => {
  it("es un solo campo, acepta solo cifras y respeta la longitud", async () => {
    const alCambiar = jest.fn();
    await render(<CodigoVerificacion valor="" alCambiar={alCambiar} />);
    await fireEvent.changeText(screen.getByLabelText("Código de verificación"), "48a1-2399");
    expect(alCambiar).toHaveBeenCalledWith("481239");
  });

  it("muestra cada cifra en mono y pide el código de un solo uso", async () => {
    await render(<CodigoVerificacion valor="481" alCambiar={() => undefined} />);
    expect(esMono(screen.getByText("4"))).toBe(true);
    expect(screen.getByLabelText("Código de verificación").props.autoComplete).toBe("one-time-code");
  });
});
