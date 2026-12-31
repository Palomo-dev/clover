/** El sorteo con número al azar mientras se juega, y su prueba. */
import { type SorteoRifa } from "@clover/datos-compradores";
import { act, fireEvent, screen } from "@testing-library/react-native";
import type * as React from "react";
import Sorteo from "@/pantallas/compra2026/Sorteo";
import SorteoPrueba from "@/pantallas/compra2026/SorteoPrueba";
import { rutaDeEnlace } from "@/pantallas/cuenta/rutas";
import { conParametros, limpiar, MOTO, rutas } from "../f1/ayuda";
import { pintarNuevo as pintar, repoCon, sinConexion } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("./ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

const mockVideo: { fuente?: unknown; jugador?: { muted: boolean }; emitir: (evento: string, datos: unknown) => void } = { emitir: () => undefined };
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: (fuente: unknown, preparar: (j: unknown) => void) =>
    (jest.requireActual("react") as typeof React).useState(() => {
      const oyentes = new Map<string, Set<(d: unknown) => void>>();
      const j = {
        muted: false,
        play: () => undefined,
        addListener: (evento: string, f: (d: unknown) => void) => {
          const lista = oyentes.get(evento) ?? new Set();
          oyentes.set(evento, lista.add(f));
          return { remove: () => lista.delete(f) };
        },
      };
      preparar(j);
      Object.assign(mockVideo, { fuente, jugador: j, emitir: (evento: string, d: unknown) => oyentes.get(evento)?.forEach((f) => f(d)) });
      return j;
    })[0],
}));

const TRACER = "yamaha-tracer-9gt";
type Escenario = "antes" | "en_vivo" | "numero_recibido" | "senal_caida" | "resultado" | "sin_vender";

const repo = (sorteo: Escenario, cambiar: (s: SorteoRifa) => SorteoRifa = (s) => s) => {
  const base = repoCon({}, { transparencia: { sorteo } });
  const original = base.sorteo.bind(base);
  return Object.assign(base, { sorteo: async (id: string) => cambiar(await original(id)), suscribirSorteo: () => () => undefined });
};
const abrir = async (Pantalla: typeof Sorteo, ...a: Parameters<typeof repo>) => {
  conParametros({ id: TRACER });
  await pintar(<Pantalla />, { repositorio: repo(...a) });
};

beforeEach(limpiar);

describe("mientras se juega", () => {
  it("dice que está en vivo y que espera el número", async () => {
    await abrir(Sorteo, "en_vivo");
    expect(await screen.findByText("En vivo")).toBeTruthy();
    expect(screen.getByText("Esperando el número")).toBeTruthy();
    expect(screen.getByLabelText("El número todavía no llega")).toBeTruthy();
    expect(screen.queryByText("Ver la prueba completa")).toBeNull();
  });

  it("si la señal arranca antes de la hora, ya está en vivo; si sigue después del número, no dice que terminó", async () => {
    await abrir(Sorteo, "en_vivo", (s) => ({ ...s, momento: "antes" }));
    expect(await screen.findByText("En vivo")).toBeTruthy();
    expect(screen.getByText("Ya casi empieza")).toBeTruthy();
    expect(screen.queryByText("Aún no empieza")).toBeNull();
    await screen.unmount();
    await abrir(Sorteo, "resultado", (s) => ({ ...s, ...(s.transmision ? { transmision: { ...s.transmision, estado: "en_vivo" as const } } : {}) }));
    expect(await screen.findByText("En vivo")).toBeTruthy();
    expect(screen.queryByText("Terminó")).toBeNull();
  });

  it("apenas llega, muestra el número y que falta mirar si se vendió", async () => {
    await abrir(Sorteo, "numero_recibido");
    expect(await screen.findByText("Llegó el número")).toBeTruthy();
    expect(screen.getByText("Verificando el boleto")).toBeTruthy();
    expect(screen.getByText("Miramos si se vendió.")).toBeTruthy();
    expect(screen.queryByText("Ganó el boleto")).toBeNull();
  });

  it("si se cae la señal, el sorteo sigue y dice dónde más verlo", async () => {
    await abrir(Sorteo, "senal_caida");
    expect(await screen.findByText("Reconectando")).toBeTruthy();
    expect(screen.getByText("La señal se cortó un momento")).toBeTruthy();
    expect(screen.getByText("El número llega aquí aunque falle el video")).toBeTruthy();
    expect(screen.getByText("Míralo mientras tanto en")).toBeTruthy();
    expect(screen.queryByText("También en")).toBeNull();
  });
});

