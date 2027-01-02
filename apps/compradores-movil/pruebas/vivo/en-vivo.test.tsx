/** El en vivo de un rifador: antes, al aire, cuando termina y cuando algo falla. */
import { conInvitado, ErrorDatos, type PaginaVivo, type PulsoAlAire, type PulsoVivo, type RepositorioCompradores, type TuControl } from "@clover/datos-compradores";
import type { EscenaVivo, OpcionesEjemplo } from "@clover/datos-compradores/ejemplo";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import type * as React from "react";
import { AppState, Share, type AppStateStatus } from "react-native";
import { almacenInvitado } from "@/datos/invitado";
import { olvidarPreferencias } from "@/datos/preferencias";
import { fijarIdioma, ProveedorIdioma } from "@/idiomas";
import C5Ingreso from "@/pantallas/f1/C5Ingreso";
import EnVivo from "@/pantallas/vivo/EnVivo";
import { repoCon, sinConexion } from "../compra2026/ayuda";
import { conParametros, limpiar, MOTO, pintar, rutas } from "../f1/ayuda";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("@/permisos/permisos", () => (jest.requireActual("../compra2026/ayuda") as { fabricaPermisos: () => unknown }).fabricaPermisos());

const mockVideo: { fuente?: unknown; montados: number; jugador?: { muted: boolean }; emitir: (evento: string, datos: unknown) => void } = { montados: 0, emitir: () => undefined };
jest.mock("expo-video", () => ({
  VideoView: () => null,
  useVideoPlayer: (fuente: unknown, preparar: (j: unknown) => void) => {
    const { useEffect, useState } = jest.requireActual("react") as typeof React;
    useEffect(() => {
      mockVideo.montados += 1;
      return () => void (mockVideo.montados -= 1);
    }, []);
    return useState(() => {
      const oyentes = new Map<string, Set<(d: unknown) => void>>();
      const j = {
        muted: false,
        play: () => undefined,
        pause: () => undefined,
        addListener: (evento: string, f: (d: unknown) => void) => {
          const lista = oyentes.get(evento) ?? new Set();
          oyentes.set(evento, lista.add(f));
          return { remove: () => lista.delete(f) };
        },
      };
      preparar(j);
      Object.assign(mockVideo, { fuente, jugador: j, emitir: (evento: string, d: unknown) => oyentes.get(evento)?.forEach((f) => f(d)) });
      return j;
    })[0];
  },
}));

const VIDEO = "https://stream.mux.com/vivo.m3u8";
const oyentes = new Set<(e: AppStateStatus) => void>();
jest.spyOn(AppState, "addEventListener").mockImplementation((_, f) => {
  oyentes.add(f as (e: AppStateStatus) => void);
  return { remove: () => oyentes.delete(f as (e: AppStateStatus) => void) } as ReturnType<typeof AppState.addEventListener>;
});
const app = (estado: AppStateStatus) => act(async () => oyentes.forEach((f) => f(estado)));

const conEscena = (escena: EscenaVivo, cambios: Partial<RepositorioCompradores> = {}, opciones: OpcionesEjemplo = {}) => repoCon(cambios, { ...opciones, vivo: { escenas: { [MOTO]: escena }, ...opciones.vivo } });
const abrir = async (repositorio: RepositorioCompradores) => {
  conParametros({ id: MOTO });
  await pintar(<EnVivo />, { repositorio });
  await pasar(10);
  return repositorio;
};
const pasar = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const boton = (name: string | RegExp) => screen.getByRole("button", { name });
const escribir = async (texto: string) => {
  const campo = screen.getByLabelText("Escribe un comentario");
  await fireEvent.changeText(campo, texto);
  await fireEvent(campo, "submitEditing");
};

beforeEach(() => {
  /* Un martes: el de ejemplo sale el sábado, y con la fecha de verdad diría «mañana» los viernes. */
  jest.useFakeTimers({ now: new Date("2027-01-05T10:00:00-05:00") });
  limpiar();
  olvidarPreferencias();
  oyentes.clear();
  mockVideo.montados = 0;
});
afterEach(() => jest.useRealTimers());

