import { fireEvent, render, screen } from "@testing-library/react-native";
import { Entrada } from "./Entrada";
import { esMono, estilo } from "../utiles-prueba";

describe("Entrada", () => {
  it("escribe con onChangeText", async () => {
    const alCambiar = jest.fn();
    await render(<Entrada etiqueta="Nombre" valor="" onChangeText={alCambiar} />);
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Laura");
    expect(alCambiar).toHaveBeenCalledWith("Laura");
  });

  it("mono para cédulas y montos; el texto va a 16 px", async () => {
    await render(<Entrada etiqueta="Cédula" valor="1.036.12" mono prefijo="$" />);
    const e = screen.getByLabelText("Cédula");
    expect(esMono(e)).toBe(true);
    expect(estilo(e).fontSize).toBe(16);
    expect(esMono(screen.getByText("$"))).toBe(true);
  });

  it("el área de escritura mide casi todo el control de 48", async () => {
    await render(<Entrada etiqueta="Nombre" valor="" />);
    expect(estilo(screen.getByLabelText("Nombre")).minHeight).toBeGreaterThanOrEqual(46);
  });

  it("deshabilitada no se edita", async () => {
    await render(<Entrada etiqueta="Lotería" valor="Lotería de Medellín" deshabilitado />);
    expect(screen.getByLabelText("Lotería").props.editable).toBe(false);
  });

  it("correo usa el teclado de correo y clave oculta el texto", async () => {
    await render(
      <>
        <Entrada etiqueta="Correo" tipo="correo" valor="" />
        <Entrada etiqueta="Clave" tipo="clave" valor="" />
      </>,
    );
    expect(screen.getByLabelText("Correo").props.inputMode).toBe("email");
    expect(screen.getByLabelText("Clave").props.secureTextEntry).toBe(true);
  });
});
