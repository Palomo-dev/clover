/** C17 · Descubrir por páginas: cargar más, contar lo visto de verdad, compartidos y la propuesta de ver más. */
import type { ElementoDescubrir, PaginaDescubrir, PedidoDescubrir, PropuestaGusto, RepositorioCompradores } from "@clover/datos-compradores";
import type * as React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, AppState, Share, type AppStateStatus } from "react-native";
import { router } from "expo-router";
import { guardarPreferencia } from "@/datos/preferencias";
import { olvidarCiudad } from "@/estado/ciudad";
import C17Descubrir from "@/pantallas/f1/C17Descubrir";
import { crearRepoPrueba } from "../utilidades";
import { conParametros, limpiar, pintar } from "./ayuda";

/* La pantalla con foco o sin él, como cuando se abre otra encima. */
const mockFoco = { si: true, oyentes: new Set<() => void>() };
jest.mock("expo-router", () => ({
  ...(jest.requireActual("./routerSimulado") as { fabricaRouter: () => object }).fabricaRouter(),
  useIsFocused: () =>
    (jest.requireActual("react") as typeof React).useSyncExternalStore(
      (f) => {
        mockFoco.oyentes.add(f);
        return () => mockFoco.oyentes.delete(f);
      },
      () => mockFoco.si,
    ),
}));

/* Un reproductor que solo avanza cuando la prueba lo dice. */
interface Jugador {
  playing: boolean;
  currentTime: number;
  duration: number;
  emitir: (evento: string, datos?: unknown) => void;
}
const mockJugadores = new Map<string, Jugador>();
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: (fuente: string, preparar: (j: unknown) => void) =>
    (jest.requireActual("react") as typeof React).useState(() => {
      const oyentes = new Map<string, Set<(d: unknown) => void>>();
      const j = {
        playing: false,
        currentTime: 0,
        duration: 30,
        play: () => void (j.playing = true),
        pause: () => void (j.playing = false),
        addListener: (evento: string, f: (d: unknown) => void) => {
          const lista = oyentes.get(evento) ?? new Set();
          oyentes.set(evento, lista.add(f));
          return { remove: () => lista.delete(f) };
        },
        emitir: (evento: string, datos: unknown = {}) => oyentes.get(evento)?.forEach((f) => f(datos)),
      };
      preparar(j);
      mockJugadores.set(fuente, j);
      return j;
    })[0],
}));

jest.mock("expo-linking", () => ({ createURL: (ruta: string) => `clover://${ruta}` }));

const ALTO = 761;
const elegirCali = () => guardarPreferencia("ciudad", JSON.stringify({ elegida: { municipio: "76001", nombre: "Cali", departamento: "Valle del Cauca", origen: "elegida" }, recientes: [] }));
const PROPUESTA: PropuestaGusto = { categoria: "motos", nombre: "Motos", texto: "Has visto varias motos, ¿quieres ver más?" };
let cambiarEstadoApp: (e: AppStateStatus) => void = () => undefined;

beforeEach(() => {
  limpiar();
  guardarPreferencia("ciudad", "");
  olvidarCiudad();
  mockFoco.si = true;
  mockJugadores.clear();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false);
  const oyentes = new Set<(e: AppStateStatus) => void>();
  cambiarEstadoApp = (e) => oyentes.forEach((f) => f(e));
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, f) => {
    oyentes.add(f as (e: AppStateStatus) => void);
    return { remove: () => oyentes.delete(f as (e: AppStateStatus) => void) } as never;
  });
});

const enfocar = (si: boolean) =>
  act(async () => {
    mockFoco.si = si;
    mockFoco.oyentes.forEach((f) => f());
  });
const estadoApp = (e: AppStateStatus) => act(async () => cambiarEstadoApp(e));
const reproducir = (id: string, segundo: number) =>
  act(async () => {
    const j = mockJugadores.get(`video://${id}`)!;
    j.currentTime = segundo;
    j.emitir("timeUpdate", { currentTime: segundo });
  });

