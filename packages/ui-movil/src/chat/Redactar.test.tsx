import { fireEvent, render, screen } from "@testing-library/react-native";
import { Redactar } from "./Redactar";

describe("Redactar", () => {
  it("sin texto, Enviar está apagado", async () => {
    await render(<Redactar valor="" alCambiar={() => undefined} alEnviar={() => undefined} />);
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
  });

  it("escribe en «Mensaje» y envía", async () => {
    const alCambiar = jest.fn();
    const alEnviar = jest.fn();
    await render(<Redactar valor="Hola" alCambiar={alCambiar} alEnviar={alEnviar} alAdjuntar={() => undefined} />);
    await fireEvent.changeText(screen.getByLabelText("Mensaje"), "Hola, ¿viene con SOAT?");
    expect(alCambiar).toHaveBeenCalledWith("Hola, ¿viene con SOAT?");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(alEnviar).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Adjuntar" })).toBeTruthy();
  });
});
