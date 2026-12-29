/**
 * C17 · reproductor de Descubrir (pedido del usuario, 01/12/2026): avance automático, información que
 * se oculta a los 4 s, mantener el centro para pausar y un costado para 2×, y modo accesible.
 */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import C17Descubrir from "@/pantallas/f1/C17Descubrir";
import {
  BORDE_VOLVER,
  OCULTAR_INFO_MS,
  puedeAvanzar,
  puedeOcultarInfo,
  reproduce,
  velocidadDe,
  zonaDeToque,
} from "@/pantallas/f1/comun/piezas";
import { crearRepoPrueba } from "../utilidades";
import { limpiar, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

const libre = { pausado: false, presionado: false, hojaAbierta: false, accesible: false };

describe("reglas del reproductor", () => {
  it("reparte la pantalla en tercios", () => {
    expect(zonaDeToque(40, 390)).toBe("izquierda");
    expect(zonaDeToque(195, 390)).toBe("centro");
    expect(zonaDeToque(350, 390)).toBe("derecha");
  });

  it("solo avanza solo si no hay pausa, presión, hoja ni modo accesible", () => {
    expect(puedeAvanzar(libre)).toBe(true);
    expect(puedeAvanzar({ ...libre, pausado: true })).toBe(false);
    expect(puedeAvanzar({ ...libre, presionado: true })).toBe(false);
    expect(puedeAvanzar({ ...libre, hojaAbierta: true })).toBe(false);
    expect(puedeAvanzar({ ...libre, accesible: true })).toBe(false);
  });

  it("no oculta la información en pausa, con hoja ni en modo accesible", () => {
    expect(puedeOcultarInfo(libre)).toBe(true);
    expect(puedeOcultarInfo({ ...libre, pausado: true })).toBe(false);
    expect(puedeOcultarInfo({ ...libre, hojaAbierta: true })).toBe(false);
    expect(puedeOcultarInfo({ ...libre, accesible: true })).toBe(false);
  });

  it("el centro pausa mientras se mantiene y los costados van a 2×", () => {
    expect(reproduce(true, { pausado: false, presionado: true }, "centro")).toBe(false);
    expect(reproduce(true, { pausado: false, presionado: true }, "derecha")).toBe(true);
    expect(velocidadDe(true, "izquierda")).toBe(2);
    expect(velocidadDe(true, "centro")).toBe(1);
    expect(velocidadDe(false, "derecha")).toBe(1);
  });

  it("deja libre el borde izquierdo para el gesto de volver de iOS", () => {
    expect(BORDE_VOLVER).toBeGreaterThanOrEqual(20);
  });
});

describe("C17 · reproductor en pantalla", () => {
  jest.setTimeout(900_000);
  let lector = false;
  beforeEach(() => {
    limpiar();
    lector = false;
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockImplementation(() => Promise.resolve(lector));
  });

  /* Temporizadores reales con videos largos: el reloj real del equipo de pruebas no los termina a mitad de una prueba. */
  async function pintarConAlto(duracionPrimero = 100_000) {
    const repo = crearRepoPrueba();
    const original = repo.descubrirPagina.bind(repo);
    repo.descubrirPagina = async (pedido) => {
      const p = await original(pedido);
      return { ...p, items: p.items.map((e, i) => ({ ...e, video: { ...e.video, duracion: i === 0 && !pedido?.cursor ? duracionPrimero : 100_000 } })) };
    };
    await pintar(<C17Descubrir />, { repositorio: repo });
    const area = await screen.findByTestId("c17-area");
    await fireEvent(area, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 761 } } });
    await screen.findByTestId("superficie-v-mt03-cerca");
  }
  const esperarMs = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
  /* La información oculta queda fuera del lector de pantalla: hay que incluir los elementos ocultos al buscarla. */
  const infoOculta = () =>
    screen.getAllByTestId("c17-info", { includeHiddenElements: true })[0]!.props.importantForAccessibility === "no-hide-descendants";

  it("oculta la información a los 4 s y deja la franja legal, el avance y «Elegir números»", async () => {
    await pintarConAlto();
    expect(infoOculta()).toBe(false);
    await esperarMs(OCULTAR_INFO_MS + 800);
    expect(infoOculta()).toBe(true);
    expect(screen.getAllByTestId("c17-franja-legal").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Verificada por Clover · +18 · Juega con responsabilidad").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("c17-avance", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Elegir números/ }).length).toBeGreaterThan(0);
  });

  it("un toque oculta la información y otro la vuelve a mostrar", async () => {
    await pintarConAlto();
    expect(infoOculta()).toBe(false);
    await fireEvent.press(screen.getByTestId("superficie-v-mt03-cerca"));
    expect(infoOculta()).toBe(true);
    await fireEvent.press(screen.getByTestId("superficie-v-mt03-cerca"));
    expect(infoOculta()).toBe(false);
  });

  it("mantener el centro pausa y al soltar sigue", async () => {
    await pintarConAlto();
    const superficie = screen.getByTestId("superficie-v-mt03-cerca");
    await fireEvent(superficie, "pressIn", { nativeEvent: { locationX: 170, locationY: 300 } });
    await fireEvent(superficie, "longPress");
    expect(screen.getByTestId("c17-indicador-pausa")).toBeTruthy();
    await fireEvent(superficie, "pressOut");
    expect(screen.queryByTestId("c17-indicador-pausa")).toBeNull();
  });

  it("mantener un costado reproduce a 2× con la pastilla visible", async () => {
    await pintarConAlto();
    const superficie = screen.getByTestId("superficie-v-mt03-cerca");
    await fireEvent(superficie, "pressIn", { nativeEvent: { locationX: 330, locationY: 300 } });
    await fireEvent(superficie, "longPress");
    expect(screen.getByTestId("c17-pastilla-2x")).toBeTruthy();
    await fireEvent(superficie, "pressOut");
    expect(screen.queryByTestId("c17-pastilla-2x")).toBeNull();
  });

  it("al terminar el video pasa solo al siguiente", async () => {
    /* Primer video de 2 s: al terminar, «Más» actúa sobre el segundo video. */
    await pintarConAlto(2);
    await esperarMs(4_000);
    await fireEvent.press(screen.getByRole("button", { name: "Más" }));
    await fireEvent.press(await screen.findByText("Reportar video"));
    expect(rutas.push).toHaveBeenCalledWith("/reportar?tipo=video&id=v-mt03-ficha");
  });

  it("en pausa no oculta la información", async () => {
    await pintarConAlto();
    await fireEvent.press(screen.getByRole("button", { name: "Más" }));
    await fireEvent.press(await screen.findByText("Pausar"));
    await esperarMs(OCULTAR_INFO_MS + 800);
    expect(infoOculta()).toBe(false);
    expect(screen.getByTestId("c17-indicador-pausa")).toBeTruthy();
  });

  it("con lector de pantalla la información no se oculta y pausar y velocidad tienen nombre", async () => {
    lector = true;
    await pintarConAlto();
    await esperarMs(OCULTAR_INFO_MS + 800);
    expect(infoOculta()).toBe(false);
    expect(screen.getByRole("button", { name: "Pausar el video" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Más" }));
    expect(await screen.findByRole("button", { name: "Velocidad normal. Reproducir a 2×" })).toBeTruthy();
  });
});
