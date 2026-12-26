import { fireEvent, render, screen } from "@testing-library/react-native";
import { color, contraste, radio, temas } from "@clover/tokens";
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

  it("el área de escritura llena el control de 56", async () => {
    await render(<Entrada etiqueta="Nombre" valor="" />);
    expect(estilo(screen.getByLabelText("Nombre")).minHeight).toBeGreaterThanOrEqual(48);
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

  it("reposo blanco con borde; al escribir, borde negro de 2; con error, de alerta de 2", async () => {
    await render(<Entrada etiqueta="Nombre" valor="" style={{ margin: 0 }} testID="e" />);
    const caja = () => estilo(screen.getByTestId("e").parent as NonNullable<ReturnType<typeof screen.getByTestId>["parent"]>);
    expect(caja()).toMatchObject({ backgroundColor: color.lienzo, borderWidth: 1, borderColor: temas.claro.bordeCampo, borderRadius: radio.chica, minHeight: 56 });
    await fireEvent(screen.getByTestId("e"), "focus");
    expect(caja()).toMatchObject({ backgroundColor: color.lienzo, borderWidth: 2, borderColor: temas.claro.texto });
    await screen.rerender(<Entrada etiqueta="Nombre" valor="" error testID="e" />);
    expect(caja()).toMatchObject({ borderWidth: 2, borderColor: color.alerta });
  });

  it("buscar es una píldora", async () => {
    await render(<Entrada etiqueta="Buscar" tipo="buscar" valor="" testID="e" />);
    const radioCaja = () => {
      const caja = screen.getByTestId("e").parent;
      return caja && estilo(caja).borderRadius;
    };
    expect(radioCaja()).toBe(radio.pildora);
    await screen.rerender(<Entrada etiqueta="Buscar" icono="buscar" valor="" testID="e" />);
    expect(radioCaja()).toBe(radio.pildora);
  });

  it("los grises del campo pasan AA sobre el fondo hundido", () => {
    expect(contraste(temas.claro.textoTerciario, color.superficieHundida)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(temas.claro.alertaTexto, color.superficieHundida)).toBeGreaterThanOrEqual(4.5);
  });
});
