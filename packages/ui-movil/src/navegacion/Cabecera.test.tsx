import { fireEvent, render, screen } from "@testing-library/react-native";
import { Cabecera } from "./Cabecera";
import { BotonIcono } from "../base/BotonIcono";
import { esMono } from "../utiles-prueba";

describe("Cabecera", () => {
  it("con logo: lleva la firma de Clover y las acciones", async () => {
    await render(<Cabecera variante="logo" acciones={<BotonIcono icono="buscar" etiqueta="Buscar" />} />);
    expect(screen.getByLabelText("Clover")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Buscar" })).toBeTruthy();
  });

  it("con título: el título es encabezado, el subtítulo va en mono y atrás responde", async () => {
    const alVolver = jest.fn();
    await render(<Cabecera titulo="Elige tus números" subtitulo="Moto Yamaha MT-03 2027" alVolver={alVolver} />);
    expect(screen.getByRole("header", { name: "Elige tus números" })).toBeTruthy();
    expect(esMono(screen.getByText("Moto Yamaha MT-03 2027"))).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Volver" }));
    expect(alVolver).toHaveBeenCalled();
  });

  it("grande: rótulo y título h2", async () => {
    await render(<Cabecera variante="grande" rotulo="Boletos" titulo="Tus boletos" />);
    expect(screen.getByRole("header", { name: "Tus boletos" })).toBeTruthy();
    expect(screen.getByText("Boletos")).toBeTruthy();
  });
});