/** Páginas con los videos `v0…`, todos con reproductor salvo los de `sinFuente`. */
async function armar(paginas: number[], { sinFuente = [] as string[], conSesion = true } = {}) {
  const repo = crearRepoPrueba({ sesionIniciada: conSesion });
  const base = (await repo.descubrirPagina()).items;
  let n = 0;
  const listas = paginas.map((cuantos) =>
    Array.from({ length: cuantos }, (): ElementoDescubrir => {
      const e = base[n % base.length]!;
      const id = `v${n++}`;
      return { ...e, video: { ...e.video, id, duracion: 100_000, fuente: sinFuente.includes(id) ? undefined : `video://${id}` } };
    }),
  );
  const pedir = jest.fn(async (p: PedidoDescubrir = {}): Promise<PaginaDescubrir> => {
    const i = Number(p.cursor ?? 0);
    return { items: listas[i] ?? [], ...(i + 1 < listas.length ? { cursor: String(i + 1) } : {}) };
  });
  const registrarVista = jest.fn(async (): Promise<PropuestaGusto | null> => null);
  const registrarCompartido = jest.fn(async () => undefined);
  Object.assign(repo, { descubrirPagina: pedir, registrarVista, registrarCompartido } satisfies Partial<RepositorioCompradores>);
  return { repo, pedir, registrarVista, registrarCompartido, todos: listas.flat() };
}

async function abrir(repo: RepositorioCompradores, primero = "v0") {
  await pintar(<C17Descubrir />, { repositorio: repo });
  await fireEvent(await screen.findByTestId("c17-area"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: ALTO } } });
  await screen.findByTestId(`superficie-${primero}`);
}
/** Desliza hasta la página `i` de una lista con `total` páginas. */
const deslizarA = async (i: number, total: number) => {
  const lista = screen.getByTestId("c17-lista");
  await fireEvent(lista, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: ALTO } } });
  await fireEvent(lista, "contentSizeChange", 390, ALTO * total);
  await fireEvent.scroll(lista, {
    nativeEvent: { contentOffset: { x: 0, y: ALTO * i }, contentSize: { width: 390, height: ALTO * total }, layoutMeasurement: { width: 390, height: ALTO } },
  });
};

describe("los premios de un combo", () => {
  it("tocar uno lleva el video a donde sale; se marca el que se está viendo", async () => {
    const { repo, todos, registrarVista } = await armar([1]);
    const e = todos[0]!;
    e.rifa = { ...e.rifa, estado: "en_venta", cierreVentas: "2099-01-01T00:00:00Z", esCombo: true, premios: ["Moto", "Nevera", "Televisor"].map((nombre, i) => ({ id: `p${i}`, orden: i + 1, nombre, valor: 1_000_000 })) };
    e.video = { ...e.video, duracion: 30, premios: [{ premioId: "p0", desde: 0, hasta: 12 }, { premioId: "p2", desde: 12, hasta: 30 }] };
    await abrir(repo);
    await reproducir("v0", 5);
    /* De la nevera no se sabe cuándo sale: no se pulsa. */
    expect(screen.queryByRole("tab", { name: "Nevera" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Moto" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Televisor" }));
    expect(mockJugadores.get("video://v0")!.currentTime).toBe(12);
    await reproducir("v0", 20);
    expect(screen.getByRole("tab", { name: "Televisor" })).toBeSelected();
    await enfocar(false);
    expect(registrarVista).toHaveBeenCalledWith("v0", { segundos: 20, salida: "otra", premioId: "p2" });
  });
});

