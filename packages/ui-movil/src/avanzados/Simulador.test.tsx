import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { color, familiaMovil } from "@clover/tokens";
import { Simulador, calcularSimulador, type CostoSimulador } from "./Simulador";
import { formatoPesos } from "./_comun";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

const costos: CostoSimulador[] = [
  { etiqueta: "Derechos de explotación", valor: 11_200_000, detalle: "14 % del total emitido" },
  { etiqueta: "Comisión Clover", valor: (ingresos) => Math.round(ingresos * 0.08), detalle: "8 % de lo vendido" },
  { etiqueta: "Póliza", valor: 640_000 },
  { etiqueta: "Premio", valor: 32_000_000 },
];

const costosFijos: CostoSimulador[] = [
  { etiqueta: "Derechos de explotación", valor: 11_200_000 },
  { etiqueta: "Comisión Clover", valor: 6_400_000 },
  { etiqueta: "Póliza", valor: 640_000 },
  { etiqueta: "Premio", valor: 32_000_000 },
];

describe("formatoPesos", () => {
  it("escribe pesos con punto de miles, espacio tras el signo y menos tipográfico", () => {
    expect(formatoPesos(80_000)).toBe("$ 80.000");
    expect(formatoPesos(80_000_000)).toBe("$ 80.000.000");
    expect(formatoPesos(0)).toBe("$ 0");
    expect(formatoPesos(-2_000_000)).toBe("−$ 2.000.000");
  });
});

describe("Simulador", () => {
  it("calcula ingresos, costos (fijos o sobre lo vendido) y utilidad", () => {
    const todo = calcularSimulador(80_000, 1_000, costos);
    expect(todo.ingresos).toBe(80_000_000);
    expect(todo.totalCostos).toBe(11_200_000 + 6_400_000 + 640_000 + 32_000_000);
    expect(todo.utilidad).toBe(29_760_000);
    const sesenta = calcularSimulador(80_000, 1_000, costos, 60);
    expect(sesenta.vendidos).toBe(600);
    expect(sesenta.utilidad).toBe(48_000_000 - (11_200_000 + 3_840_000 + 640_000 + 32_000_000));
  });

  it("muestra los valores en mono, en pesos, sin partirse", async () => {
    await render(<Simulador precio={80_000} boletos={1_000} costos={costos} />);
    const ingresos = screen.getByTestId("simulador-ingresos");
    expect(ingresos.props.children).toBe("$ 80.000.000");
    expect(StyleSheet.flatten(ingresos.props.style).fontFamily).toBe(familiaMovil.monoMedio);
    expect(ingresos.props.numberOfLines).toBe(1);
    expect(ingresos.props.ellipsizeMode).toBe("clip");
    expect(screen.getByLabelText("Utilidad: $ 29.760.000")).toBeTruthy();
    expect(screen.getByLabelText("Póliza: menos $ 640.000")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("la utilidad positiva va en verde de texto (#00804A), nunca Verde Trébol", async () => {
    await render(<Simulador precio={80_000} boletos={1_000} costos={costos} />);
    expect(StyleSheet.flatten(screen.getByTestId("simulador-utilidad").props.style).color).toBe(color.textoVerde);
  });

  it("con pérdida avisa en negro con ícono y palabra, nunca en rojo", async () => {
    await render(<Simulador precio={80_000} boletos={1_000} escenarios={[100, 60]} costos={costosFijos} />);
    await fireEvent.press(screen.getByRole("radio", { name: "Si vende el 60 %" }));
    const aviso = screen.getByRole("alert");
    expect(StyleSheet.flatten(aviso.props.style).backgroundColor).toBe(color.tinta);
    expect(JSON.stringify(screen.toJSON())).not.toContain(color.error);
    expect(screen.getByLabelText("Pérdida: −$ 2.240.000")).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId("simulador-utilidad").props.style).color).toBe(color.tinta);
  });

  it("avisa si el premio no llega al mínimo legal", async () => {
    await render(<Simulador precio={80_000} boletos={1_000} costos={[]} premio={20_000_000} />);
    expect(screen.getByTestId("simulador-aviso-premio")).toBeTruthy();
    expect(screen.getByLabelText("Premio / total emitido: 25 %")).toBeTruthy();
  });

  it("con alCambiar, el precio y la cantidad se escriben y avisan el cambio", async () => {
    const alCambiar = jest.fn();
    await render(<Simulador precio={80_000} boletos={1_000} costos={costos} alCambiar={alCambiar} />);
    const precio = screen.getByLabelText("Precio del boleto");
    expect(precio.props.value).toBe("80.000");
    await fireEvent.changeText(precio, "90.000");
    expect(alCambiar).toHaveBeenCalledWith({ precio: 90_000, boletos: 1_000 });
    await fireEvent.changeText(screen.getByLabelText("Cantidad de boletos"), "500");
    expect(alCambiar).toHaveBeenLastCalledWith({ precio: 80_000, boletos: 500 });
  });
});
