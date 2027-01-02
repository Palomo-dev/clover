// @vitest-environment jsdom
/** A13 con los datos de ejemplo: qué sale en cada video, de dónde se supo y cómo se corrige; y el orden de Descubrir. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { ClavePersona, IdVideo } from "@/datos/tipos/comun";

const entorno = vi.hoisted(() => ({ repo: null as unknown, token: "", sesion: null as unknown }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/videos", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => entorno.repo, fuenteDeDatos: () => "ejemplo" }));
vi.mock("@/locales/sesion", () => ({ exigirPantalla: async () => ({ token: entorno.token, sesion: entorno.sesion }) }));
vi.mock("@/acciones/servidor", () => ({ corregirPremioVideo: vi.fn(async () => ({})), corregirTipoVideo: vi.fn(async () => ({})), retirarVideo: vi.fn(async () => ({})), proponerPesos: vi.fn(async () => ({})), probarPesos: vi.fn(async () => ({})), probarAprendido: vi.fn(async () => ({})), terminarPruebaPesos: vi.fn(async () => ({})), aprobarPedido: vi.fn(async () => ({})), rechazarPedido: vi.fn(async () => ({})) }));
vi.mock("@/acciones/moderacion", () => new Proxy({}, { get: (_, k) => (k === "then" ? undefined : vi.fn(async () => ({}))), has: () => true, getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true, value: vi.fn(async () => ({})) }) }));

import { TarjetaAprendido } from "@/locales/servidor/Aprendido";
import { TarjetaPrueba } from "@/locales/servidor/PruebaOrden";
import OrdenDescubrir from "./descubrir/page";
import Videos from "./page";

let repo: ReturnType<typeof crearRepositorioEjemplo>;
async function entrar(clave: ClavePersona) {
  const uno = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!uno.ok) throw new Error(uno.mensaje);
  const dos = await repo.verificarCodigo(uno.valor.intento, CODIGO_ENSAYO);
  if (!dos.ok) throw new Error(dos.mensaje);
  Object.assign(entorno, { repo, token: dos.valor.token, sesion: await repo.sesion(dos.valor.token) });
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
});
beforeEach(async () => {
  repo = crearRepositorioEjemplo("ensayo");
  await entrar("smejia");
});
afterEach(cleanup);

const abrir = async (id: string, mas: Record<string, string> = {}) => render(await Videos({ searchParams: Promise.resolve({ pestana: "todos", id, ...mas }) }));
/** Las dos secciones: el premio y lo que se ve. */
const seccion = () => {
  const caja = document.createElement("div");
  for (const name of ["El premio en el video", "Lo que se ve en el video"]) caja.append(screen.getByRole("heading", { name }).closest(".cl-detalle__seccion")?.cloneNode(true) as Node);
  return caja;
};
const premioDe = async (id: string) => {
  const x = await repo.premiosVideo(entorno.token, id as IdVideo);
  if (!x.ok || !x.valor.premios[0]) throw new Error("sin premio");
  return { video: x.valor, premio: x.valor.premios[0] };
};
const valor = (d: HTMLElement, nombre: string) => d.querySelector<HTMLInputElement>(`[name="${nombre}"]`)?.value;

describe("qué sale en el video", () => {
  it.each([
    ["VD-00283", ["Televisor", "Lo escribió el rifador", "También se ve: Sala (segundos 6 a 12)"]],
    ["VD-00305", ["Herramienta eléctrica", "Se vio en el video · 92 %"]],
    ["VD-00297", ["Todavía no se sabe", "Parece una bicicleta (70 %)", "Parece «Una persona explica» (64 %)"]],
    ["VD-00290", ["El rifador escribió moto urbana, pero en el video se ve una moto deportiva"]],
    ["VD-00301", ["Consola", "Lo dijo el equipo"]],
    ["VD-00299", ["No pudimos ver este video"]],
    ["VD-00314", ["Todavía no lo hemos visto"]],
  ])("%s", async (id, textos) => {
    await abrir(id);
    for (const t of textos) expect(seccion().textContent).toContain(t);
  });

  it("quien solo mira no ve con qué cambiarlo", async () => {
    await entrar("vortiz");
    expect((await premioDe("VD-00290")).video.puede).toBe(false);
    await abrir("VD-00290");
    expect(seccion().textContent).toContain("pero en el video se ve una moto deportiva");
    expect(within(seccion()).queryAllByRole("link", { name: /Confirmar|Corregir|Dejar/, hidden: true })).toHaveLength(0);
  });
});