describe("cargar más", () => {
  it("pide la otra página cuando faltan cinco y solo al final dice que los viste todos", async () => {
    const { repo, pedir } = await armar([7, 2]);
    await abrir(repo);
    expect(pedir).toHaveBeenCalledTimes(1);
    await deslizarA(1, 8);
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(2));
    expect(pedir).toHaveBeenLastCalledWith({ cursor: "1" });
    expect(screen.getByTestId("superficie-v1")).toBeTruthy();
    await deslizarA(7, 10);
    expect(await screen.findByTestId("superficie-v7")).toBeTruthy();
    await deslizarA(9, 10);
    expect(await screen.findByText("Viste todos los videos")).toBeTruthy();
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it("sin ciudad dice por qué no hay videos y deja elegirla; al elegirla se piden los de allá", async () => {
    const { repo, pedir } = await armar([0], { conSesion: false });
    await pintar(<C17Descubrir />, { repositorio: repo });
    await fireEvent(await screen.findByTestId("c17-area"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: ALTO } } });
    expect(await screen.findByText("Solo ves los videos de todo el país")).toBeTruthy();
    expect(screen.queryByText("Todavía no hay videos")).toBeNull();
    expect(pedir).toHaveBeenLastCalledWith({});
    await fireEvent.press(screen.getByText("Elegir mi ciudad"));
    expect(router.push).toHaveBeenCalledWith("/ciudad?de=descubrir");
    await act(async () => elegirCali());
    await waitFor(() => expect(pedir).toHaveBeenLastCalledWith({ municipio: "76001" }));
  });

  it("sin ningún video publicado no dice que los viste todos", async () => {
    const { repo } = await armar([0]);
    elegirCali();
    await pintar(<C17Descubrir />, { repositorio: repo });
    await fireEvent(await screen.findByTestId("c17-area"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: ALTO } } });
    expect(await screen.findByText("Todavía no hay videos")).toBeTruthy();
    expect(screen.queryByText("Viste todos los videos")).toBeNull();
    expect(screen.queryByText("Volver a empezar")).toBeNull();
    expect(screen.getByText("Ver rifas")).toBeTruthy();
  });

  it("«Volver a empezar» abre de nuevo y vuelve al primero", async () => {
    const { repo, pedir } = await armar([2]);
    await abrir(repo);
    await deslizarA(2, 3);
    await fireEvent.press(await screen.findByRole("button", { name: "Volver a empezar" }));
    expect(await screen.findByTestId("superficie-v0")).toBeTruthy();
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(pedir.mock.lastCall?.[0]?.cursor).toBeUndefined();
  });

  it("si falla la otra página, lo cargado sigue y «Reintentar» trae lo que falta", async () => {
    const { repo, pedir, todos } = await armar([2, 1]);
    pedir.mockResolvedValueOnce({ items: todos.slice(0, 2), cursor: "1" }).mockRejectedValueOnce(new Error("sin red")).mockResolvedValue({ items: todos.slice(2) });
    await abrir(repo);
    await deslizarA(2, 3);
    expect(await screen.findByText("No pudimos cargar más videos")).toBeTruthy();
    expect(screen.queryByText("Viste todos los videos")).toBeNull();
    expect(screen.queryByText("Sin conexión")).toBeNull();
    expect(screen.getByTestId("superficie-v1")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByTestId("superficie-v2")).toBeTruthy();
  });

  it("mientras carga la otra muestra que está cargando, no el final", async () => {
    const { repo, pedir, todos } = await armar([1]);
    pedir.mockResolvedValueOnce({ items: todos, cursor: "1" }).mockReturnValue(new Promise(() => undefined));
    await abrir(repo);
    await deslizarA(1, 2);
    expect(await screen.findByLabelText("Cargando más videos")).toBeTruthy();
    expect(screen.queryByText("Viste todos los videos")).toBeNull();
  });

  it("un video pedido que no vino en la primera página se abre de primero", async () => {
    const { repo, todos } = await armar([3]);
    const pedido = { ...todos[0]!, video: { ...todos[0]!.video, id: "v-lejos", fuente: "video://v-lejos" } };
    repo.videoDescubrir = jest.fn(async () => pedido);
    conParametros({ video: "v-lejos" });
    await abrir(repo, "v-lejos");
    expect(repo.videoDescubrir).toHaveBeenCalledWith("v-lejos");
    await waitFor(() => expect(mockJugadores.get("video://v-lejos")?.playing).toBe(true));
  });

  it("seguir y guardar cambian lo cargado, también en las páginas que llegaron después", async () => {
    const { repo } = await armar([2, 2]);
    repo.guardarRifa = jest.fn(async () => undefined);
    await abrir(repo);
    await deslizarA(2, 5);
    await screen.findByTestId("superficie-v2");
    const antes = screen.queryAllByRole("button", { name: "Guardada. Quitar de guardadas" }).length;
    await fireEvent.press(screen.getAllByRole("button", { name: "Guardar" })[0]!);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Guardada. Quitar de guardadas" }).length).toBeGreaterThan(antes));
    expect(repo.guardarRifa).toHaveBeenCalledTimes(1);
  });
});