describe("con mucha gente mirando", () => {
  const MUCHA = { unoDe: 40, cadaMs: 5_000, conectados: 96_000 };
  const azar = Math.random;
  afterEach(() => void (Math.random = azar));

  /** Página y pulso con N = 40; lo de quien mira, pendiente. */
  async function llena() {
    const r = conEscena("en_vivo", {}, { vivo: { video: VIDEO } });
    const [p, { rifa }, pulso] = [await r.enVivo(MOTO), await r.rifa(MOTO), r.pulsoEnVivo.bind(r)];
    const conMucha = (x: PulsoVivo): PulsoVivo => (x.enVivo ? { ...x, ...MUCHA } : x);
    const { mio, ...sinMio } = p;
    Object.assign(r, {
      enVivo: async (): Promise<PaginaVivo> => ({ ...sinMio, ahora: conMucha(p.ahora), mioPendiente: true, ficha: rifa }),
      pulsoEnVivo: async (id: string) => conMucha(await pulso(id)),
      mioEnVivo: async () => ({ ...mio, sigue: true }),
    });
    return r;
  }

  it("el pulso va más espaciado; la ficha, el perfil y lo suyo no se piden al entrar", async () => {
    Math.random = () => 0.5;
    const r = await llena();
    const [pulso, rifa, rifador, mio] = (["pulsoEnVivo", "rifa", "rifador", "mioEnVivo"] as const).map((m) => jest.spyOn(r, m));
    await abrir(r);
    await pasar(10_200);
    expect([pulso, rifa, rifador, mio].map((f) => f!.mock.calls.length)).toEqual([2, 0, 0, 0]);
    expect(boton("Seguir")).toBeTruthy();
    await pasar(200_000);
    expect(mio!).toHaveBeenCalledTimes(1);
    expect(boton("Siguiendo")).toBeTruthy();
  });

  describe("mientras no se sabe si se autoexcluyó", () => {
    const SUYO = { sigue: false, meGusta: false, recordar: false, puedeComentar: true, esMio: false };
    const seOfrece = () => [screen.queryByRole("button", { name: "Elegir boleto" }), screen.queryByText(/^(Verificada por Clover|5 garantías) ·/)].map(Boolean);
    beforeEach(() => void (Math.random = () => 0.5));

    it("no hay ficha ni compra; aparecen apenas responde", async () => {
      const r = await llena();
      const libre = await r.control();
      let responder: (c: TuControl) => void = () => undefined;
      await abrir(Object.assign(r, { control: () => new Promise<TuControl>((listo) => (responder = listo)) }));
      await pasar(20_000);
      expect(seOfrece()).toEqual([false, false]);
      await act(async () => responder(libre));
      expect(seOfrece()).toEqual([true, true]);
    });

    it("si no se pudo saber, tampoco, y se pregunta pronto", async () => {
      const mioEnVivo = jest.fn<Promise<typeof SUYO>, []>(sinConexion);
      await abrir(Object.assign(await llena(), { control: sinConexion, mioEnVivo }));
      await pasar(31_000);
      expect(mioEnVivo).toHaveBeenCalled();
      await pasar(600_000);
      expect(seOfrece()).toEqual([false, false]);
      mioEnVivo.mockResolvedValue(SUYO);
      await pasar(65_000);
      expect(seOfrece()).toEqual([true, true]);
    });

    it("quien se autoexcluyó no la ve ni un momento", async () => {
      const r = await llena();
      const control = { ...(await r.control()), estado: "autoexclusion" as const };
      await abrir(Object.assign(r, { control: async () => control, mioEnVivo: async () => ({ ...SUYO, oculta: true }) }));
      expect(seOfrece()).toEqual([false, false]);
      await pasar(61_000);
      expect(seOfrece()).toEqual([false, false]);
    });
  });

  it("no avisa si no cae en la muestra, y el me gusta se ve ya pero se manda después", async () => {
    Math.random = () => 0.999;
    const r = await llena();
    const [presencia, dar] = [jest.spyOn(r, "presenciaEnVivo"), jest.spyOn(r, "meGustaEnVivo")];
    await abrir(r);
    await fireEvent.press(boton(/^Me gusta/));
    await pasar(31_000);
    expect([presencia.mock.calls.length, dar.mock.calls.length]).toEqual([0, 0]);
    await pasar(30_000);
    expect(dar).toHaveBeenCalledTimes(1);
  });
});

