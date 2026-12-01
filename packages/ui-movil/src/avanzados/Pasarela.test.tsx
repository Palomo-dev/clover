import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { color, familiaMovil } from "@clover/tokens";
import { Pasarela, type MedioPago } from "./Pasarela";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

const medios: MedioPago[] = [
  { clave: "pse", etiqueta: "PSE" },
  { clave: "tarjeta", etiqueta: "Tarjeta débito o crédito" },
  { clave: "nequi", etiqueta: "Nequi" },
  { clave: "daviplata", etiqueta: "Daviplata" },
];

const base = {
  concepto: "Boleto 0427 · Moto Yamaha MT-03 2027",
  total: "$ 80.000",
  medios,
  proveedor: "Pasarela de ejemplo",
  alElegirMedio: () => undefined,
  alPagar: () => undefined,
};

describe("Pasarela", () => {
  it("dice quién procesa el pago y lleva la línea de juego responsable", async () => {
    await render(<Pasarela {...base} />);
    expect(screen.getByText("Pago procesado por Pasarela de ejemplo")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("nunca pide datos de tarjeta: no hay campos de texto", async () => {
    await render(<Pasarela {...base} medio="tarjeta" />);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/RCTSinglelineTextInputView|TextInput|CVV|Número de la tarjeta/);
  });

  it("los medios son radios con su estado; elegir uno avisa la clave", async () => {
    const alElegirMedio = jest.fn();
    await render(<Pasarela {...base} medio="pse" alElegirMedio={alElegirMedio} />);
    expect(screen.getByRole("radio", { name: "PSE" }).props.accessibilityState).toMatchObject({ checked: true });
    const nequi = screen.getByRole("radio", { name: "Nequi" });
    expect(nequi.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(nequi);
    expect(alElegirMedio).toHaveBeenCalledWith("nequi");
  });

  it("sin medio el botón de pagar está apagado; con medio, lleva a la pasarela", async () => {
    const alPagar = jest.fn();
    const { rerender } = await render(<Pasarela {...base} alPagar={alPagar} />);
    const apagado = screen.getByRole("button", { name: "Ir a pagar $ 80.000 en Pasarela de ejemplo" });
    expect(apagado.props.accessibilityState).toMatchObject({ disabled: true });
    await rerender(<Pasarela {...base} medio="pse" alPagar={alPagar} />);
    await fireEvent.press(screen.getByRole("button", { name: "Ir a pagar $ 80.000 en Pasarela de ejemplo" }));
    expect(alPagar).toHaveBeenCalledTimes(1);
  });

  it("el botón de compra es verde con texto tinta, nunca blanco", async () => {
    await render(<Pasarela {...base} medio="pse" />);
    const boton = screen.getByTestId("pasarela-pagar");
    const estilo = StyleSheet.flatten(typeof boton.props.style === "function" ? boton.props.style({ pressed: false }) : boton.props.style);
    expect(estilo.backgroundColor).toBe(color.verdeTrebol);
    expect(estilo.minHeight).toBeGreaterThanOrEqual(48);
    const texto = screen.getByText("Ir a pagar");
    expect(StyleSheet.flatten(texto.props.style).color).toBe(color.tinta);
  });

  it("el total va en mono", async () => {
    await render(<Pasarela {...base} />);
    expect(StyleSheet.flatten(screen.getByTestId("pasarela-total").props.style).fontFamily).toBe(familiaMovil.monoMedio);
  });

  it("cargando: el botón queda ocupado y apagado", async () => {
    await render(<Pasarela {...base} medio="pse" cargando />);
    const boton = screen.getByRole("button", { name: "Abriendo Pasarela de ejemplo" });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
  });
});
