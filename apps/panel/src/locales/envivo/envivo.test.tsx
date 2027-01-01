// @vitest-environment jsdom
/** En vivo en pantalla: la lista, cortar, la sala con sus comentarios y reportes, y levantar un corte. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { DetalleEnVivo, FilaEnVivo } from "@/datos/tipos/servidor";

const repo = vi.hoisted(() => ({ sesion: vi.fn(), motivoCierre: vi.fn(), enVivos: vi.fn(), enVivo: vi.fn(), motivos: vi.fn() }));
const acciones = vi.hoisted(() => ({ cortarEnVivo: vi.fn(), escribirComoClover: vi.fn(), quitarComentario: vi.fn(), sinFalta: vi.fn(), levantarCorte: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/en-vivo", redirect: (a: string) => { throw new Error(`redirige ${a}`); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "token" }) }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, scroll: _, ...resto }: { href: string; children: React.ReactNode; scroll?: boolean }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock("hls.js", () => ({ default: { isSupported: () => false } }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => repo, fuenteDeDatos: () => "api" }));
vi.mock("@/acciones/envivo", () => acciones);

import EnVivo from "@/app/(panel)/en-vivo/page";
import EntrarAlEnVivo from "@/app/(panel)/en-vivo/[id]/page";
import { GET } from "@/app/(panel)/en-vivo/[id]/datos/route";
import { CADA_MS, Sala } from "./Sala";
import { comoVa, cuandoSale, lleva, quePasaAlCortar, resumenAhora, textoReportes } from "./textos";

const AHORA = "2026-12-31T15:00:00-05:00";
const MOTIVOS = [
  { codigo: "pago_por_fuera", texto: "Pide que le paguen por fuera de Clover" },
  { codigo: "premio_distinto", texto: "El premio no es el de la rifa" },
  { codigo: "ofende", texto: "Ofende o amenaza" },
  { codigo: "otro", texto: "Otro motivo" },
];
const fila = (x: Partial<FilaEnVivo> = {}): FilaEnVivo => ({
  id: "ev-1", rifa: "RF-00212", premio: "Moto Yamaha MT-03 2027", rifador: "Motos del Valle", estado: "en_vivo", inicio: "2026-12-31T14:48:00-05:00",
  conectados: 128, reportes: 0, recordatorios: 0, ...x,
});
const detalle = (x: Partial<DetalleEnVivo> = {}): DetalleEnVivo => ({
  ...fila(), video: "https://stream.mux.com/v1.m3u8", puedeCortar: true, puedeLevantar: false,
  comentarios: [
    { id: 1, autor: "comprador", alias: "andres.m", texto: "¡Suerte a todos!", cuando: AHORA, quitado: false },
    { id: 2, autor: "rifador", alias: "Motos del Valle", texto: "Aquí está la moto.", cuando: AHORA, quitado: false },
  ],
  reportesTodos: [], ...x,
});
const sesion = (permisos: string[]) => repo.sesion.mockResolvedValue({ persona: { clave: "vortiz", nombre: "Valentina", iniciales: "VO", rol: "cumplimiento", rolTexto: "" }, permisos, entorno: "ensayo", ahora: AHORA });
const paginaDe = (elementos: FilaEnVivo[]) => ({ ok: true, valor: { elementos, total: elementos.length, pagina: 1, porPagina: 100 }, mensaje: "" });
const listas = (ahora: FilaEnVivo[], hoy: FilaEnVivo[] = []) => repo.enVivos.mockImplementation(async (_: string, f: { filtro: string }) => paginaDe(f.filtro === "ahora" ? ahora : hoy));
const lista = async (p: Record<string, string> = {}) => render(await EnVivo({ searchParams: Promise.resolve(p) }));
const conActo = (fn: () => void) => act(async () => fn());

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.load = vi.fn();
});
beforeEach(() => {
  sesion(["en_vivo.ver", "en_vivo.cortar"]);
  repo.motivos.mockResolvedValue({ ok: true, valor: MOTIVOS, mensaje: "" });
  repo.enVivo.mockResolvedValue({ ok: true, valor: detalle(), mensaje: "" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("las frases", () => {
  it("cuentan bien uno, varios y ninguno", () => {
    expect(resumenAhora(3, [fila(), fila({ conectados: 1_204 }), fila({ conectados: 41 })])).toBe("3 al aire ahora · 1.373 personas viendo");
    expect(resumenAhora(1, [fila({ conectados: 1 })])).toBe("1 al aire ahora · 1 persona viendo");
    expect(resumenAhora(0, [])).toBe("Nadie al aire ahora");
    expect(textoReportes({ reportes: 2, reporte: "Pide que le paguen por fuera de Clover" })).toBe("2 reportes: pide que le paguen por fuera de Clover");
    expect(textoReportes({ reportes: 1 })).toBe("1 reporte");
    expect(quePasaAlCortar("Motos del Valle", 128)).toBe("Motos del Valle deja de transmitir y las 128 personas ven que Clover lo cerró. La grabación queda guardada para revisarla.");
    expect(quePasaAlCortar("Motos del Valle", 0)).toBe("Motos del Valle deja de transmitir. La grabación queda guardada para revisarla.");
  });

  it("dicen cuánto lleva y cuándo sale", () => {
    expect(lleva("2026-12-31T14:48:00-05:00", AHORA)).toBe("12 minutos");
    expect(lleva("2026-12-31T13:55:00-05:00", AHORA)).toBe("1 hora y 5 minutos");
    expect(lleva(AHORA, AHORA)).toBe("Acaba de salir");
    const p = fila({ estado: "programado", programado: "2026-12-31T18:30:00-05:00", recordatorios: 57 });
    expect(cuandoSale(p, AHORA).replaceAll("\u00a0", " ")).toBe("6:30 p. m.");
    expect(comoVa(p)).toBe("Programado, 57 recordatorios");
    const t = fila({ estado: "terminado", fin: "2026-12-31T11:20:00-05:00", grabacion: "lista" });
    expect(cuandoSale(t, AHORA).replaceAll("\u00a0", " ")).toBe("Terminó a las 11:20 a. m.");
    expect([comoVa(t), comoVa({ ...t, grabacion: "procesando" }), comoVa({ ...t, grabacion: "sin_grabacion" })]).toEqual(["Grabación guardada", "Grabación procesándose", "Sin grabación"]);
  });
});

describe("la lista", () => {
  it("una tarjeta por cada uno al aire, con sus reportes, y la tabla de hoy", async () => {
    listas([fila({ reportes: 2, reporte: "Pide que le paguen por fuera de Clover" }), fila({ id: "ev-2", rifador: "Ruedas Bogotá", conectados: 41 })], [fila({ id: "ev-3", rifa: "RF-00198", premio: "Televisor 65\"", rifador: "Tecno Pereira", estado: "programado", programado: "2026-12-31T18:30:00-05:00", recordatorios: 57 })]);
    await lista();
    expect(screen.getByText("2 al aire ahora · 169 personas viendo")).toBeTruthy();
    const primera = within(screen.getByRole("article", { name: "En vivo de Motos del Valle" }));
    expect(primera.getByText("Moto Yamaha MT-03 2027 · 12 minutos")).toBeTruthy();
    expect(primera.getByText("2 reportes: pide que le paguen por fuera de Clover")).toBeTruthy();
    expect(primera.getByRole("link", { name: /Entrar/ }).getAttribute("href")).toBe("/en-vivo/ev-1");
    expect(within(screen.getByRole("article", { name: "En vivo de Ruedas Bogotá" })).getByText("Sin reportes")).toBeTruthy();
    const hoy = within(screen.getByRole("table", { name: "En vivos de hoy" }));
    expect(hoy.getByRole("link", { name: "Televisor 65\" · RF-00198" }).getAttribute("href")).toBe("/en-vivo/ev-3");
    expect(hoy.getByText("Programado, 57 recordatorios")).toBeTruthy();
  });

  it("máximo tres videos a la vez, y en silencio", async () => {
    listas([1, 2, 3, 4, 5].map((n) => fila({ id: `ev-${n}`, rifador: `Rifador ${n}`, video: `https://stream.mux.com/v${n}.m3u8` })));
    const { container } = await lista();
    const videos = [...container.querySelectorAll("video")];
    expect(videos).toHaveLength(3);
    expect(videos.every((v) => v.muted)).toBe(true);
    expect(repo.enVivo).not.toHaveBeenCalled(); // la dirección ya viene en la lista
  });

  it("si el video de uno no llega, su tarjeta sale igual", async () => {
    listas([fila()]);
    const { container } = await lista();
    expect(screen.getByRole("article")).toBeTruthy();
    expect(container.querySelector("video")).toBeNull();
  });

  it("vacía lo dice; con error, dice la razón del servidor", async () => {
    listas([]);
    await lista();
    expect(screen.getByRole("heading", { name: "Nadie está en vivo" })).toBeTruthy();
    cleanup();
    repo.enVivos.mockResolvedValue({ ok: false, error: "red", mensaje: "El servidor no responde." });
    await lista();
    expect(screen.getByText("El servidor no responde.")).toBeTruthy();
  });

  it("sin permiso no se abre; con solo ver, no se puede cortar", async () => {
    sesion(["rifas.ver"]);
    await expect(EnVivo({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirige /sin-permiso");
    await expect(EntrarAlEnVivo({ params: Promise.resolve({ id: "ev-1" }), searchParams: Promise.resolve({}) })).rejects.toThrow("redirige /sin-permiso");
    sesion(["en_vivo.ver"]);
    listas([fila()]);
    await lista({ accion: "cortar", id: "ev-1" });
    expect(screen.queryByRole("link", { name: /Cortar/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("se refresca sola cada 10 segundos, solo con la pestaña a la vista", async () => {
    vi.useFakeTimers();
    listas([fila()]);
    await lista();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    const oculta = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => void vi.advanceTimersByTime(20_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    oculta.mockRestore();
  });
});

describe("cortar", () => {
  const abrir = async () => {
    listas([fila()]);
    await lista({ accion: "cortar", id: "ev-1" });
  };
  const cortar = () => conActo(() => fireEvent.click(screen.getByRole("button", { name: "Cortar el en vivo" })));

  it("dice qué pasa y manda el motivo elegido, sin pedir detalle", async () => {
    acciones.cortarEnVivo.mockResolvedValue({ ok: true });
    await abrir();
    expect(screen.getByRole("dialog", { name: "Cortar este en vivo" })).toBeTruthy();
    expect(screen.getByText(/las 128 personas ven que Clover lo cerró/)).toBeTruthy();
    expect(screen.queryByLabelText("¿Qué pasó?")).toBeNull();
    fireEvent.click(screen.getByLabelText("Ofende o amenaza"));
    expect(screen.queryByLabelText("¿Qué pasó?")).toBeNull();
    await cortar();
    const fd = acciones.cortarEnVivo.mock.lastCall?.[1] as FormData;
    expect([fd.get("id"), fd.get("motivo_codigo"), fd.get("volver")]).toEqual(["ev-1", "ofende", "/en-vivo"]);
  });

  it("«Otro motivo» abre el campo y su error sale junto a él sin borrar lo escrito", async () => {
    acciones.cortarEnVivo.mockResolvedValue({ ok: false, mensaje: "Escribe el motivo.", campos: { motivo_detalle: "Escribe el motivo." } });
    await abrir();
    fireEvent.click(screen.getByLabelText("Otro motivo"));
    const campo = screen.getByLabelText("¿Qué pasó?") as HTMLTextAreaElement;
    fireEvent.change(campo, { target: { value: "corto" } });
    await cortar();
    expect(screen.getByRole("alert").textContent).toBe("Escribe el motivo.");
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.value).toBe("corto");
    expect((screen.getByLabelText("Otro motivo") as HTMLInputElement).checked).toBe(true);
  });

  it("el error del servidor se ve en el diálogo", async () => {
    acciones.cortarEnVivo.mockResolvedValue({ ok: false, error: "estado_invalido", mensaje: "Ese en vivo ya terminó." });
    await abrir();
    fireEvent.click(screen.getByLabelText("Ofende o amenaza"));
    await cortar();
    expect(screen.getByRole("alert").textContent).toBe("Ese en vivo ya terminó.");
  });

  it("sin los motivos no se puede cortar a ciegas", async () => {
    repo.motivos.mockResolvedValue({ ok: false, error: "red", mensaje: "" });
    await abrir();
    expect(screen.queryByRole("button", { name: "Cortar el en vivo" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("No pudimos cargar los motivos");
  });
});

describe("la sala", () => {
  const sala = (d = detalle(), puede = true) => render(<Sala inicial={d} ahora={AHORA} puede={puede} />);
  const campo = () => screen.getByLabelText("Escribe como Clover") as HTMLInputElement;

  it("muestra el video, los comentarios y la señal", async () => {
    render(await EntrarAlEnVivo({ params: Promise.resolve({ id: "ev-1" }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading", { level: 1, name: "Moto Yamaha MT-03 2027" })).toBeTruthy();
    expect(screen.getByLabelText("Video de Motos del Valle")).toBeTruthy();
    expect(screen.getByText("¡Suerte a todos!")).toBeTruthy();
    expect(screen.getByText("Buena")).toBeTruthy();
    expect(screen.getByText("Guardando")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cortar" }).getAttribute("href")).toBe("/en-vivo/ev-1?accion=cortar");
  });

  it("si no se puede abrir, dice por qué", async () => {
    repo.enVivo.mockResolvedValue({ ok: false, error: "no_encontrado", mensaje: "No encontramos ese en vivo." });
    render(await EntrarAlEnVivo({ params: Promise.resolve({ id: "x" }), searchParams: Promise.resolve({}) }));
    expect(screen.getByText("No encontramos ese en vivo.")).toBeTruthy();
  });

  it("escribir como Clover: sale en la lista y el campo queda limpio; con error, lo escrito sigue ahí", async () => {
    acciones.escribirComoClover.mockResolvedValueOnce({ ok: false, mensaje: "Quita el teléfono, la cuenta o el enlace." });
    sala();
    fireEvent.change(campo(), { target: { value: "Llama al 300" } });
    await conActo(() => fireEvent.click(screen.getByRole("button", { name: "Enviar" })));
    expect(screen.getByRole("alert").textContent).toBe("Quita el teléfono, la cuenta o el enlace.");
    expect(campo().value).toBe("Llama al 300");
    const d = detalle();
    acciones.escribirComoClover.mockResolvedValueOnce({ ok: true, mensaje: "Comentario enviado como Clover.", detalle: { ...d, comentarios: [...d.comentarios, { id: 3, autor: "clover", alias: "Clover", texto: "Solo se paga aquí.", cuando: AHORA, quitado: false }] } });
    fireEvent.change(campo(), { target: { value: "Solo se paga aquí." } });
    await conActo(() => fireEvent.click(screen.getByRole("button", { name: "Enviar" })));
    expect(acciones.escribirComoClover).toHaveBeenLastCalledWith("ev-1", "Solo se paga aquí.");
    expect(screen.getByText("Equipo")).toBeTruthy();
    expect(campo().value).toBe("");
  });

  it("los reportes: motivo, detalle y comentario; se quita el comentario o se dice que no hay falta", async () => {
    const reportado = detalle({
      reportes: 1,
      reportesTodos: [{ id: "r1", motivo: "Ofende o amenaza", detalle: "Me insultó", comentario: "¡Suerte a todos!", comentarioId: 1, cuando: AHORA, estado: "abierto" }],
    });
    const limpio = detalle({ comentarios: reportado.comentarios.map((c) => (c.id === 1 ? { ...c, quitado: true } : c)), reportesTodos: reportado.reportesTodos.map(({ comentarioId: _, ...r }) => ({ ...r, estado: "con_corte" as const })) });
    acciones.quitarComentario.mockResolvedValue({ ok: true, mensaje: "Comentario quitado. Ya nadie lo ve.", detalle: limpio });
    acciones.sinFalta.mockResolvedValue({ ok: true, mensaje: "Reportes atendidos: no hay falta." });
    sala(reportado);
    const reportes = within(screen.getByRole("region", { name: "Reportes" }));
    expect(reportes.getByText("Me insultó")).toBeTruthy();
    expect(reportes.getByText("¡Suerte a todos!")).toBeTruthy();
    await conActo(() => fireEvent.click(reportes.getByRole("button", { name: "No hay falta" })));
    expect(acciones.sinFalta).toHaveBeenCalledWith("ev-1");
    await conActo(() => fireEvent.click(reportes.getByRole("button", { name: "Quitar el comentario" })));
    expect(acciones.quitarComentario).toHaveBeenCalledWith("ev-1", 1);
    expect(screen.getByRole("status").textContent).toBe("Comentario quitado. Ya nadie lo ve.");
    expect(screen.getByText("Quitado")).toBeTruthy();
    expect(reportes.queryByRole("button", { name: "Quitar el comentario" })).toBeNull();
  });

  it("con solo ver, no hay cómo escribir ni decidir", () => {
    sala(detalle({ reportesTodos: [{ id: "r1", motivo: "Otra cosa", cuando: AHORA, estado: "abierto" }] }), false);
    expect(screen.queryByLabelText("Escribe como Clover")).toBeNull();
    expect(screen.queryByRole("button", { name: /Quitar|No hay falta/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Cortar" })).toBeNull();
  });

  const cortado = detalle({ estado: "cortado", fin: AHORA, finMotivo: "clover", grabacion: "procesando", puedeCortar: false, puedeLevantar: true, corte: { motivo: "Ofende o amenaza", por: "Andrea Gómez", levantado: false } });

  it("tras el corte se ve el motivo y quién; la misma persona no lo puede levantar", async () => {
    acciones.levantarCorte.mockResolvedValue({ ok: false, error: "sin_permiso", mensaje: "Tú hiciste el corte. Lo tiene que revisar otra persona." });
    sala(cortado);
    const corte = within(screen.getByRole("region", { name: "Clover cortó este en vivo" }));
    expect(corte.getByText("Ofende o amenaza")).toBeTruthy();
    expect(corte.getByText("Andrea Gómez")).toBeTruthy();
    expect(screen.queryByLabelText("Escribe como Clover")).toBeNull();
    await conActo(() => fireEvent.click(corte.getByRole("button", { name: "Levantar el corte" })));
    expect(screen.getByRole("alert").textContent).toBe("Tú hiciste el corte. Lo tiene que revisar otra persona.");
    expect(corte.getByRole("button", { name: "Levantar el corte" })).toBeTruthy();
  });

  it("otra persona sí lo levanta", async () => {
    acciones.levantarCorte.mockResolvedValue({ ok: true, mensaje: "Corte levantado.", detalle: { ...cortado, puedeLevantar: false, corte: { motivo: "Ofende o amenaza", levantado: true } } });
    sala(cortado);
    await conActo(() => fireEvent.click(screen.getByRole("button", { name: "Levantar el corte" })));
    expect(screen.getByRole("heading", { name: "El corte se levantó" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Levantar el corte" })).toBeNull();
  });

  it("se pone al día cada 3 segundos sin borrar lo que se escribe", async () => {
    vi.useFakeTimers();
    const pedir = vi.fn().mockResolvedValue(new Response(JSON.stringify(detalle({ conectados: 129, estado: "reconectando" }))));
    vi.stubGlobal("fetch", pedir);
    sala();
    campo().focus();
    fireEvent.change(campo(), { target: { value: "Hola a to" } });
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS));
    expect(pedir).toHaveBeenCalledWith("/en-vivo/ev-1/datos", { cache: "no-store" });
    expect(screen.getByText("129")).toBeTruthy();
    expect(screen.getByText("Reconectando")).toBeTruthy();
    expect(campo().value).toBe("Hola a to");
    expect(document.activeElement).toBe(campo());
  });

  it("con la pestaña oculta no pregunta, y sin red lo dice", async () => {
    vi.useFakeTimers();
    const pedir = vi.fn().mockRejectedValue(new TypeError("sin red"));
    vi.stubGlobal("fetch", pedir);
    const oculta = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    sala();
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS * 2));
    expect(pedir).not.toHaveBeenCalled();
    oculta.mockRestore();
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS));
    expect(screen.getByRole("status").textContent).toContain("Sin conexión");
  });

  it("una consulta que salió antes de una acción no pisa lo que la acción dejó", async () => {
    vi.useFakeTimers();
    let responder: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((ok) => (responder = ok))));
    acciones.quitarComentario.mockResolvedValue({ ok: true, mensaje: "Listo.", detalle: detalle({ comentarios: [] }) });
    sala();
    await act(() => vi.advanceTimersByTimeAsync(CADA_MS));
    await conActo(() => fireEvent.click(screen.getByRole("button", { name: /Quitar el comentario de andres.m/ })));
    await act(async () => responder(new Response(JSON.stringify(detalle()))));
    expect(screen.queryByText("¡Suerte a todos!")).toBeNull();
  });

  it("la grabación sale con controles", async () => {
    sala(detalle({ estado: "terminado", fin: AHORA, finMotivo: "rifador", grabacion: "lista", puedeCortar: false }));
    const v = screen.getByLabelText("Grabación de Motos del Valle") as HTMLVideoElement;
    await waitFor(() => expect(v.src).toBe("https://stream.mux.com/v1.m3u8"));
    expect(v.controls).toBe(true);
    expect(screen.getByText("Lo terminó el rifador")).toBeTruthy();
    expect(screen.getByText("Guardada")).toBeTruthy();
  });
});

describe("los datos de la sala", () => {
  const pedir = () => GET({} as never, { params: Promise.resolve({ id: "ev-1" }) });
  it("no se guardan en ninguna parte y respetan el permiso", async () => {
    const bien = await pedir();
    expect([bien.status, bien.headers.get("Cache-Control")]).toEqual([200, "private, no-store"]);
    repo.enVivo.mockResolvedValue({ ok: false, error: "sin_permiso", mensaje: "Tu rol no puede ver los en vivos." });
    expect((await pedir()).status).toBe(403);
    repo.enVivo.mockResolvedValue({ ok: false, error: "red", mensaje: "No responde." });
    expect((await pedir()).status).toBe(502);
  });
});