describe("antes del en vivo", () => {
  it("dice cuándo sale, deja recordarlo y quitarlo, y muestra el anterior", async () => {
    const r = conEscena("programado", {}, { vivo: { grabacion: { video: VIDEO, fecha: "2027-01-02T19:00:00-05:00", duracionSegundos: 2280 } } });
    const recordar = jest.spyOn(r, "recordarEnVivo");
    await abrir(r);
    expect(screen.getByText("Sale en vivo el sábado a las 7:00 p. m.")).toBeTruthy();
    expect(screen.getByText(/^(Verificada por Clover|5 garantías) · \+18 · Juega con responsabilidad$/)).toBeTruthy();
    await fireEvent.press(boton("Recordarme"));
    await pasar(10);
    await fireEvent.press(boton("Te lo recordamos"));
    await pasar(10);
    expect(boton("Recordarme")).toBeTruthy();
    expect(recordar.mock.calls).toEqual([[MOTO, true], [MOTO, false]]);
    expect(screen.getByText("2 de enero · 38 minutos")).toBeTruthy();
    expect(mockVideo.montados).toBe(0);
    await fireEvent.press(boton("Ver la grabación"));
    expect(mockVideo.fuente).toEqual({ uri: VIDEO, contentType: "hls" });
    expect(mockVideo.jugador?.muted).toBe(false);
    await fireEvent.press(boton("Ver la rifa"));
    expect(rutas.dismissTo).toHaveBeenCalledWith(`/rifa/${MOTO}`);
  });

  it("si recordar falla, vuelve atrás y lo dice", async () => {
    await abrir(conEscena("programado", { recordarEnVivo: sinConexion }));
    await fireEvent.press(boton("Recordarme"));
    await pasar(10);
    expect(boton("Recordarme")).toBeTruthy();
    expect(screen.getByText("No pudimos guardarlo. Inténtalo de nuevo.")).toBeTruthy();
  });

  it("cuando sale al aire, la misma pantalla pasa al video sola", async () => {
    const r = await abrir(conEscena("programado"));
    const luego = conEscena("en_vivo");
    Object.assign(r, { enVivo: luego.enVivo.bind(luego), pulsoEnVivo: luego.pulsoEnVivo.bind(luego) });
    await pasar(15_100);
    expect(screen.getByTestId("en-vivo")).toBeTruthy();
    expect(screen.getByText("¡Qué belleza de moto!", { exact: false })).toBeTruthy();
  });
});

