// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { DetalleSorteo } from "@/datos/tipos/operacion";

const capturarFuente = vi.hoisted(() => vi.fn(async (_: unknown, _fd: FormData) => ({ ok: true })));
vi.mock("@/acciones/operacion", () => ({ capturarFuente, pedirCorreccionResultado: vi.fn(async () => ({})) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }));

import { DialogoCapturar, faltaEnCaptura } from "./captura";
import { DosFuentes, LineaDeTiempo, QuienPuede, ResultadoSorteo } from "./sorteos";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);

const AHORA = "2026-12-04T10:42:00-05:00";
const SORTEO = { id: "RF-00139", fecha: "2026-12-03", numeroSorteo: "2867", tipos: ["Publicación oficial", "Transmisión"] as [string, string] };
const casillas = () => screen.getAllByRole("textbox", { name: /^Cifra/ }) as HTMLInputElement[];
const numero = () => (document.querySelector('input[name="numero"]') as HTMLInputElement).value;

describe("A6 · capturar una fuente", () => {
  const abrir = () => render(<DialogoCapturar fuente={1} abierto hrefCerrar="/sorteos" sorteo={SORTEO} />);

  it("cada casilla acepta una cifra del 0 al 9 y pasa a la siguiente", () => {
    abrir();
    const c = casillas();
    expect(c).toHaveLength(4);
    fireEvent.change(c[0]!, { target: { value: "x" } });
    expect(numero()).toBe("");
    ["0", "9", "1", "0"].forEach((n, i) => fireEvent.change(c[i]!, { target: { value: n } }));
    expect(numero()).toBe("0910");
    expect(document.activeElement).toBe(c[3]);
    fireEvent.keyDown(c[3]!, { key: "Backspace" });
    expect(numero()).toBe("091");
  });

  it("se puede pegar el número entero", () => {
    abrir();
    fireEvent.paste(casillas()[0]!, { clipboardData: { getData: () => "73 41" } });
    expect(numero()).toBe("7341");
  });

  it("no guarda sin la evidencia, y lo escrito se conserva", async () => {
    abrir();
    fireEvent.paste(casillas()[0]!, { clipboardData: { getData: () => "7341" } });
    fireEvent.change(screen.getByLabelText("Serie"), { target: { value: "112a9" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Guardar la captura" }));
    });
    expect((await screen.findByRole("alert")).textContent).toBe("Sube la evidencia.");
    expect(capturarFuente).not.toHaveBeenCalled();
    expect(numero()).toBe("7341");
    expect((screen.getByLabelText("Serie") as HTMLInputElement).value).toBe("112");
  });

  it("dice qué falta en cada una de las dos fuentes de una corrección", () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ numero: "4985", serie: "087", sorteo: "4612", fecha: "2026-11-28", tipo: "Fe de erratas", quien: "", evidencia: "a.pdf" })) fd.set(`f1_${k}`, v);
    expect(faltaEnCaptura(fd, "f1_")).toBe("Elige quién capturó la nueva fuente 1.");
    expect(faltaEnCaptura(fd, "f2_")).toBe("Escribe las 4 cifras del premio mayor de la nueva fuente 2.");
  });
});

describe("A6 · el detalle", () => {
  const detalle = async (id: string, preparar?: (r: ReturnType<typeof crearRepositorioEjemplo>, token: (u: string) => Promise<string>) => Promise<unknown>) => {
    const repo = crearRepositorioEjemplo("ensayo");
    const token = async (usuario: string) => {
      const paso1 = await repo.ingresar(usuario, CONTRASENA_ENSAYO);
      if (!paso1.ok) throw new Error(paso1.mensaje);
      const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
      if (!paso2.ok) throw new Error(paso2.mensaje);
      return paso2.valor.token;
    };
    if (preparar) await preparar(repo, token);
    return (await repo.detalleSorteo(await token("dcardenas"), id as `RF-${string}`)) as DetalleSorteo;
  };

  it("sin coincidencia no hay ganador y se dice cuál dato falla", async () => {
    const d = await detalle("RF-00139", async (repo, token) => {
      await repo.pedirNuevaCaptura(await token("dcardenas"), "RF-00139", 2, "Revisa el minuto 14:32.");
      await repo.capturarFuente(await token("vortiz"), "RF-00139", 2, {
        tipo: "Transmisión", premio: { numero: "7314", serie: "112" }, numeroSorteo: "2867", fechaSorteo: "2026-12-03", evidencia: { nombre: "t.mp4", peso: "1 MB" },
      });
    });
    const { container } = render(
      <>
        <ResultadoSorteo d={d} />
        <DosFuentes d={d} ahora={AHORA} hrefEvidencia={(n) => `/sorteos?accion=evidencia&fuente=${n}`} />
        <LineaDeTiempo d={d} />
      </>,
    );
    expect(screen.queryByText("Paola Vargas")).toBeNull();
    expect(screen.getByText("No coincide")).toBeTruthy();
    expect(screen.getByText("7341 y 7314")).toBeTruthy();
    expect(screen.getByText("Coinciden serie, sorteo y fecha")).toBeTruthy();
    expect(screen.getByText("Capturas anteriores")).toBeTruthy();
    expect(container.querySelector(".pn-linea .is-falla")?.textContent).toContain("Fuente 2 capturada");
  });

  it("quien aprobó no captura ni confirma, y quien capturó no confirma", async () => {
    render(<QuienPuede d={await detalle("RF-00139")} roles={{ dcardenas: "superadministrador" }} ahora={AHORA} />);
    const filas = screen.getAllByRole("listitem").map((x) => x.textContent);
    expect(filas).toHaveLength(4);
    expect(filas[0]).toContain("No puede capturar ni confirmar");
    expect(filas[1]).toContain("No puede confirmar");
    expect(filas[3]).toContain("Daniel Cárdenas");
    expect(filas[3]).toContain("Puede confirmar");
  });
});
