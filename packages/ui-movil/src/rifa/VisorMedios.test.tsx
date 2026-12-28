import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { VisorMedios } from "./VisorMedios";

const MEDIOS = [
  { clave: "video", etiqueta: "Video del premio", nodo: (visible: boolean) => <Text>{visible ? "corre" : "quieto"}</Text> },
  { clave: "1", etiqueta: "Foto 1 de 2", imagen: "https://ejemplo.test/1.jpg" },
  { clave: "2", etiqueta: "Foto 2 de 2", imagen: "https://ejemplo.test/2.jpg" },
];

describe("VisorMedios", () => {
  it("abre en la página tocada, cuenta las páginas y el video solo corre cuando se ve", async () => {
    await render(<VisorMedios visible medios={MEDIOS} inicial={1} onCerrar={() => {}} />);
    expect(screen.getByText("2 / 3")).toBeTruthy();
    expect(screen.getByText("quieto")).toBeTruthy();
    expect(screen.getByText("Toca dos veces para acercar")).toBeTruthy();
    await fireEvent.scroll(screen.getByTestId("visor-paginas"), { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    expect(screen.getByText("1 / 3")).toBeTruthy();
    expect(screen.getByText("corre")).toBeTruthy();
  });

  it("se cierra con la X y cerrado no pinta nada", async () => {
    const cerrar = jest.fn();
    const { rerender } = await render(<VisorMedios visible medios={MEDIOS} onCerrar={cerrar} />);
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    expect(cerrar).toHaveBeenCalledTimes(1);
    await rerender(<VisorMedios visible={false} medios={MEDIOS} onCerrar={cerrar} />);
    expect(screen.queryByText("1 / 3")).toBeNull();
  });
});