describe("al aire", () => {
  it("muestra la foto hasta que el video se ve, y deja quitar el sonido", async () => {
    await abrir(conEscena("en_vivo", {}, { vivo: { video: VIDEO } }));
    expect(mockVideo.fuente).toEqual({ uri: VIDEO, contentType: "hls" });
    expect(screen.getByText("Ya casi empieza")).toBeTruthy();
    await act(async () => mockVideo.emitir("playingChange", { isPlaying: true }));
    expect(screen.queryByText("Ya casi empieza")).toBeNull();
    await fireEvent.press(boton("Silenciar"));
    expect(mockVideo.jugador?.muted).toBe(true);
    expect(boton("Activar el sonido")).toBeTruthy();
    await act(async () => mockVideo.emitir("statusChange", { status: "error" }));
    expect(screen.getByText("Reconectando…")).toBeTruthy();
  });

  it("si todavía no llega la señal, no monta el video", async () => {
    await abrir(conEscena("en_vivo"));
    expect(screen.getByText("Ya casi empieza")).toBeTruthy();
    expect(mockVideo.montados).toBe(0);
  });

  it("en segundo plano se detienen el pulso, la presencia y el video; al volver se pone al día de una", async () => {
    const r = conEscena("en_vivo", {}, { vivo: { video: VIDEO } });
    const pulso = jest.spyOn(r, "pulsoEnVivo");
    const presencia = jest.spyOn(r, "presenciaEnVivo");
    await abrir(r);
    await pasar(6_100);
    expect(pulso.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(presencia).toHaveBeenCalledTimes(1);
    await app("background");
    const [pulsos, presencias] = [pulso.mock.calls.length, presencia.mock.calls.length];
    await pasar(120_000);
    expect([pulso.mock.calls.length, presencia.mock.calls.length, mockVideo.montados]).toEqual([pulsos, presencias, 0]);
    await app("active");
    await pasar(10);
    expect(pulso.mock.calls.length).toBe(pulsos + 1);
    expect(mockVideo.montados).toBe(1);
    expect(presencia.mock.calls.length).toBe(presencias + 1);
  });

  it("el comentario propio se ve al instante y no se repite cuando llega en el pulso", async () => {
    await abrir(conEscena("en_vivo"));
    await escribir("  Voy por el 0427  ");
    expect(screen.getAllByText(/Voy por el 0427/)).toHaveLength(1);
    expect(screen.getByLabelText("Escribe un comentario").props.value).toBe("");
    await pasar(4_100);
    expect(screen.getAllByText(/Voy por el 0427/)).toHaveLength(1);
  });

  it("si el servidor lo rechaza, vuelve el texto con el motivo", async () => {
    const motivo = "Quita el teléfono, la cuenta o el enlace. En el en vivo no se comparten datos de contacto ni de pago.";
    await abrir(conEscena("en_vivo", { comentarEnVivo: async () => Promise.reject(new ErrorDatos("datos_invalidos" as ErrorDatos["codigo"], motivo)) }));
    await escribir("Escríbeme al 300 555 1234");
    await pasar(10);
    expect(screen.getByText(motivo)).toBeTruthy();
    expect(screen.getByLabelText("Escribe un comentario").props.value).toBe("Escríbeme al 300 555 1234");
    expect(within(screen.getByTestId("comentarios")).queryByText(/300 555 1234/)).toBeNull();
  });

  it("a quien el rifador calló no le sale el campo", async () => {
    const r = conEscena("en_vivo");
    const original = r.enVivo.bind(r);
    Object.assign(r, { enVivo: async (id: string): Promise<PaginaVivo> => ((p) => ({ ...p, ...(p.mio ? { mio: { ...p.mio, puedeComentar: false } } : {}) }))(await original(id)) });
    await abrir(r);
    expect(screen.getByText("No puedes comentar en este en vivo. Puedes seguir viéndolo.")).toBeTruthy();
    expect(screen.queryByLabelText("Escribe un comentario")).toBeNull();
  });

  it("distingue al rifador y muestra la pregunta fijada", async () => {
    const r = conEscena("en_vivo");
    const p = (await r.pulsoEnVivo(MOTO)) as PulsoAlAire;
    Object.assign(r, { pulsoEnVivo: async (): Promise<PulsoVivo> => ({ ...p, fijado: "2", comentarios: [...p.comentarios, { id: "9", autor: "clover", alias: "Clover", texto: "Paga siempre dentro de la app.", en: "2026-12-31T10:00:00-05:00" }] }) });
    await abrir(r);
    await pasar(3_100);
    expect(screen.getByText("Pregunta fijada")).toBeTruthy();
    expect(screen.getAllByText(/¿Se entrega con papeles\?/)).toHaveLength(2);
    expect(screen.getByText("Rifador")).toBeTruthy();
    expect(screen.getByText("Equipo")).toBeTruthy();
  });

  it("me gusta se da una vez y suma; si falla, vuelve atrás", async () => {
    const r = await abrir(conEscena("en_vivo"));
    const dar = jest.spyOn(r, "meGustaEnVivo");
    await fireEvent.press(boton("Me gusta, 842"));
    await pasar(10);
    await fireEvent.press(boton("Me gusta, 843"));
    expect(dar).toHaveBeenCalledTimes(1);
    await screen.unmount();
    await abrir(conEscena("en_vivo", { meGustaEnVivo: sinConexion }));
    await fireEvent.press(boton("Me gusta, 842"));
    await pasar(10);
    expect(boton("Me gusta, 842")).toBeTruthy();
    expect(screen.getByText("No pudimos guardarlo. Inténtalo de nuevo.")).toBeTruthy();
  });

  it("sigue al rifador y comparte el mismo enlace de la web", async () => {
    const r = conEscena("en_vivo");
    const seguir = jest.spyOn(r, "seguir");
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await abrir(r);
    const antes = screen.queryByRole("button", { name: "Seguir" }) ? "Seguir" : "Siguiendo";
    await fireEvent.press(boton(antes));
    expect(boton(antes === "Seguir" ? "Siguiendo" : "Seguir")).toBeTruthy();
    expect(seguir).toHaveBeenCalledWith(expect.any(String), antes === "Seguir");
    await fireEvent.press(boton("Compartir este en vivo"));
    expect(compartir).toHaveBeenCalledWith({ message: expect.stringMatching(new RegExp(`https://goclover\\.app/rifas/${MOTO}/en-vivo$`)) });
  });

  it("reportar pide el motivo, lo manda y lo confirma", async () => {
    const r = await abrir(conEscena("en_vivo"));
    const reportar = jest.spyOn(r, "reportarEnVivo");
    await fireEvent.press(boton("Reportar este en vivo"));
    await fireEvent.press(boton("Enviar el reporte"));
    expect(screen.getByText("Elige qué está pasando.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Pide que le paguen por fuera de Clover" }));
    await fireEvent.press(boton("Enviar el reporte"));
    await pasar(500);
    expect(reportar).toHaveBeenCalledWith(MOTO, { motivo: "pago_por_fuera" });
    expect(screen.getByText("Recibimos tu reporte")).toBeTruthy();
  });

  it("reconectando: lo dice y conserva los comentarios", async () => {
    await abrir(conEscena("reconectando", {}, { vivo: { video: VIDEO } }));
    expect(screen.getAllByText("Reconectando…").length).toBeGreaterThan(0);
    expect(screen.getByText(/¡Qué belleza de moto!/)).toBeTruthy();
  });

  it("si el pulso no responde, avisa y conserva lo que había", async () => {
    const r = await abrir(conEscena("en_vivo"));
    Object.assign(r, { pulsoEnVivo: sinConexion });
    await pasar(9_000);
    expect(screen.getByText("Reconectando…")).toBeTruthy();
    expect(screen.getByText(/¡Qué belleza de moto!/)).toBeTruthy();
  });

  it("al terminar pasa sola a la pantalla del final", async () => {
    const r = await abrir(conEscena("en_vivo"));
    const fin = conEscena("terminado");
    Object.assign(r, { enVivo: fin.enVivo.bind(fin), pulsoEnVivo: fin.pulsoEnVivo.bind(fin) });
    await pasar(4_000);
    expect(screen.getByText("El en vivo terminó")).toBeTruthy();
    expect(boton("Ver la rifa")).toBeTruthy();
  });
});

