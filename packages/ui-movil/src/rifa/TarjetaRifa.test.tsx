import { fireEvent, render, screen } from "@testing-library/react-native";
import { BotonIcono } from "../base/BotonIcono";
import { Boton } from "../base/Boton";
import { FotoPremio } from "./FotoPremio";
import { TarjetaRifa } from "./TarjetaRifa";
import { esMono, estilo } from "../utiles-prueba";

const base = {
  titulo: "Moto Yamaha MT-03 2027",
  precio: "$ 80.000",
  fechaSorteo: "15/01/2027",
  boletos: "1.000 boletos",
  vendidos: 640,
  total: 1000,
};

describe("TarjetaRifa", () => {
  it("se anuncia con precio, sorteo y porcentaje, y responde", async () => {
    const alPulsar = jest.fn();
    await render(<TarjetaRifa {...base} onPress={alPulsar} />);
    const t = screen.getByRole("button", {
      name: "Moto Yamaha MT-03 2027, boleto $ 80.000, sorteo 15/01/2027, 64 % vendido",
    });
    await fireEvent.press(t);
    expect(alPulsar).toHaveBeenCalled();
  });

  it("precio completo en la familia de marca y siempre con el sello", async () => {
    await render(<TarjetaRifa {...base} />);
    expect(esMono(screen.getByText("$ 80.000"))).toBe(true);
    expect(screen.getByLabelText("Verificada por Clover")).toBeTruthy();
  });

  it("destacada: en Trébol, con el valor del premio", async () => {
    await render(<TarjetaRifa {...base} destacada premio="$ 32.000.000" />);
    expect(screen.getByText("Premio de $ 32.000.000")).toBeTruthy();
    expect(screen.getByText("360 disponibles")).toBeTruthy();
  });

  it("vertical: foto a sangre arriba, con la fecha y dónde se vende encima", async () => {
    await render(
      <TarjetaRifa {...base} formato="vertical" alcance="Solo Medellín" foto={<FotoPremio proporcion="1:1" testID="foto" />} />,
    );
    const foto = estilo(screen.getByTestId("foto"));
    expect(foto).toMatchObject({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 });
    expect(foto.aspectRatio).toBeUndefined();
    expect(screen.getByText("Sortea el 15/01/2027")).toBeTruthy();
    expect(screen.getByText("Solo Medellín")).toBeTruthy();
    expect(screen.getByText("por boleto")).toBeTruthy();
  });

  it("la compra mínima se ve en los dos formatos, solo si la rifa la tiene", async () => {
    await render(
      <>
        <TarjetaRifa {...base} minimo="Desde 5: $ 10.000" />
        <TarjetaRifa {...base} minimo="Desde 5: $ 10.000" formato="vertical" />
        <TarjetaRifa {...base} />
      </>,
    );
    expect(screen.getAllByText("Desde 5: $ 10.000")).toHaveLength(2);
  });

  it("guardar y la acción son botones aparte: no abren la rifa", async () => {
    const abrir = jest.fn();
    const guardar = jest.fn();
    const comprar = jest.fn();
    await render(
      <TarjetaRifa
        {...base}
        formato="vertical"
        onPress={abrir}
        guardar={<BotonIcono icono="guardar" etiqueta="Guardar" onPress={guardar} />}
        accion={<Boton onPress={comprar}>Elegir números</Boton>}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir números" }));
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(comprar).toHaveBeenCalledTimes(1);
    expect(abrir).not.toHaveBeenCalled();
  });
});
