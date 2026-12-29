// @vitest-environment jsdom
/** TA2 con video de verdad: qué dice cada señal, qué se puede hacer y las claves, que no se ven hasta copiarlas. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { transmisionDe } from "@/datos/api/transparencia";
import type { SesionNucleo } from "@/datos/api/comun";
import { ClavesSenales } from "./ClavesSenales";

afterEach(cleanup);

const sesion = (...permisos: string[]) => ({ persona: {}, permisos, soloLectura: false }) as unknown as SesionNucleo;
const opera = sesion("transmision.ver", "transmision.operar");
const cruda = (cambios: object) => ({
  rifa: { codigo: "RF-00231", nombre: "Moto" },
  transmision: { estado: "programada", senal_activa: "principal" },
  senales: { principal: { estado: "lista", via: "Llega video", recibe: true }, alterna: { estado: "lista", via: "Sin video", recibe: false } },
  conexion: { creadas: true, sin_probar: ["alterna"], minutos_maximo: 5, redes_sin_conectar: ["facebook"] },
  destinos: [{ nombre: "YouTube", estado: "lista" }, { nombre: "Facebook", estado: "sin_conectar" }],
  ...cambios,
});

describe("transmisión con video de verdad", () => {
  it("dice a cuál señal no le llega video y qué red falta", () => {
    const t = transmisionDe(cruda({}), opera);
    expect(t.senales.map((s) => s.estado)).toEqual(["lista", "sin_video"]);
    expect(t.destinos.map((d) => d.estado)).toEqual(["privado", "sin_conectar"]);
    expect(t.conexion).toEqual({ creadas: true, minutosMaximo: 5 });
    expect(t.acciones.map((a) => a.accion)).toEqual(["guardar_prueba", "empezar", "ver_claves"]);
  });

  it("sin crear, ofrece crearlas; sin permiso, queda bloqueado", () => {
    const x = cruda({ conexion: { creadas: false }, senales: { principal: { via: "Sin crear", recibe: false }, alterna: { via: "Sin crear", recibe: false } } });
    expect(transmisionDe(x, opera).acciones[0]).toEqual({ accion: "crear_senales" });
    expect(transmisionDe(x, opera).senales[0]?.estado).toBe("sin_crear");
    expect(transmisionDe(x, sesion("transmision.ver")).acciones.every((a) => a.bloqueo)).toBe(true);
  });

  it("sin video de verdad todo sigue como antes", () => {
    const t = transmisionDe(cruda({ conexion: null }), opera);
    expect(t.conexion).toBeUndefined();
    expect(t.senales.map((s) => s.estado)).toEqual(["lista", "lista"]);
    expect(t.acciones.map((a) => a.accion)).toEqual(["guardar_prueba", "empezar"]);
  });

  it("las claves se piden, llegan tapadas y se copian", async () => {
    const copiar = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: copiar }, configurable: true });
    const una = (n: number) => ({ servidor: "rtmps://servidor/app", clave: `clave-${n}` });
    const accion = vi.fn(async () => ({ ok: true, claves: { principal: una(1), alterna: una(2) } }));
    render(<ClavesSenales accion={accion} id="RF-00231" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver servidor y claves" }));
    const botones = await screen.findAllByRole("button", { name: "Copiar: Clave" });
    expect(document.body.textContent).not.toContain("clave-1");
    fireEvent.click(botones[1]!);
    expect(copiar).toHaveBeenCalledWith("clave-2");
  });

  it("si no se puede, dice por qué", async () => {
    render(<ClavesSenales accion={async () => ({ ok: false, mensaje: "Primero crea las señales." })} id="RF-00231" />);
    fireEvent.click(screen.getByRole("button", { name: "Ver servidor y claves" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Primero crea las señales.");
  });
});