describe("elegir boleto sin salir", () => {
  const elegirUno = async () => {
    await fireEvent.press(boton("Elegir boleto"));
    await pasar(500);
    const hoja = screen.getByTestId("elegir-boleto");
    const libre = within(hoja).getAllByRole("button", { name: /^\d+, disponible$/ })[0]!;
    const numero = String(libre.props.accessibilityLabel).split(",")[0]!;
    await fireEvent.press(libre);
    return { hoja, numero };
  };

  it("se elige sobre el video, se reserva, se cierra la hoja y sigue al pago de siempre", async () => {
    const r = await abrir(conEscena("en_vivo"));
    const reservar = jest.spyOn(r, "reservar");
    const { numero } = await elegirUno();
    expect(screen.getByText("Te sigue hablando")).toBeTruthy();
    await fireEvent.press(boton("Seguir al pago"));
    await pasar(1_500);
    expect(reservar.mock.calls[0]?.slice(0, 2)).toEqual([MOTO, [numero]]);
    expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\/.+/));
    expect(screen.queryByTestId("elegir-boleto")).toBeNull();
  });

  it("si se acaban o cierran las ventas, se dice y se quita el botón", async () => {
    const r = await abrir(conEscena("en_vivo"));
    const uno = (await r.pulsoEnVivo(MOTO)) as PulsoAlAire;
    Object.assign(r, { pulsoEnVivo: async () => ({ ...uno, disponibles: 0 }) });
    await pasar(4_000);
    expect(screen.getByText("Se acabaron los boletos")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Elegir boleto" })).toBeNull();
    Object.assign(r, { pulsoEnVivo: async () => ({ ...uno, enVenta: false }) });
    await pasar(4_000);
    expect(screen.getByText("Ventas cerradas")).toBeTruthy();
  });
});

