import { fireEvent, render, screen } from "@testing-library/react-native";
import { color, estadosNumero, medida } from "@clover/tokens";
import { Numero } from "./Numero";
import { haptica } from "../base/haptica";
import { Negativo } from "../base/tema";
import { esBlancoSobreVerde, esMono, estilo } from "../utiles-prueba";

const conSvg = (n: unknown): number =>
  (n as { queryAll: (f: (x: { props: Record<string, unknown> }) => boolean) => unknown[] }).queryAll(
    (x) => typeof x.props.d === "string" || x.props.r !== undefined,
  ).length;

describe("Numero", () => {
  it("libre: botón de 48 de alto con el número en mono", async () => {
    const alPulsar = jest.fn();
    await render(<Numero numero="0421" onPress={alPulsar} testID="n" />);
    await fireEvent.press(screen.getByRole("button", { name: "Número 0421, disponible" }));
    expect(alPulsar).toHaveBeenCalled();
    expect(estilo(screen.getByTestId("n")).height).toBeGreaterThanOrEqual(medida.areaTactil);
    expect(esMono(screen.getByText("0421"))).toBe(true);
  });

  it("vendido: tachado y deshabilitado", async () => {
    const alPulsar = jest.fn();
    await render(<Numero numero="0423" estado="vendido" onPress={alPulsar} />);
    const b = screen.getByRole("button", { name: "Número 0423, vendido" });
    expect(b).toBeDisabled();
    expect(estilo(screen.getByText("0423")).textDecorationLine).toBe("line-through");
  });

  it("seleccionado: negro con texto blanco", async () => {
    await render(<Numero numero="0427" estado="seleccionado" testID="n" />);
    const celda = screen.getByTestId("n");
    expect(estilo(celda).backgroundColor).toBe(estadosNumero.seleccionado.fondo);
    expect(estilo(screen.getByText("0427")).color).toBe(estadosNumero.seleccionado.texto);
    expect(screen.getByRole("button", { name: "Número 0427, seleccionado" })).toBeSelected();
  });

  it("reservado: amarillo de reserva con el reloj dentro de la celda", async () => {
    await render(<Numero numero="0422" estado="reservado" testID="n" />);
    const celda = screen.getByTestId("n");
    expect(estilo(celda).backgroundColor).toBe(color.reserva);
    expect(conSvg(celda)).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Número 0422, reservado por otra persona" })).toBeDisabled();
  });

  it("no vendido: borde discontinuo y no responde", async () => {
    const alPulsar = jest.fn();
    await render(<Numero numero="0499" estado="no-vendido" onPress={alPulsar} testID="n" />);
    expect(estilo(screen.getByTestId("n")).borderStyle).toBe("dashed");
    await fireEvent.press(screen.getByRole("button", { name: "Número 0499, no vendido" }));
    expect(alPulsar).not.toHaveBeenCalled();
  });

  it("«tuyo» y «mio» son el mismo estado", async () => {
    await render(
      <>
        <Numero numero="0431" estado="tuyo" testID="a" />
        <Numero numero="0431" estado="mio" testID="b" />
      </>,
    );
    const [a, b] = [screen.getByTestId("a"), screen.getByTestId("b")];
    expect(a.props.accessibilityLabel).toBe("Número 0431, tu boleto");
    expect(b.props.accessibilityLabel).toBe(a.props.accessibilityLabel);
    expect(estilo(a).backgroundColor).toBe(estadosNumero.tuyo.fondo);
    expect(estilo(b)).toEqual(estilo(a));
  });

  it("ganador: Trébol con texto negro y sin contorno, también sobre un bloque negro", async () => {
    await render(
      <>
        <Numero numero="0427" estado="ganador" estatico testID="claro" />
        <Negativo>
          <Numero numero="0428" estado="ganador" estatico testID="oscuro" />
        </Negativo>
      </>,
    );
    const claro = screen.getByTestId("claro");
    expect(estilo(claro)).toMatchObject({ backgroundColor: color.protagonista });
    expect(esBlancoSobreVerde(screen.getByText("0427"), claro)).toBe(false);
    expect(estilo(claro).borderColor).not.toBe("#000000");
    expect(estilo(screen.getByTestId("oscuro")).backgroundColor).toBe(color.protagonista);
  });

  it("elegir y soltar vibran leve; un vendido no", async () => {
    const seleccion = jest.spyOn(haptica, "seleccion").mockImplementation(() => undefined);
    await render(
      <>
        <Numero numero="0001" onPress={() => undefined} />
        <Numero numero="0002" estado="seleccionado" onPress={() => undefined} />
        <Numero numero="0003" estado="vendido" onPress={() => undefined} />
      </>,
    );
    for (const b of screen.getAllByRole("button")) await fireEvent.press(b);
    expect(seleccion).toHaveBeenCalledTimes(2);
    seleccion.mockRestore();
  });
});