describe("corregirlo", () => {
  it("«Corregir» abre con lo que hay y no confirma nada", async () => {
    const { premio } = await premioDe("VD-00290");
    await abrir("VD-00290", { accion: "premio", premio: premio.id });
    const d = screen.getByRole("dialog");
    expect([valor(d, "producto"), valor(d, "producto_antes"), valor(d, "confirma")]).toEqual(["moto-urbana", "moto-urbana", undefined]);
    expect(within(d).getAllByRole("option", { name: "No se sabe" })).toHaveLength(2);
  });

  it("«Confirmar» trae puesto lo que se vio y «Dejar» lo que escribió el rifador", async () => {
    const { premio } = await premioDe("VD-00290");
    await abrir("VD-00290");
    expect(within(seccion()).getByRole("link", { name: /^Confirmar/, hidden: true }).getAttribute("href")).toContain("producto=confirmar");
    cleanup();
    await abrir("VD-00290", { accion: "premio", premio: premio.id, producto: "confirmar" });
    let d = screen.getByRole("dialog", { name: "¿Es una moto deportiva?" });
    expect([valor(d, "producto"), valor(d, "confirma")]).toEqual(["moto-deportiva", "producto"]);
    cleanup();
    await abrir("VD-00290", { accion: "premio", premio: premio.id, producto: "dejar" });
    d = screen.getByRole("dialog", { name: "¿Es una moto urbana?" });
    expect([valor(d, "producto"), valor(d, "confirma")]).toEqual(["moto-urbana", "producto"]);
  });

  it.each([["VD-00297", { formato: "confirmar" }, "persona_explica"], ["VD-00301", {}, "persona_explica"]])("el tipo de video se guarda solo, sin premio ni segundos: %s", async (id, mas, tipo) => {
    await abrir(id, { accion: "tipo", ...mas });
    const d = screen.getByRole("dialog", { name: "¿Qué tipo de video es?" });
    expect(valor(d, "formato")).toBe(tipo);
    expect([...d.querySelectorAll("[name]")].map((x) => x.getAttribute("name")).filter((x) => !x?.startsWith("$")).sort()).toEqual(["formato", "id", "volver"]);
    expect(d.textContent).not.toContain("se guardan juntos");
  });

  it("guardar el tipo no toca los premios", async () => {
    const id = "VD-00297" as IdVideo;
    const antes = (await premioDe(id)).premio;
    expect(await repo.corregirTipoVideo(entorno.token, id, "otro")).toMatchObject({ ok: true, mensaje: "Guardaste el tipo de video." });
    const { premio, video } = await premioDe(id);
    expect(premio).toEqual(antes);
    expect(video.contenido.formato).toEqual({ codigo: "otro", nombre: "Otro", origen: "persona" });
    expect(video.contenido).not.toHaveProperty("parece");
    expect(await repo.corregirTipoVideo(entorno.token, id, "inventado")).toMatchObject({ ok: false });
    await entrar("vortiz");
    expect(await repo.corregirTipoVideo(entorno.token, id, "otro")).toMatchObject({ ok: false });
  });

  it("lo que dice una persona queda dicho por el equipo y quita lo sugerido", async () => {
    const id = "VD-00290" as IdVideo;
    const { premio } = await premioDe(id);
    expect(await repo.corregirPremioVideo(entorno.token, id, premio.id, { aparece: true, desde: 1, hasta: 9 })).toMatchObject({ ok: true });
    expect((await premioDe(id)).premio).toMatchObject({ estado: "confirmado", desde: 1, producto: { origen: "declarado" }, sugerido: { contradice: true } });
    await repo.corregirPremioVideo(entorno.token, id, premio.id, { aparece: true, desde: 1, hasta: 9, producto: "moto-deportiva", marca: null });
    const { premio: p } = await premioDe(id);
    expect(p).toMatchObject({ producto: { nombre: "Moto deportiva", origen: "persona" }, marca: { origen: "persona" } });
    expect(p).not.toHaveProperty("sugerido");
    expect(p.marca).not.toHaveProperty("codigo");
    expect(await repo.corregirPremioVideo(entorno.token, id, premio.id, { aparece: true, desde: 1, hasta: 900 })).toMatchObject({ ok: false });
  });
});