describe("sin cuenta", () => {
  const sinCuenta = (escena: EscenaVivo) => conInvitado(conEscena(escena, {}, { sesionIniciada: false }), almacenInvitado);

  it("puede mirar; comentar, dar me gusta y reportar piden entrar y vuelven aquí", async () => {
    await abrir(sinCuenta("en_vivo"));
    expect(screen.getByText(/¡Qué belleza de moto!/)).toBeTruthy();
    await fireEvent.press(boton("Escribe un comentario"));
    expect(screen.getByText("Entra para comentar")).toBeTruthy();
    await fireEvent.press(boton("Seguir viendo"));
    await pasar(500);
    await fireEvent.press(boton("Me gusta, 842"));
    expect(screen.getByText("Entra para dar me gusta")).toBeTruthy();
    await fireEvent.press(boton("Seguir viendo"));
    await pasar(500);
    await fireEvent.press(boton("Reportar este en vivo"));
    expect(screen.getByText("Entra para reportar")).toBeTruthy();
    await fireEvent.press(boton("Entrar con tu correo"));
    await pasar(1_500);
    expect(rutas.push).toHaveBeenCalledWith("/ingreso?con=correo");
  });

  it("recordar también pide entrar", async () => {
    await abrir(sinCuenta("programado"));
    await fireEvent.press(boton("Recordarme"));
    expect(screen.getByText("Entra para que te lo recordemos")).toBeTruthy();
  });

  it("«con tu correo» abre el ingreso ya en correo", async () => {
    conParametros({ con: "correo" });
    await pintar(<C5Ingreso />, { repositorio: sinCuenta("nada") });
    await pasar(500);
    expect(screen.getByRole("tab", { name: /correo/i }).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe("cuando no se puede ver", () => {
  it.each([
    ["terminado", "El en vivo terminó"],
    ["cortado", "Clover cerró este en vivo"],
    ["nada", "No hay nadie en vivo"],
  ] as const)("%s", async (escena, titulo) => {
    await abrir(conEscena(escena));
    expect(screen.getByText(titulo)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Recordarme" })).toBeNull();
  });

  it("si la rifa no existe, lleva a las demás", async () => {
    conParametros({ id: "no-existe" });
    await pintar(<EnVivo />, { repositorio: conEscena("nada") });
    await pasar(10);
    expect(screen.getByText("Esta rifa ya no está")).toBeTruthy();
    await fireEvent.press(boton("Ver rifas"));
    expect(rutas.navigate).toHaveBeenCalledWith("/rifas");
  });

  it("sin conexión lo dice y deja reintentar", async () => {
    const bueno = conEscena("en_vivo");
    const r = conEscena("en_vivo", { enVivo: sinConexion });
    await abrir(r);
    expect(screen.getByText("Sin conexión")).toBeTruthy();
    Object.assign(r, { enVivo: bueno.enVivo.bind(bueno) });
    await fireEvent.press(boton("Reintentar"));
    await pasar(10);
    expect(screen.getByTestId("en-vivo")).toBeTruthy();
  });
});

it("en inglés cambia lo de la app, no lo que escribió la gente", async () => {
  conParametros({ id: MOTO });
  await pintar(
    <ProveedorIdioma>
      <EnVivo />
    </ProveedorIdioma>,
    { repositorio: conEscena("en_vivo") },
  );
  await act(async () => fijarIdioma("en"));
  await waitFor(() => expect(screen.getByText("Starting soon")).toBeTruthy());
  expect(screen.getByText("Host")).toBeTruthy();
  expect(boton("Like, 842")).toBeTruthy();
  expect(screen.getByText(/¿Se entrega con papeles\?/)).toBeTruthy();
});
