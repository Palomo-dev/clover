// @vitest-environment jsdom
/** Piezas de moderación: la sanción que se elige en un reporte (A14), los videos (A13) y las conversaciones. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Hilo } from "@/datos/tipos/moderacion";
import { rechazarVideo, sancionarReporte } from "@/acciones/moderacion";
import { Conversacion, burbujasDe } from "./conversacion";
import { finSuspension } from "./formularios";
import { DialogoDescartar, DialogoSancionar } from "./reportes";
import { mmss } from "./textos";
import { DialogoRechazarVideo } from "./videos";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/acciones/moderacion", () => ({
  sancionarReporte: vi.fn(), descartarReporte: vi.fn(), pasarReporteAReclamos: vi.fn(), aprobarVideo: vi.fn(), rechazarVideo: vi.fn(),
}));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const AHORA = "2026-12-04T10:42:00-05:00";
const base = { abierto: true, hrefCerrar: "/reportes", hrefDespues: "/reportes", id: "RP-00510", alias: "juanca88", reportes: 3, ahora: AHORA };
const dato = (nombre: string) => new FormData(document.querySelector("form") as HTMLFormElement).get(nombre);
const suspender = { ...base, borrador: { sancion: { tipo: "suspension" as const, dias: 30 as const } } };

describe("rechazar un video (A13)", () => {
  it("cada error sale junto a su campo y se va al corregirlo", async () => {
    vi.mocked(rechazarVideo).mockResolvedValueOnce({ ok: false, mensaje: "Elige al menos un motivo de la lista.", campos: { motivos: "Elige al menos un motivo de la lista." } });
    render(<DialogoRechazarVideo abierto hrefCerrar="/videos" hrefDespues="/videos" id="VD-1" rifador="Celulares" />);
    const enviar = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "Rechazar video" })));
    const nota = screen.getByLabelText("Nota para el rifador (la ve tal cual)");
    await enviar();
    expect(screen.getByRole("alert").closest("fieldset")).toBe(screen.getByRole("group"));
    expect(nota.getAttribute("aria-invalid")).toBeNull();
    fireEvent.click(screen.getAllByRole("checkbox")[0] as HTMLElement);
    expect(screen.queryByRole("alert")).toBeNull();
    vi.mocked(rechazarVideo).mockResolvedValueOnce({ ok: false, mensaje: "Escribe la nota.", campos: { motivo_detalle: "Escribe la nota." } });
    await enviar();
    expect(nota.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(nota, { target: { value: "Quita el teléfono del video." } });
    expect(nota.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("la sanción de un reporte (A14)", () => {
  it("suspensión de 30 días: título, fecha de fin, efecto y botón como en el tablero", () => {
    render(<DialogoSancionar {...suspender} />);
    expect(screen.getByRole("heading", { name: "¿Suspender 30 días a juanca88?" })).toBeTruthy();
    expect(
      screen.getByText(
        "No podrá comprar, escribir, publicar ni entrar a grupos hasta el 03/01/2027 10:42. Conserva sus boletos y ve sus sorteos. Puede apelar una vez en 15 días. Cierra los 3 reportes del caso.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Suspender 30 días" })).toBeTruthy();
    expect(dato("sancion")).toBe("suspension");
    expect(dato("dias")).toBe("30");
  });

  it("cambiar la duración cambia la fecha y el botón", () => {
    render(<DialogoSancionar {...suspender} />);
    fireEvent.click(screen.getByRole("radio", { name: "7 días" }));
    expect(screen.getByText(/hasta el 11\/12\/2026 10:42/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Suspender 7 días" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "7 días" }).getAttribute("aria-checked")).toBe("true");
  });

  it("la expulsión avisa la doble aprobación y quita la duración", () => {
    render(<DialogoSancionar {...suspender} />);
    fireEvent.click(screen.getByRole("radio", { name: "Expulsión" }));
    expect(screen.queryByRole("radio", { name: "7 días" })).toBeNull();
    expect(screen.getByText(/^Pide doble aprobación\. La tuya queda como 1 de 2/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir la expulsión" })).toBeTruthy();
  });

  it("si el asistente no propone nada, empieza por lo más leve", () => {
    render(<DialogoSancionar {...base} />);
    expect(screen.getByRole("radio", { name: "Advertencia" }).getAttribute("aria-checked")).toBe("true");
  });

  it("un grupo se puede cerrar sin sancionar a quien lo creó", () => {
    render(<DialogoSancionar {...base} grupo={{ nombre: "Rifas Eje Cafetero", miembros: 212 }} />);
    expect(screen.getByRole("button", { name: "Cerrar el grupo" })).toBeTruthy();
    expect(dato("sancion")).toBe("");
  });

  it("si ya hay una expulsión en curso, no deja pedir otra", () => {
    render(<DialogoSancionar {...base} grupo={{ nombre: "Rifas Eje Cafetero", miembros: 212 }} expulsionEnCurso="SN-00088" />);
    expect(screen.queryByRole("radio", { name: "Expulsión" })).toBeNull();
  });

  it("la fecha de fin cruza el año sin perder la hora de Bogotá", () => {
    expect(finSuspension("2026-12-28T23:30:00-05:00", 7)).toBe("04/01/2027 23:30");
  });
});

describe("enviar una decisión", () => {
  it("si el servidor responde con error, lo dice y conserva lo escrito", async () => {
    vi.mocked(sancionarReporte).mockResolvedValue({ ok: false, mensaje: "Otra persona ya decidió este caso." });
    render(<DialogoSancionar {...suspender} />);
    const texto = document.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(texto, { target: { value: "Ofreciste boletos por fuera de Clover." } });
    fireEvent.click(screen.getByRole("button", { name: "Suspender 30 días" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Otra persona ya decidió este caso."));
    expect((document.querySelector("textarea") as HTMLTextAreaElement).value).toBe("Ofreciste boletos por fuera de Clover.");
    const enviado = vi.mocked(sancionarReporte).mock.calls[0]?.[1];
    expect(enviado?.get("id")).toBe("RP-00510");
    expect(enviado?.get("motivo_detalle")).toBe("Ofreciste boletos por fuera de Clover.");
  });

  it("descartar dice cuántos reportes cierra", () => {
    render(<DialogoDescartar abierto hrefCerrar="/reportes" hrefDespues="/reportes" id="RP-00510" reportes={3} />);
    expect(screen.getByRole("heading", { name: "¿Descartar estos 3 reportes?" })).toBeTruthy();
  });
});

describe("conversaciones", () => {
  const hilo: Hilo = {
    tipo: "uno_a_uno",
    participantes: ["juanca88", "laura.r"],
    mensajes: [
      { id: "M-001", cuando: "2026-12-03T19:02:00-05:00", lado: "izquierda", autor: { tipo: "usuario", id: "US-100552", alias: "juanca88" }, fragmentos: [{ tipo: "texto", texto: "Hola" }] },
      { id: "M-002", cuando: "2026-12-03T19:03:00-05:00", lado: "derecha", autor: { tipo: "usuario", id: "US-100214", alias: "laura.r" }, fragmentos: [{ tipo: "texto", texto: "¿Por?" }] },
      {
        id: "M-003", cuando: "2026-12-03T19:08:00-05:00", lado: "izquierda", resaltado: "reportado",
        autor: { tipo: "usuario", id: "US-100552", alias: "juanca88" },
        fragmentos: [{ tipo: "texto", texto: "Consígname al " }, { tipo: "enmascarado", clase: "telefono", texto: "3•• ••• ••12" }, { tipo: "texto", texto: " hoy." }],
      },
      { id: "M-004", cuando: "2026-12-03T19:08:00-05:00", lado: "centro", autor: { tipo: "sistema" }, fragmentos: [{ tipo: "texto", texto: "Clover bloqueó un número de teléfono en este mensaje." }] },
    ],
  };

  it("la persona revisada va a la izquierda, la otra a la derecha y lo de Clover en una línea", () => {
    const { container } = render(<Conversacion mensajes={burbujasDe(hilo)} />);
    expect([...container.querySelectorAll("li")].map((x) => x.className)).toEqual(["", "is-propia", "", "pn-chat__aviso"]);
    expect(screen.getByText("reportado")).toBeTruthy();
    // Solo el primer mensaje del día lleva la fecha.
    expect([...container.querySelectorAll("time")].map((x) => x.textContent)).toEqual(["03/12 19:02", "19:03", "19:08", "19:08"]);
  });

  it("el dato que Clover ocultó va en su sitio y no hay forma de verlo completo", () => {
    const { container } = render(<Conversacion mensajes={burbujasDe(hilo)} />);
    const oculto = container.querySelector(".pn-dato-bloqueado");
    expect(oculto?.getAttribute("title")).toBe("El panel no muestra datos personales completos.");
    expect(oculto?.textContent).toBe("teléfono 3•• ••• ••12");
    expect(oculto?.parentElement?.textContent).toContain("Consígname al teléfono 3•• ••• ••12 hoy.");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

it("los segundos de un video se leen como en un reproductor", () => {
  expect(mmss(28)).toBe("00:28");
});
