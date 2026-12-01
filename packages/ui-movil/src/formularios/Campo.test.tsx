import { render, screen } from "@testing-library/react-native";
import { Campo } from "./Campo";
import { Entrada } from "./Entrada";

describe("Campo", () => {
  it("le da al control su etiqueta como nombre accesible y la ayuda como pista", async () => {
    await render(
      <Campo etiqueta="Correo o celular" ayuda="Te enviamos un código para entrar.">
        <Entrada valor="" />
      </Campo>,
    );
    const entrada = screen.getByLabelText("Correo o celular");
    expect(entrada.props.accessibilityHint).toBe("Te enviamos un código para entrar.");
    expect(screen.getByText("Te enviamos un código para entrar.")).toBeTruthy();
  });

  it("con error: muestra el mensaje y lo pasa como pista del control", async () => {
    await render(
      <Campo etiqueta="Número de cédula" error="Faltan cifras.">
        <Entrada valor="1.036" />
      </Campo>,
    );
    expect(screen.getByLabelText("Número de cédula").props.accessibilityHint).toBe("Error: Faltan cifras.");
    expect(screen.getByText("Faltan cifras.")).toBeTruthy();
  });

  it("opcional se dice en el nombre", async () => {
    await render(
      <Campo etiqueta="Apodo" opcional>
        <Entrada valor="" />
      </Campo>,
    );
    expect(screen.getByLabelText("Apodo (opcional)")).toBeTruthy();
  });
});