describe("con video de verdad", () => {
  const conVideo = (video: string) => (s: SorteoRifa): SorteoRifa => ({ ...s, ...(s.transmision ? { transmision: { ...s.transmision, video } } : {}) });

  it("muestra la señal al aire, deja quitar el sonido y cuenta a quien mira", async () => {
    const base = repo("en_vivo", conVideo("https://stream.mux.com/uno.m3u8"));
    const presencia = jest.fn(async (..._: unknown[]) => undefined);
    conParametros({ id: TRACER });
    await pintar(<Sorteo />, { repositorio: Object.assign(base, { presenciaSorteo: presencia }) });
    expect(await screen.findByText("Esperando el número")).toBeTruthy();
    expect(mockVideo.fuente).toEqual({ uri: "https://stream.mux.com/uno.m3u8", contentType: "hls" });
    expect(presencia).toHaveBeenCalledWith(TRACER, expect.objectContaining({ destino: "app" }));
    await act(async () => mockVideo.emitir("playingChange", { isPlaying: true }));
    expect(screen.queryByText("Esperando el número")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Silenciar" }));
    expect(screen.getByRole("button", { name: "Activar el sonido" })).toBeTruthy();
    expect(mockVideo.jugador?.muted).toBe(true);
    await act(async () => mockVideo.emitir("statusChange", { status: "error" }));
    expect(screen.getByText("Esperando el número")).toBeTruthy();
  });

  it("sin video no hay reproductor", async () => {
    await abrir(Sorteo, "en_vivo");
    expect(await screen.findByText("Esperando el número")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Silenciar" })).toBeNull();
  });
});

describe("al terminar", () => {
  const conGrabacion = (enlace?: string) => (s: SorteoRifa): SorteoRifa => ({ ...s, ...(s.transmision ? { transmision: { ...s.transmision, estado: "finalizada", grabacion: { duracionSegundos: 840, ...(enlace ? { enlace } : {}) } } } : {}) });

  it("solo ofrece la grabación si se puede abrir", async () => {
    await abrir(Sorteo, "resultado", conGrabacion("https://videos.ejemplo.com/1"));
    expect(await screen.findByRole("button", { name: "Ver la grabación, 14 minutos" })).toBeTruthy();
  });

  it("sin enlace no hay botón de grabación", async () => {
    await abrir(Sorteo, "resultado", conGrabacion());
    expect(await screen.findByText("Ganó el boleto")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /grabación/ })).toBeNull();
  });

  it("lleva a la prueba", async () => {
    await abrir(Sorteo, "resultado");
    await fireEvent.press(await screen.findByRole("button", { name: /^Ver la prueba completa/ }));
    expect(rutas.push).toHaveBeenCalledWith(`/rifa/${TRACER}/prueba`);
  });
});

describe("la prueba del sorteo", () => {
  it("muestra las horas, el número completo y la huella de la lista", async () => {
    await abrir(SorteoPrueba, "resultado");
    expect(await screen.findByText("Así salió el número ganador")).toBeTruthy();
    expect(screen.getByText("La lista se cerró antes")).toBeTruthy();
    expect(screen.getByText("Gana el boleto 31508")).toBeTruthy();
    expect(screen.getByText("Huella de la lista")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ver el número completo"));
    expect(screen.getByText(/^\d{20,}$/)).toBeTruthy();
  });

  it("descarga el documento del servidor", async () => {
    conParametros({ id: TRACER });
    const r = repo("resultado");
    const descargar = jest.fn(sinConexion);
    await pintar(<SorteoPrueba />, { repositorio: Object.assign(r, { modo: "api", descargar }) });
    await fireEvent.press(await screen.findByRole("button", { name: "Descargar la prueba" }));
    expect(descargar).toHaveBeenCalledWith(expect.stringMatching(/^\/rifas\/[^/]+\/prueba-sorteo\.pdf$/));
  });

  it("si el número cayó en un boleto sin vender, no dice que alguien ganó", async () => {
    await abrir(SorteoPrueba, "sin_vender");
    expect(await screen.findByText("Sin ganador en este intento")).toBeTruthy();
    expect(screen.queryByText("Ganó el boleto")).toBeNull();
    expect(screen.queryByRole("button", { name: "Descargar la prueba" })).toBeNull();
  });

  it("antes del número dice cuándo sale", async () => {
    await abrir(SorteoPrueba, "antes");
    expect(await screen.findByText("La prueba sale con el número")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Descargar la prueba" })).toBeNull();
  });

  it("si no carga, ofrece reintentar", async () => {
    conParametros({ id: TRACER });
    await pintar(<SorteoPrueba />, { repositorio: repoCon({ sorteo: sinConexion }) });
    expect(await screen.findByText("No pudimos cargar la prueba")).toBeTruthy();
  });

  it("el enlace de la web abre la prueba en la app", () => {
    expect(rutaDeEnlace(`https://goclover.app/rifas/${MOTO}/sorteo/prueba`)).toBe(`/rifa/${MOTO}/prueba`);
  });
});
