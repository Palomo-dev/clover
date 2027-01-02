import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import C1Rifas from "@/pantallas/f1/C1Rifas";
import C2Ficha from "@/pantallas/f1/C2Ficha";
import C3Comprobante from "@/pantallas/f1/C3Comprobante";
import C3Garantias from "@/pantallas/f1/C3Garantias";
import { HojaFiltros, SIN_FILTROS } from "@/pantallas/f1/comun/filtros";
import { crearRepoPrueba } from "../utilidades";
import { CARRO, conParametros, limpiar, MOTO, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

const mockFuentes: string[] = [];
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: (fuente: string) => {
    mockFuentes.push(fuente);
    return (jest.requireActual("react") as { useState: <T>(f: () => T) => [T] }).useState(() => ({ play: () => {}, pause: () => {}, addListener: () => ({ remove: () => {} }) }))[0];
  },
}));

beforeEach(() => {
  mockFuentes.length = 0;
  limpiar();
});

describe("C1 · Rifas", () => {
  it("muestra las rifas en venta con sus datos y abre la ficha al tocar una tarjeta", async () => {
    /* Sin nadie en vivo: con uno, la moto sale también arriba (`pruebas/vivo`). */
    await pintar(<C1Rifas />, { repositorio: crearRepoPrueba({ vivo: { escenas: {} } }) });
    expect(await screen.findByText("Moto Yamaha MT-03 2027")).toBeTruthy();
    expect(screen.getByText("Portátil 14 pulgadas")).toBeTruthy();
    expect(screen.getByText("4 rifas para ti")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
    await fireEvent.press(screen.getAllByRole("button", { name: /Moto Yamaha MT-03 2027/ })[0]!);
    expect(rutas.push).toHaveBeenCalledWith(`/rifa/${MOTO}`);
  });

  it("«Sin compra mínima» es un interruptor: apagado por omisión, recalcula el botón y «Limpiar» lo apaga", async () => {
    const aplicar = jest.fn();
    const rifas = await crearRepoPrueba().rifas();
    const conMinimo = rifas.slice(0, 3).map((r, i) => ({ ...r, compraMinima: i === 0 ? 5 : 1 }));
    await pintar(<HojaFiltros visible onCerrar={() => undefined} filtros={SIN_FILTROS} onAplicar={aplicar} rifas={conMinimo} ciudad={null} />);
    const interruptor = () => screen.getByRole("switch", { name: "Sin compra mínima" });
    expect(screen.getByText("Solo rifas que venden desde 1 boleto")).toBeTruthy();
    expect(screen.queryByText("Sin mínimo")).toBeNull();
    expect(interruptor().props.accessibilityState.checked).toBe(false);
    expect(screen.getByRole("button", { name: "Ver 3 rifas" })).toBeTruthy();
    await fireEvent.press(interruptor());
    expect(interruptor().props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole("button", { name: "Ver 2 rifas" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Limpiar" }));
    expect(interruptor().props.accessibilityState.checked).toBe(false);
    await fireEvent.press(interruptor());
    await fireEvent.press(screen.getByRole("button", { name: "Ver 2 rifas" }));
    expect(aplicar).toHaveBeenCalledWith({ ...SIN_FILTROS, sinMinimo: true });
  });
});

describe("C2 · Ficha de la rifa", () => {
  it("muestra precio, vendidos, sorteo y garantías; «Elegir números» lleva a C4", async () => {
    conParametros({ id: MOTO });
    await pintar(<C2Ficha />);
    expect(await screen.findByText("Valor del premio")).toBeTruthy();
    expect(screen.getAllByText("$ 32.000.000").length).toBeGreaterThan(0);
    expect(screen.getByText("640 vendidos · 18 en reserva")).toBeTruthy();
    expect(screen.getAllByText("342 disponibles").length).toBeGreaterThan(0);
    expect(screen.getByText("Las ventas cierran el 14/01/2027 a las 23:00.")).toBeTruthy();
    expect(screen.getByText("Si termina en 427, gana el 0427.")).toBeTruthy();
    /* Una rifa «Verificada por Clover» no dice que está autorizada. */
    expect(screen.getByText("Esta rifa no tiene todavía autorización de operador.")).toBeTruthy();
    expect(screen.queryByText("Autorizada")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Elegir números" }));
    expect(rutas.push).toHaveBeenCalledWith(`/numeros/${MOTO}`);
  });

  it("al tocar la foto se abre en grande y se cierra", async () => {
    conParametros({ id: MOTO });
    await pintar(<C2Ficha />);
    await fireEvent.press((await screen.findAllByRole("imagebutton", { name: /^Ver en grande: / }))[0]!);
    expect(screen.getByTestId("visor-paginas")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    expect(screen.queryByTestId("visor-paginas")).toBeNull();
  });

  it("abre el video que el rifador subió con el premio, no uno de Descubrir", async () => {
    conParametros({ id: MOTO });
    const base = crearRepoPrueba();
    const repositorio = {
      ...base,
      rifa: async (id: string) => {
        const r = await base.rifa(id);
        return { ...r, rifa: { ...r.rifa, videoPremio: { fuente: "https://api.test/rifas/RF-1/video", duracion: 32 } } };
      },
    };
    await pintar(<C2Ficha />, { repositorio });
    await fireEvent.press(await screen.findByRole("button", { name: "Ver video, 0:32" }));
    expect(mockFuentes).toContain("https://api.test/rifas/RF-1/video");
  });

  it("con ventas cerradas y boleto comprado, lleva a tu boleto", async () => {
    conParametros({ id: "iphone-17-pro" });
    await pintar(<C2Ficha />);
    await fireEvent.press(await screen.findByRole("button", { name: "Ver mi boleto" }));
    expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/boleto\//));
    expect(screen.queryByRole("button", { name: "Elegir números" })).toBeNull();
  });

  it.each([
    ["no_ganador", "Este boleto no ganó"],
    ["ganador", "Este boleto ganó"],
  ] as const)("ya sorteada, dice qué pasó con tu boleto: %s", async (estado, texto) => {
    const base = crearRepoPrueba();
    const lista = await base.boletos();
    const mio = lista.find((b) => b.rifa.id === "iphone-17-pro")!;
    base.boletos = async () => [{ ...mio, boleto: { ...mio.boleto, estado } }];
    conParametros({ id: "iphone-17-pro" });
    await pintar(<C2Ficha />, { repositorio: base });
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(screen.queryByText("Confirmando el resultado")).toBeNull();
  });

  it("con ventas cerradas cambia la barra de compra", async () => {
    conParametros({ id: "iphone-17-pro" });
    await pintar(<C2Ficha />, { repositorio: crearRepoPrueba({ sesionIniciada: false }) });
    expect(await screen.findByText(/^(Sorteo pendiente|Sorteada)$/)).toBeTruthy();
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
  it("en una rifa verificada, las tres que faltan dicen «Todavía no» y no tienen comprobante", async () => {
    conParametros({ id: MOTO });
    await pintar(<C3Garantias />);
    expect(await screen.findByText("Verificada por Clover")).toBeTruthy();
    expect(screen.getAllByText(/^Todavía no\./)).toHaveLength(3);
    expect(screen.getAllByRole("link", { name: /^Ver comprobante/ })).toHaveLength(2);
  });

  it("lista los cinco sellos en orden y abre el comprobante", async () => {
    conParametros({ id: CARRO });
    await pintar(<C3Garantias />);
    expect(await screen.findByText("Rifador verificado")).toBeTruthy();
    expect(screen.getByText("Factura N.º 000000 · $ 95.000.000")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /^Ver comprobante/ })).toHaveLength(5);
    await fireEvent.press(screen.getByRole("link", { name: "Ver comprobante: Entrega respaldada" }));
    expect(rutas.push).toHaveBeenCalledWith(`/rifa/${CARRO}/garantias/${CARRO}-poliza`);
  });

  it("la vista del comprobante muestra sus filas y cómo verificarlo", async () => {
    conParametros({ id: CARRO, comprobante: `${CARRO}-poliza` });
    await pintar(<C3Comprobante />);
    expect(await screen.findByText("Vigente")).toBeTruthy();
    expect(screen.getByText("Aseguradora aliada")).toBeTruthy();
    expect(screen.getByLabelText("Vista previa, página 1 de 3")).toBeTruthy();
    expect(screen.getByText("Puedes confirmar esta póliza directamente con la aseguradora usando el número N.º 000000.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Página 1 de 3. Siguiente página" }));
    await waitFor(() => expect(screen.getByText("Página 2 de 3")).toBeTruthy());
  });
});
