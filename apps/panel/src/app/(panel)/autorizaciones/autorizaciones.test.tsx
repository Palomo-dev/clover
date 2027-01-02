// @vitest-environment jsdom
/** A5 en producción: el operador aliado y Clover en la ventanilla (la app de ejemplo corre en ensayo). */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";

const entorno = vi.hoisted(() => ({ repo: null as unknown, token: "", sesion: null as unknown, fuente: "ejemplo" }));
const acciones = vi.hoisted(() => ({ registrarRespuesta: vi.fn(async (_: unknown, _fd: FormData) => ({})) }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/autorizaciones" }));
vi.mock("@/datos", () => ({ obtenerRepositorio: () => entorno.repo, fuenteDeDatos: () => entorno.fuente }));
vi.mock("@/locales/sesion", () => ({ exigirPantalla: async () => ({ token: entorno.token, sesion: entorno.sesion }) }));
vi.mock("@/acciones/operacion", () => ({
  desistirTramite: vi.fn(async () => ({})),
  radicar: vi.fn(async () => ({})),
  simularRespuesta: vi.fn(async () => ({})),
  pasarAOtraPersona: vi.fn(async () => ({})),
  registrarRespuesta: acciones.registrarRespuesta,
}));

import Autorizaciones from "./page";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;
let repo: Repo;

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

beforeEach(async () => {
  acciones.registrarRespuesta.mockClear();
  repo = crearRepositorioEjemplo("produccion");
  const uno = await repo.ingresar("agomez", CONTRASENA_ENSAYO);
  if (!uno.ok) throw new Error(uno.mensaje);
  const dos = await repo.verificarCodigo(uno.valor.intento, CODIGO_ENSAYO);
  if (!dos.ok) throw new Error(dos.mensaje);
  Object.assign(entorno, { fuente: "ejemplo", repo, token: dos.valor.token, sesion: { ...dos.valor, entorno: "produccion", ahora: "2026-12-04T10:42:00-05:00" } });
});
afterEach(cleanup);

const abrir = async (p: Record<string, string>) => render(await Autorizaciones({ searchParams: Promise.resolve(p) }));

describe("A5 · quién radica, según el servidor", () => {
  const conOperador = (operador: string | null) => Object.assign(entorno, { fuente: "api", sesion: { ...(entorno.sesion as object), operador } });

  it("dice el operador de hoy, sin convenio ni reparto por lotería", async () => {
    conOperador("aliado");
    await abrir({ accion: "modo" });
    expect(screen.getByRole("link", { name: /Modo: Operador aliado/, hidden: true })).toBeTruthy();
    expect(document.body.textContent).toContain("radica el operador aliado");
    // El radicado de atrás sí dice el convenio con que se envió: es un dato de ese trámite.
    expect(screen.getByRole("dialog", { name: "¿Quién radica los trámites?" }).textContent).not.toMatch(/CV-2026|convenio|Según la lotería/i);
  });

  it("sin operador lo dice; si no se pudo saber, va una raya", async () => {
    conOperador("sin_operador");
    await abrir({ accion: "modo" });
    expect(document.body.textContent).toContain("todavía no hay operador que radique");
    cleanup();
    conOperador(null);
    await abrir({ accion: "modo" });
    expect(screen.getByRole("link", { name: /Modo: —/, hidden: true })).toBeTruthy();
    expect(document.body.textContent).toContain("No pudimos saber quién radica hoy.");
  });
});

describe("A5 · Autorizaciones en producción", () => {
  it("con el operador aliado, «Radicar» confirma qué se envía", async () => {
    await abrir({ id: "RF-00165", accion: "radicar" });
    const d = within(screen.getByRole("dialog", { name: "¿Radicar el trámite de la RF-00165?" }));
    expect(d.getByText(/Enviamos los 6 documentos al operador aliado/)).toBeTruthy();
    expect(d.getByText("Operador aliado")).toBeTruthy();
    expect(d.getByRole("button", { name: "Radicar" })).toBeTruthy();
  });

  it("dice qué entidad autoriza la rifa", async () => {
    await abrir({ id: "RF-00165" });
    const entidades = /Alcaldía de (Medellín|Manizales)|Lotería de Bogotá|Entidad de juegos de Boyacá/;
    expect(screen.getByText("La autoriza").parentElement?.textContent).toMatch(entidades);
  });

  it("sin operador, pide el número, la fecha, la hora y el sello de la ventanilla", async () => {
    const { container } = await abrir({ id: "RF-00176", accion: "radicar" });
    expect(screen.getByRole("link", { name: "Registrar el radicado", hidden: true })).toBeTruthy();
    const d = within(screen.getByRole("dialog", { name: "Registra el radicado" }));
    expect(d.getByLabelText("Número de radicado")).toBeTruthy();
    fireEvent.change(d.getByLabelText("Hora"), { target: { value: "09:15" } });
    fireEvent.change(d.getByLabelText("Subir: sello de recibido"), { target: { files: [new File(["x"], "sello.pdf", { type: "application/pdf" })] } });
    expect(container.querySelector<HTMLInputElement>('input[name="fecha"]')?.value).toBe("2026-12-04T09:15");
    expect(container.querySelector<HTMLInputElement>('input[name="comprobante"]')?.value).toBe("sello.pdf");
    expect(d.getByRole("button", { name: "Guardar el radicado" })).toBeTruthy();
  });

  it("el botón de la barra cambia con la respuesta elegida y pide confirmar antes de enviar", async () => {
    await abrir({ id: "RF-00167" });
    const boton = screen.getByRole("button", { name: "Registrar la respuesta" });
    fireEvent.click(screen.getByRole("radio", { name: "Negada" }));
    expect(boton.textContent).toBe("Registrar la negación");
    fireEvent.click(screen.getByRole("radio", { name: "Autorizada" }));
    fireEvent.submit(document.getElementById("a5-formulario") as HTMLFormElement);
    expect(screen.getByRole("dialog", { name: "¿Registrar la autorización?" }).textContent).toContain("Res. 0000 de 2026");
    expect(acciones.registrarRespuesta).not.toHaveBeenCalled();
  });

  it("mientras espera, una respuesta de otro medio no se registra sin número ni fechas", async () => {
    await abrir({ pestana: "esperando", id: "RF-00162", accion: "registrar" });
    const d = within(screen.getByRole("dialog", { name: "Registra la respuesta" }));
    const boton = () => d.getByRole("button", { name: "Registrar la respuesta" }) as HTMLButtonElement;
    expect(boton().disabled).toBe(true);
    fireEvent.change(d.getByLabelText("Número de autorización"), { target: { value: "Res. 0000 de 2026" } });
    fireEvent.change(d.getByLabelText("Fecha de la resolución"), { target: { value: "2026-12-03" } });
    fireEvent.change(d.getByLabelText("Vigente hasta"), { target: { value: "2027-01-29" } });
    expect(boton().disabled).toBe(false);
  });

  it("vencido el plazo, lo dice en la cola y en el detalle", async () => {
    Object.assign(entorno.sesion as object, { ahora: "2026-12-14T08:00:00-05:00" });
    await abrir({ pestana: "esperando", id: "RF-00162" });
    expect(screen.getByText("Plazo vencido")).toBeTruthy();
    expect(screen.getByText("venció 11/12")).toBeTruthy();
    expect(screen.getByText("Venció el plazo")).toBeTruthy();
    expect(screen.getByText(/Escríbele a la autoridad desde la ventanilla/)).toBeTruthy();
  });
});