describe("orden de Descubrir", () => {
  it("muestra los seis pesos y los pasados rápido", async () => {
    await entrar("agomez");
    render(await OrdenDescubrir({ searchParams: Promise.resolve({}) }));
    const pesos = within(screen.getByRole("table", { name: "Pesos del orden de Descubrir" }));
    expect(pesos.getAllByRole("spinbutton").map((x) => x.getAttribute("name"))).toEqual(["gusto", "cierra_pronto", "interesa", "nueva", "siguiendo", "variedad"]);
    expect(pesos.getByText("De quien sigue")).toBeTruthy();
    expect(screen.getByText("Suman 100")).toBeTruthy();
    expect(screen.getByText("Pasados rápido")).toBeTruthy();
    expect(screen.getByText("Los que la gente pasó en menos de 3 segundos")).toBeTruthy();
    const orden = within(screen.getByRole("table", { name: /Videos en el orden/ }));
    const columnas = orden.getAllByRole("columnheader").length;
    expect(columnas).toBe(9);
    expect(orden.getAllByRole("row").slice(1).every((f) => within(f).getAllByRole("cell").length === columnas)).toBe(true);
  });

  it("con otros pesos se puede cambiar para todos o probarlo con unas personas", async () => {
    await entrar("agomez");
    render(await OrdenDescubrir({ searchParams: Promise.resolve({ gusto: "30", nueva: "20", accion: "probar" }) }));
    expect(screen.getByRole("link", { name: "Cambiarlo para todos", hidden: true })).toBeTruthy();
    expect(screen.getByText(/Lo aprueba otra persona y empieza: al 5 % de las personas les sale este orden durante 14 días/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir la prueba" })).toBeTruthy();
  });

  it("lo aprendido de todos: cómo le fue anoche y se pide la prueba", async () => {
    await entrar("agomez");
    render(await OrdenDescubrir({ searchParams: Promise.resolve({}) }));
    const tarjeta = within(screen.getByRole("region", { name: "Lo aprendido de todos" }));
    expect(tarjeta.getByText("Listo para probar")).toBeTruthy();
    expect(tarjeta.getByText("Examen de anoche · 1.240 personas")).toBeTruthy();
    expect([tarjeta.getByText("68 de 100"), tarjeta.getByText("73 de 100")]).toHaveLength(2);
    const noches = within(tarjeta.getByRole("table", { name: "Cómo le fue en las últimas noches" }));
    expect(noches.getAllByRole("row").slice(1).map((f) => f.textContent)).toEqual(["31/12/202668731.240Gana", "30/12/202669721.118Gana", "29/12/20267071964Sin diferencia clara"]);
    expect(tarjeta.getByText(/Lo aprueba otra persona. Dura 14 días y se apaga sola/)).toBeTruthy();
    expect(tarjeta.getByRole("link", { name: "Probar con 5 de cada 100" }).getAttribute("href")).toContain("accion=aprendido");
    cleanup();
    render(await OrdenDescubrir({ searchParams: Promise.resolve({ accion: "aprendido" }) }));
    expect(screen.getByText(/a 5 de cada 100 personas les sale este orden durante 14 días/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir la prueba" })).toBeTruthy();
  });

  it("lo aprendido, encendido, sin datos y sin ventaja", () => {
    const hoy = { gusto: 35, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 10, variedad: 10 };
    const noches = [{ fecha: "2026-12-31T03:10:00-05:00", hoyPb: 6800, aprendidoPb: 6850, personas: 1240, gana: false }];
    const prueba = { activa: true, conLoAprendido: true, dia: 9, pesos: hoy, pesosDeHoy: hoy, partePb: 500, termina: "2027-01-15T10:00", personas: { hoy: 18420, prueba: 969 }, minimo: 100, medidas: [{ nombre: "Videos vistos hasta el final", hoyPb: 3100, pruebaPb: 3600, lectura: "mejor" as const }] };
    const { rerender } = render(<TarjetaAprendido aprendido={{ estado: "listo", personasAyer: 1240, minimo: 100, noches }} prueba={prueba} dias={14} partePb={500} apagar="/x" />);
    expect(screen.getByText("Encendido · día 9 de 14")).toBeTruthy();
    expect(screen.getByText(/Le sale a 5 de cada 100 personas. Termina el 15\/01\/2027/)).toBeTruthy();
    expect(screen.getByText("Mejor")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Apagar" })).toBeTruthy();
    expect(screen.queryByText("Últimas noches")).toBeNull();
    rerender(<TarjetaAprendido aprendido={{ estado: "faltan_datos", personasAyer: 38, minimo: 100, noches: [] }} dias={14} partePb={500} />);
    expect(screen.getByText("38 de 100")).toBeTruthy();
    expect(screen.getByText(/Con menos de 100 personas el examen no dice nada seguro/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    rerender(<TarjetaAprendido aprendido={{ estado: "sin_mejora", personasAyer: 1240, minimo: 100, noches }} dias={14} partePb={500} />);
    expect(screen.getAllByText("Sin diferencia clara")).toHaveLength(2);
    expect(screen.getByText(/Mientras tanto todo sale con el orden de hoy/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    rerender(<TarjetaAprendido aprendido={{ estado: "listo", personasAyer: 1240, minimo: 100, noches }} dias={14} partePb={500} otraEnCurso />);
    expect(screen.getByText(/Hay otra prueba en curso/)).toBeTruthy();
  });

  it("la tarjeta dice cómo va, sin afirmar de más", () => {
    const hoy = { gusto: 35, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 10, variedad: 10 };
    const prueba = { activa: true, pesos: { ...hoy, gusto: 30, nueva: 20 }, pesosDeHoy: hoy, partePb: 500, termina: "2027-01-12T10:00", personas: { hoy: 900, prueba: 47 }, minimo: 100, medidas: [{ nombre: "Guardaron", hoyPb: 1240, pruebaPb: 1500, lectura: "faltan_datos" as const }] };
    const { rerender } = render(<TarjetaPrueba prueba={prueba} terminar="/x" />);
    expect(screen.getByRole("heading", { name: "En prueba con el 5 % de las personas" })).toBeTruthy();
    expect(screen.getByText(/Le gusta: de 35 a 30 · Nueva: de 15 a 20/)).toBeTruthy();
    expect(screen.getByText("Faltan datos")).toBeTruthy();
    expect(screen.getByText(/al menos 100 personas de cada lado/)).toBeTruthy();
    rerender(<TarjetaPrueba prueba={{ ...prueba, activa: false, motivoFin: "tiempo", termino: "2027-01-12T10:00", personas: { hoy: 9000, prueba: 470 }, medidas: [{ nombre: "Guardaron", hoyPb: 1240, pruebaPb: 1900, lectura: "mejor" }] }} usar="/y" />);
    expect(screen.getByText("Mejor")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Terminar la prueba" })).toBeNull();
    expect(screen.getByRole("link", { name: "Usar estos pesos" })).toBeTruthy();
  });
});
