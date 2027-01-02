/** El en vivo llega por dos caminos: si el primero se congela o falla, la app pasa sola al otro. */
import { act } from "@testing-library/react-native";
import type * as React from "react";
import { AppState } from "react-native";
import { VideoDeRifador } from "@/adaptadores/video";
import { repoCon } from "../compra2026/ayuda";
import { limpiar, MOTO, pintar } from "../f1/ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
const mockFuentes: string[] = [];
const mockVideo = { va: 0, guardado: -1, emitir: (_evento: string, _datos: unknown): void => undefined };
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: ({ uri }: { uri: string }) =>
    (jest.requireActual("react") as typeof React).useState(() => {
      const oyentes = new Map<string, Set<(d: unknown) => void>>();
      mockFuentes.push(uri);
      mockVideo.emitir = (evento, d) => oyentes.get(evento)?.forEach((f) => f(d));
      return {
        get currentTime() {
          return mockVideo.va;
        },
        get bufferedPosition() {
          return mockVideo.guardado;
        },
        playing: true,
        play: () => undefined,
        pause: () => undefined,
        addListener: (evento: string, f: (d: unknown) => void) => {
          const lista = oyentes.get(evento) ?? new Set();
          oyentes.set(evento, lista.add(f));
          return { remove: () => lista.delete(f) };
        },
      };
    })[0],
}));

const UNO = "https://uno.ejemplo.com/v.m3u8";
const DOS = "https://dos.ejemplo.com/v.m3u8";
const segundos = async (n: number, anda: boolean) => {
  for (let i = 0; i < n; i++) {
    if (anda) mockVideo.va += 1;
    await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
  }
};
const fallar = () => act(async () => mockVideo.emitir("statusChange", { status: "error" }));
const nada = () => undefined;
const video = (fuente: string, respaldo?: string, sinSenal?: string[]) => <VideoDeRifador rifaId={MOTO} fuente={fuente} respaldo={respaldo} sinSenal={sinSenal} silenciado onSeVe={nada} etiqueta="En vivo" />;
const abrir = (respaldo?: string, sinSenal?: string[]) => pintar(video(UNO, respaldo, sinSenal), { repositorio: repoCon({}) });

beforeEach(() => {
  mockFuentes.length = 0;
  mockVideo.va = 0;
  mockVideo.guardado = -1;
  jest.useFakeTimers();
  /* La espera entre intentos lleva una parte al azar: aquí, siempre la misma. */
  jest.spyOn(Math, "random").mockReturnValue(0.5);
});
afterEach(() => {
  jest.spyOn(Math, "random").mockRestore();
  jest.useRealTimers();
  limpiar();
});

it("si anda, no se mueve; si se congela, pasa al otro en menos de 15 segundos y se queda", async () => {
  await abrir(DOS);
  await segundos(30, true);
  expect(mockFuentes).toEqual([UNO]);
  await segundos(9, false);
  expect(mockFuentes).toEqual([UNO, DOS]);
  await segundos(30, true);
  expect(mockFuentes).toEqual([UNO, DOS]);
});

it("con un error pasa de una vez; si el otro tampoco sirve, vuelve y desde ahí se espacia", async () => {
  await abrir(DOS);
  await fallar();
  await segundos(3, true);
  await fallar();
  await segundos(3, true);
  expect(mockFuentes).toEqual([UNO, DOS, UNO]);
  await fallar();
  await segundos(3, true);
  expect(mockFuentes).toHaveLength(3);
});

it("con un solo camino, si falla o se congela abre el mismo", async () => {
  await abrir();
  await fallar();
  await segundos(6, true);
  expect(mockFuentes).toEqual([UNO, UNO]);
  await segundos(20, false);
  expect(mockFuentes).toEqual([UNO, UNO, UNO]);
});

it("si deja de llegar video nuevo, pasa al otro aunque todavía se vea lo guardado", async () => {
  mockVideo.guardado = 20;
  await abrir(DOS);
  await segundos(13, true);
  expect(mockFuentes).toEqual([UNO, DOS]);
});

it("abre el que tiene señal, y al fallar no se va a uno que no la tiene", async () => {
  await abrir(DOS, [UNO]);
  await segundos(3, true);
  expect(mockFuentes).toEqual([DOS]);
  await fallar();
  await segundos(6, true);
  expect(mockFuentes).toEqual([DOS, DOS]);
});

it("con una llamada encima no cambia de camino", async () => {
  await abrir(DOS);
  await segundos(5, true);
  const antes = AppState.currentState;
  AppState.currentState = "inactive";
  await segundos(60, false);
  AppState.currentState = antes;
  await segundos(3, true);
  expect(mockFuentes).toEqual([UNO]);
});
