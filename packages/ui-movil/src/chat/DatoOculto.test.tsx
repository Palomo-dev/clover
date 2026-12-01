import { render, screen } from "@testing-library/react-native";
import { DatoOculto } from "./DatoOculto";
import { esMono } from "../utiles-prueba";

describe("DatoOculto", () => {
  it("dice que el dato está bloqueado, en mono", async () => {
    await render(<DatoOculto />);
    const d = screen.getByLabelText("dato oculto, bloqueado por seguridad");
    expect(esMono(d)).toBe(true);
  });
});