describe("contar lo visto", () => {
  it("cuenta el segundo del reproductor, una vez, al pasar al siguiente", async () => {
    const { repo, registrarVista } = await armar([3]);
    await abrir(repo);
    await reproducir("v0", 1.4);
    await deslizarA(1, 4);
    await waitFor(() => expect(registrarVista).toHaveBeenCalledTimes(1));
    expect(registrarVista).toHaveBeenCalledWith("v0", { segundos: 1, salida: expect.any(String) });
  });

  it("al llegar al final cuenta lo que dura de verdad", async () => {
    const { repo, registrarVista } = await armar([3]);
    await abrir(repo);
    await reproducir("v0", 29.6);
    await act(async () => mockJugadores.get("video://v0")!.emitir("playToEnd"));
    await waitFor(() => expect(registrarVista).toHaveBeenCalledWith("v0", { segundos: 30, salida: expect.any(String) }));
  });

  it("sin video que reproducir, en pausa o sin arrancar no inventa segundos", async () => {
    const { repo, registrarVista } = await armar([3], { sinFuente: ["v0"] });
    await abrir(repo);
    await act(() => new Promise<void>((r) => setTimeout(r, 800)));
    await deslizarA(1, 4);
    await screen.findByTestId("superficie-v1");
    await reproducir("v1", 0);
    await act(async () => void (mockJugadores.get("video://v1")!.playing = false));
    await reproducir("v1", 12);
    await deslizarA(2, 4);
    await screen.findByTestId("superficie-v2");
    expect(registrarVista).not.toHaveBeenCalled();
  });

  it("al abrir otra pantalla cuenta una vez, y al volver empieza otra cuenta", async () => {
    const { repo, registrarVista } = await armar([3]);
    await abrir(repo);
    await reproducir("v0", 5);
    await enfocar(false);
    expect(registrarVista.mock.calls).toEqual([["v0", { segundos: 5, salida: "otra" }]]);
    await enfocar(true);
    await reproducir("v0", 2);
    await enfocar(false);
    expect(registrarVista).toHaveBeenCalledTimes(2);
    expect(registrarVista).toHaveBeenLastCalledWith("v0", { segundos: 2, salida: "otra" });
  });

  it("al guardar el celular cuenta una vez aunque pase por «inactivo»", async () => {
    const { repo, registrarVista } = await armar([3]);
    await abrir(repo);
    await reproducir("v0", 7);
    await estadoApp("inactive");
    expect(registrarVista).not.toHaveBeenCalled();
    await estadoApp("background");
    expect(registrarVista.mock.calls).toEqual([["v0", { segundos: 7, salida: "otra" }]]);
    await estadoApp("active");
    await reproducir("v0", 9);
    await estadoApp("background");
    expect(registrarVista).toHaveBeenCalledTimes(2);
  });
});

