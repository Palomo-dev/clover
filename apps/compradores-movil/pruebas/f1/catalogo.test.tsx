import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import C2Ficha from "@/pantallas/f1/C2Ficha";
import C3Comprobante from "@/pantallas/f1/C3Comprobante";
import C3Garantias from "@/pantallas/f1/C3Garantias";
import { conParametros, limpiar, MOTO, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

beforeEach(limpiar);

describe("C1 · Rifas", () => {
  it("muestra las rifas en venta con sus datos y abre la ficha al tocar una tarjeta", async () => {
    await pintar(<C1Rifas />);
    expect(await screen.findByText("Moto Yamaha MT-03 2027")).toBeTruthy();
    expect(screen.getByText("Portátil 14 pulgadas")).toBeTruthy();
    expect(screen.getByText("4 rifas en venta")).toBeTruthy();
    expect(screen.getByText("64 % vendido · 342 disponibles")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Moto Yamaha MT-03 2027, de Motos del Valle/ }));
    expect(rutas.push).toHaveBeenCalledWith(`/rifa/${MOTO}`);
  });

  it("la búsqueda sin resultados muestra el estado vacío", async () => {
    await pintar(<C1Rifas />);
    await screen.findByText("Moto Yamaha MT-03 2027");
    await fireEvent.changeText(screen.getByLabelText("Busca un premio o un rifador"), "yate");
    expect(await screen.findByText('No encontramos rifas para "yate"')).toBeTruthy();
  });

  it("busca también por rifador y filtra por categoría", async () => {
    await pintar(<C1Rifas />);
    await screen.findByText("Moto Yamaha MT-03 2027");
    await fireEvent.changeText(screen.getByLabelText("Busca un premio o un rifador"), "electro hogar");
    expect(await screen.findByText("Lavadora 20 kg")).toBeTruthy();
    expect(screen.queryByText("Moto Yamaha MT-03 2027")).toBeNull();
  });
});

describe("C2 · Ficha de la rifa", () => {
  it("muestra precio, vendidos, sorteo y garantías; «Elegir números» lleva a C4", async () => {
    conParametros({ id: MOTO });
    await pintar(<C2Ficha />);
    expect(await screen.findByText("Valor del premio")).toBeTruthy();
    expect(screen.getAllByText("$ 32.000.000").length).toBeGreaterThan(0);
    expect(screen.getByText("640 de 1.000 vendidos · 64 %")).toBeTruthy();
    expect(screen.getByText("342 disponibles")).toBeTruthy();
    expect(screen.getByText("Las ventas cierran el 15/01/2027 a las 18:00.")).toBeTruthy();
    expect(screen.getByText(/si el premio mayor termina en 427, gana el boleto 0427\./)).toBeTruthy();
    expect(screen.getByText("Autorizada · Res. 0000 de 2026")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Elegir números" }));
    expect(rutas.push).toHaveBeenCalledWith(`/numeros/${MOTO}`);
  });

  it("con ventas cerradas cambia la barra de compra", async () => {
    conParametros({ id: "iphone-17-pro" });
    await pintar(<C2Ficha />);
    expect(await screen.findByText("Sorteo pendiente")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver rifas parecidas" }));
    expect(rutas.navigate).toHaveBeenCalledWith("/rifas?categoria=Tecnolog%C3%ADa");
  });

  it("una rifa que no existe dice que ya no está disponible", async () => {
    conParametros({ id: "no-existe" });
    await pintar(<C2Ficha />);
    expect(await screen.findByText("Esta rifa ya no está disponible")).toBeTruthy();
  });
});

describe("C3 · Garantías", () => {
  it("lista los cinco sellos en orden y abre el comprobante", async () => {
    conParametros({ id: MOTO });
    await pintar(<C3Garantias />);
    expect(await screen.findByText("Rifador verificado")).toBeTruthy();
    expect(screen.getByText("Factura N.º 000000 · $ 32.000.000")).toBeTruthy();
    expect(screen.getByText("Comprobante N.º 000000 · $ 11.200.000")).toBeTruthy();
    expect(screen.getByText(/Vale el 40 % del total de boletos, el mínimo exigido\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver comprobante: Póliza vigente" }));
    expect(rutas.push).toHaveBeenCalledWith(`/rifa/${MOTO}/garantias/${MOTO}-poliza`);
  });

  it("la vista del comprobante muestra sus filas y cómo verificarlo", async () => {
    conParametros({ id: MOTO, comprobante: `${MOTO}-poliza` });
    await pintar(<C3Comprobante />);
    expect(await screen.findByText("Vigente")).toBeTruthy();
    expect(screen.getByText("Aseguradora aliada")).toBeTruthy();
    expect(screen.getByText("Vista previa · página 1 de 3")).toBeTruthy();
    expect(screen.getByText("Puedes confirmar esta póliza directamente con la aseguradora usando el número N.º 000000.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Página 1 de 3. Siguiente página" }));
    await waitFor(() => expect(screen.getByText("2 / 3")).toBeTruthy());
  });
});
