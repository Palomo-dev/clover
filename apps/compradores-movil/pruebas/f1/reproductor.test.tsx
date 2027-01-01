/**
 * C17 · reproductor de Descubrir (pedido del usuario, 01/12/2026 y 31/12/2026): avance automático, información que
 * se oculta a los 4 s, tocar y mantener presionado el centro y los costados, la barra que se arrastra y modo accesible.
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
import { leerPreferencia, olvidarPreferencias } from "@/datos/preferencias";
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

  it("el centro pausa mientras se mantiene, la derecha va al doble y la izquierda a la mitad", () => {
    expect(reproduce(true, { pausado: false, presionado: true }, "centro")).toBe(false);
    expect(reproduce(true, { pausado: false, presionado: true }, "derecha")).toBe(true);
    expect(velocidadDe(true, "derecha")).toBe(2);
    expect(velocidadDe(true, "izquierda")).toBe(0.5);
    expect(velocidadDe(true, "centro")).toBe(1);
    expect(velocidadDe(false, "derecha")).toBe(1);
    /* Al soltar vuelve a la que había elegido tocando. */
    expect(velocidadDe(false, null, 1.5)).toBe(1.5);
    expect(velocidadDe(true, "derecha", 1.5)).toBe(2);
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

  const superficie = () => screen.getByTestId("superficie-v-mt03-cerca");
  /** Un toque corto en ese lugar del ancho (390). */
  const tocarEn = async (x: number) => {
    await fireEvent(superficie(), "pressIn", { nativeEvent: { locationX: x - BORDE_VOLVER, locationY: 300 } });
    await fireEvent.press(superficie());
    await fireEvent(superficie(), "pressOut");
  };
  const avance = () => screen.getAllByTestId("c17-avance", { includeHiddenElements: true })[0]!.props.accessibilityValue.now as number;
  /** Arrastra la barra por esos lugares del ancho y suelta en el último. */
  const arrastrar = async (...xs: number[]) => {
    const barra = screen.getAllByTestId("c17-avance")[0]!;
    const en = (x: number) => ({ nativeEvent: { pageX: x, locationX: x } });
    await fireEvent(barra, "responderGrant", en(xs[0]!));
    for (const x of xs.slice(1)) await fireEvent(barra, "responderMove", en(x));
    return () => fireEvent(barra, "responderRelease", en(xs.at(-1)!));
  };

  it("tocar el centro pausa y muestra la información y por dónde va; otro toque sigue", async () => {
    await pintarConAlto();
    await esperarMs(OCULTAR_INFO_MS + 800);
    expect(infoOculta()).toBe(true);
    await tocarEn(195);
    expect(screen.getByTestId("c17-indicador-pausa")).toBeTruthy();
    expect(screen.getByText(/^0:0\d \/ 1666:40$/)).toBeTruthy();
    expect(screen.getByTestId("c17-bolita")).toBeTruthy();
    expect(infoOculta()).toBe(false);
    await tocarEn(195);
    expect(screen.queryByTestId("c17-indicador-pausa")).toBeNull();
    expect(screen.queryByTestId("c17-bolita")).toBeNull();
  });

  it("tocar la derecha va a 1,5×, a 2× y vuelve a normal; «Más» dice en cuál va", async () => {
    await pintarConAlto();
    await tocarEn(350);
    expect(screen.getByText("Más rápido · 1,5×")).toBeTruthy();
    expect(screen.getByTestId("c17-senal-toque")).toBeTruthy();
    await tocarEn(350);
    expect(screen.getByText("Más rápido · 2×")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Más" }));
    expect(await screen.findByRole("button", { name: "Velocidad 2×. Volver a velocidad normal" })).toBeTruthy();
    expect(screen.getByText("También tocando la derecha")).toBeTruthy();
    expect(screen.getByText("También tocando el centro")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Velocidad 2×. Volver a velocidad normal" }));
    expect(screen.queryByTestId("c17-pastilla-velocidad")).toBeNull();
    await esperarMs(900);
    expect(screen.queryByTestId("c17-senal-toque")).toBeNull();
  });

  it("en pausa, tocar la derecha sigue sin cambiar la velocidad", async () => {
    await pintarConAlto();
    await tocarEn(195);
    await tocarEn(350);
    expect(screen.queryByTestId("c17-indicador-pausa")).toBeNull();
    expect(screen.queryByTestId("c17-pastilla-velocidad")).toBeNull();
  });

  it("con el dedo quieto en la barra, el video queda donde se detuvo", async () => {
    await pintarConAlto();
    await arrastrar(20, 60, 120, 195);
    await esperarMs(300);
    /* Si el sistema le quita el toque no hay último aviso: queda lo que ya había llevado. */
    await fireEvent(screen.getAllByTestId("c17-avance")[0]!, "responderTerminate", {});
    await esperarMs(600);
    await tocarEn(195);
    expect(screen.getByText(/^83\d:\d\d \/ 1666:40$/)).toBeTruthy();
  });

  it("arrastrar la barra lo lleva a otra parte; mientras tanto solo quedan la hora y la franja legal", async () => {
    await pintarConAlto();
    /* También está el del video de al lado, que no se ve. */
    const comprar = () => screen.queryAllByRole("button", { name: /^Elegir números/ }).length;
    const habia = comprar();
    const soltar = await arrastrar(20, 100, 195);
    /* La mitad de 100.000 s. */
    expect(screen.getByTestId("c17-tiempo")).toBeTruthy();
    expect(screen.getByText("833:20")).toBeTruthy();
    expect(infoOculta()).toBe(true);
    expect(comprar()).toBe(habia - 1);
    expect(screen.getAllByText("Verificada por Clover · +18 · Juega con responsabilidad").length).toBeGreaterThan(0);
    await soltar();
    expect(screen.queryByTestId("c17-tiempo")).toBeNull();
    expect(comprar()).toBe(habia);
    expect(infoOculta()).toBe(false);
    expect(avance()).toBeGreaterThanOrEqual(50_000);
    /* No quedó en pausa. */
    expect(screen.queryByTestId("c17-indicador-pausa")).toBeNull();
    await esperarMs(600);
    expect(avance()).toBeGreaterThanOrEqual(50_000);
  });

  it("tocar la izquierda vuelve cinco segundos, también en pausa", async () => {
    await pintarConAlto();
    await tocarEn(195);
    await (await arrastrar(20, 195))();
    await esperarMs(500);
    const antes = avance();
    await tocarEn(50);
    expect(screen.getByText("5 s atrás")).toBeTruthy();
    expect(avance()).toBe(antes - 5);
    expect(screen.getByTestId("c17-indicador-pausa")).toBeTruthy();
  });

  it("si el dedo sube desde la barra no la mueve", async () => {
    await pintarConAlto();
    const barra = screen.getAllByTestId("c17-avance")[0]!;
    await fireEvent(barra, "responderGrant", { nativeEvent: { pageX: 300, locationX: 300 } });
    await fireEvent(barra, "responderMove", { nativeEvent: { pageX: 302, locationX: 302 } });
    await fireEvent(barra, "responderTerminate", { nativeEvent: { pageX: 302, locationX: 302 } });
    expect(avance()).toBeLessThan(100);
    expect(infoOculta()).toBe(false);
  });

  it("la primera vez explica los toques, con el video quieto, y no vuelve", async () => {
    olvidarPreferencias();
    await pintarConAlto();
    expect(screen.getByText("Así manejas el video")).toBeTruthy();
    await esperarMs(1000);
    expect(avance()).toBe(0);
    await fireEvent.press(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByTestId("c17-ayuda")).toBeNull();
    expect(leerPreferencia("toques-video")).toBe("1");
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

  it.each([
    [330, "Más rápido · 2×"],
    [40, "Más lento · 0,5×"],
  ])("mantener un costado (%i) cambia la velocidad mientras dura: %s", async (x, texto) => {
    await pintarConAlto();
    await fireEvent(superficie(), "pressIn", { nativeEvent: { locationX: x, locationY: 300 } });
    await fireEvent(superficie(), "longPress");
    expect(screen.getByText(texto)).toBeTruthy();
    await fireEvent(superficie(), "pressOut");
    expect(screen.queryByTestId("c17-pastilla-velocidad")).toBeNull();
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
    expect(await screen.findByRole("button", { name: "Velocidad normal. Cambiar a 1,5×" })).toBeTruthy();
  });
});