describe("compartidos", () => {
  it.each([
    ["sharedAction", 1],
    ["dismissedAction", 0],
  ] as const)("con %s se registra %i veces", async (accion, veces) => {
    const { repo, registrarCompartido } = await armar([2]);
    registrarCompartido.mockRejectedValue(new Error("sin red"));
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: Share[accion] } as Awaited<ReturnType<typeof Share.share>>);
    await abrir(repo);
    await fireEvent.press(screen.getAllByRole("button", { name: "Compartir" })[0]!);
    await waitFor(() => expect(compartir).toHaveBeenCalled());
    await act(async () => undefined);
    expect(registrarCompartido.mock.calls).toEqual(veces ? [["v0"]] : []);
    expect(screen.queryByText(/No pudimos/)).toBeNull();
  });
});

describe("la propuesta", () => {
  async function conPropuesta() {
    const armado = await armar([4]);
    armado.registrarVista.mockResolvedValue(PROPUESTA);
    const responder = jest.fn(async (_c: string, r: string) => (r === "si" ? "Listo. Te mostraremos más motos." : "Listo. Todo sigue como estaba."));
    armado.repo.responderPropuesta = responder;
    const anunciar = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    await abrir(armado.repo);
    await reproducir("v0", 9);
    await deslizarA(1, 5);
    await screen.findByText(PROPUESTA.texto);
    return { ...armado, responder, anunciar };
  }

  it("se anuncia, no pausa el video ni quita «Elegir números», y al aceptar dice lo que contestó", async () => {
    const { responder, anunciar } = await conPropuesta();
    expect(anunciar).toHaveBeenCalledWith(PROPUESTA.texto);
    expect(mockJugadores.get("video://v1")!.playing).toBe(true);
    expect(screen.getAllByTestId("c17-franja-legal").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Elegir números/ }).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: "Sí, más" }));
    expect(responder).toHaveBeenCalledWith("motos", "si");
    expect(await screen.findByText("Listo. Te mostraremos más motos.")).toBeTruthy();
    expect(screen.queryByText(PROPUESTA.texto)).toBeNull();
  });

  it("la X la cierra como ignorada y no vuelve a salir otra", async () => {
    const { responder, registrarVista } = await conPropuesta();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar la pregunta" }));
    expect(responder).toHaveBeenCalledWith("motos", "ignorada");
    expect(screen.queryByText(PROPUESTA.texto)).toBeNull();
    await reproducir("v1", 9);
    await deslizarA(2, 5);
    await waitFor(() => expect(registrarVista).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(screen.queryByText(PROPUESTA.texto)).toBeNull();
  });

  it("si no se pudo guardar, lo dice y la pregunta sigue ahí", async () => {
    const { responder } = await conPropuesta();
    responder.mockRejectedValueOnce(new Error("sin red"));
    await fireEvent.press(screen.getByRole("button", { name: "No, gracias" }));
    expect(await screen.findByText("No pudimos guardar tu respuesta. Inténtalo de nuevo.")).toBeTruthy();
    expect(screen.getByText(PROPUESTA.texto)).toBeTruthy();
  });
});

jest.setTimeout(180_000);
describe("las dos pestañas", () => {
  /** «Para ti» trae `v0…` sin seguir a nadie salvo a A; «Siguiendo» trae `s0…`, de los rifadores A y B. */
  async function conSiguiendo() {
    const armado = await armar([4]);
    const de = (e: ElementoDescubrir, id: string, rifador: string, siguiendo: boolean): ElementoDescubrir => ({
      ...e,
      siguiendo,
      guardada: false,
      rifa: { ...e.rifa, id: `rifa-${rifador}` },
      rifador: { ...e.rifador, id: rifador, nombre: `Rifador ${rifador}` },
      video: { ...e.video, id, fuente: `video://${id}` },
    });
    const e = armado.todos[0]!;
    const paraTi = [de(e, "v0", "A", true), de(e, "v1", "C", false), de(e, "v2", "C", false), de(e, "v3", "C", false)];
    const primera = ["A", "B", "A", "B", "B", "B", "B"].map((r, i) => de(e, `s${i}`, r, true));
    armado.pedir.mockImplementation(async (p: PedidoDescubrir = {}) => {
      if (p.pestana !== "siguiendo") return { items: paraTi };
      return p.cursor ? { items: [de(e, "s7", "B", true)] } : { items: primera, cursor: "sig-2" };
    });
    armado.repo.seguir = jest.fn(async () => undefined);
    armado.repo.guardarRifa = jest.fn(async () => undefined);
    await abrir(armado.repo);
    return { ...armado, de, e };
  }
  const irAPestana = (nombre: string) => fireEvent.press(screen.getByRole("tab", { name: nombre }));
  const suena = (id: string) => waitFor(() => expect(mockJugadores.get(`video://${id}`)?.playing).toBe(true));

  it("«Siguiendo» va con su propio cursor, y al volver cada una sigue donde iba sin pedir otra vez", async () => {
    const { pedir } = await conSiguiendo();
    await deslizarA(2, 5);
    await suena("v2");
    await irAPestana("Siguiendo");
    await suena("s0");
    expect(pedir.mock.calls.slice(1)).toEqual([[{ pestana: "siguiendo" }]]);
    await deslizarA(1, 8);
    await suena("s1");
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(3));
    expect(pedir).toHaveBeenLastCalledWith({ pestana: "siguiendo", cursor: "sig-2" });
    await irAPestana("Para ti");
    await suena("v2");
    await irAPestana("Siguiendo");
    await suena("s1");
    expect(pedir).toHaveBeenCalledTimes(3);
  });

  it("dejar de seguir y guardar en una se ve en la otra", async () => {
    const { pedir } = await conSiguiendo();
    await irAPestana("Siguiendo");
    await suena("s0");
    await fireEvent.press(screen.getAllByRole("button", { name: "Guardar" })[0]!);
    await fireEvent.press(screen.getAllByRole("button", { name: "Dejar de seguir a Rifador A" })[0]!);
    await suena("s1");
    expect(screen.queryByTestId("superficie-s0")).toBeNull();
    const pedidos = pedir.mock.calls.length;
    await irAPestana("Para ti");
    await suena("v0");
    expect(screen.getByRole("button", { name: "Seguir a Rifador A" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardada. Quitar de guardadas" })).toBeTruthy();
    /* Volver a seguirlo lo devuelve sin pedir la lista: sus videos ya estaban. */
    await fireEvent.press(screen.getByRole("button", { name: "Seguir a Rifador A" }));
    await irAPestana("Siguiendo");
    /* Sigue en el que iba, aunque arriba volvieron otros. */
    await suena("s1");
    expect(screen.queryByTestId("superficie-s0")).toBeNull();
    await deslizarA(0, 9);
    await suena("s0");
    expect(pedir).toHaveBeenCalledTimes(pedidos);
  });

  it("al seguir a alguien nuevo, «Siguiendo» se pide de nuevo y ya trae sus videos", async () => {
    const { pedir, de, e } = await conSiguiendo();
    await irAPestana("Siguiendo");
    await suena("s0");
    await irAPestana("Para ti");
    await deslizarA(1, 5);
    await suena("v1");
    pedir.mockResolvedValue({ items: [de(e, "nuevo", "C", true)] });
    await fireEvent.press(screen.getAllByRole("button", { name: "Seguir a Rifador C" })[0]!);
    await irAPestana("Siguiendo");
    expect(await screen.findByTestId("superficie-nuevo")).toBeTruthy();
    expect(pedir).toHaveBeenLastCalledWith({ pestana: "siguiendo" });
  });

  it("si varias páginas llegan vacías pero quedan más, no dice que falló ni que no sigue a nadie", async () => {
    const { pedir } = await conSiguiendo();
    pedir.mockResolvedValue({ items: [], cursor: "otra" });
    await irAPestana("Siguiendo");
    expect(await screen.findByRole("button", { name: "Buscar más" })).toBeTruthy();
    expect(screen.queryByText("No pudimos cargar más videos")).toBeNull();
    expect(screen.queryByText("Aún no sigues a nadie")).toBeNull();
  });
});
