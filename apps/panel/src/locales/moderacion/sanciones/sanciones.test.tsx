// @vitest-environment jsdom
/** A15 · textos de la cola y del detalle, candados con su razón y diálogos. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { ClavePersona } from "@/datos/tipos/comun";
import type { FilaSancion, IdApelacion, IdSancion, ResumenSancion } from "@/datos/tipos/moderacion";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/acciones/moderacion", () => ({
  cambiarSancionApelada: vi.fn(), confirmarSancionApelada: vi.fn(), confirmarSegundaAprobacion: vi.fn(), levantarSancion: vi.fn(),
  rechazarSegundaAprobacion: vi.fn(), soltarElemento: vi.fn(), tomarElemento: vi.fn(),
}));

import { DetalleDeSancion } from "./detalles";
import { DialogoCambiar, DialogoSignificado } from "./dialogos";
import { anterioresComoDatos, estadoFila, estadoSancion, fechaFila, lineaFila, nombreLargo, resumenPendientes } from "./util";

afterEach(cleanup);
beforeAll(() => {
  // jsdom no abre <dialog>.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});

const AHORA = "2026-12-04T10:42:00-05:00";
const fila = (x: Partial<FilaSancion>): FilaSancion => ({
  id: "AP-00024",
  usuarioId: "US-103518",
  alias: "camilo.ar",
  pedido: { clase: "apelacion", tipo: "suspension", dias: 30 },
  estado: "por_resolver",
  vence: "2026-12-06T17:26:00-05:00",
  ...x,
});

describe("A15 · la cola", () => {
  it("cada fila dice qué se pide, o la sanción y su motivo", () => {
    expect(lineaFila(fila({}))).toBe("AP-00024 · Apela una suspensión");
    expect(lineaFila(fila({ id: "SN-00052", pedido: { clase: "levantar_expulsion" } }))).toBe("SN-00052 · Levantar expulsión");
    expect(lineaFila(fila({ pedido: { clase: "sancion", tipo: "suspension", dias: 7, motivo: "acoso" }, estado: "suspendido" }))).toBe("7 días · Acoso o lenguaje ofensivo");
    expect(lineaFila(fila({ pedido: { clase: "sancion", tipo: "advertencia", motivo: "spam" }, estado: "advertido" }))).toBe("Spam");
    expect(lineaFila(fila({ pedido: { clase: "sancion", tipo: "advertencia", motivo: "spam" }, estado: "levantada" }))).toBe("Advertencia · Spam");
  });

  it("a la derecha, el plazo con hora si está pendiente y solo el día si no", () => {
    expect(fechaFila(fila({}), AHORA)).toBe("06/12 17:26");
    expect(fechaFila(fila({ vence: "2026-12-04T16:05:00-05:00" }), AHORA)).toBe("hoy 16:05");
    expect(fechaFila(fila({ pedido: { clase: "sancion", tipo: "suspension", dias: 90, motivo: "estafa" }, vence: "2027-01-13T12:00:00-05:00" }), AHORA)).toBe("13/01");
    expect([estadoFila(fila({})), estadoFila(fila({}), true), estadoFila(fila({ estado: "aprobacion_1_de_2" }))]).toEqual(["Por resolver", "La pusiste tú", "1 de 2"]);
  });

  it("el resumen cuenta en singular y en plural", () => {
    expect(resumenPendientes({ pendientes: 5, apelaciones: 3, segundaAprobacion: 2 })).toBe("5 pendientes: 3 apelaciones y 2 segundas aprobaciones");
    expect(resumenPendientes({ pendientes: 1, apelaciones: 1, segundaAprobacion: 0 })).toBe("1 pendiente: 1 apelación");
    expect(resumenPendientes({ pendientes: 0, apelaciones: 0, segundaAprobacion: 0 })).toBe("Nada pendiente");
  });
});

describe("A15 · textos del detalle", () => {
  const antes = (x: Partial<ResumenSancion>): ResumenSancion => ({ id: "SN-00062", tipo: "advertencia", desde: AHORA, motivo: "datos_contacto", decidio: "smejia", estado: "vigente", apelada: false, ...x });

  it("nombra la sanción y su estado", () => {
    expect([nombreLargo("suspension", 30), nombreLargo("advertencia")]).toEqual(["Suspensión de 30 días", "Advertencia"]);
    expect([estadoSancion("vigente", "expulsion"), estadoSancion("apelada", "suspension"), estadoSancion("cumplida", "suspension")]).toEqual(["Expulsado", "Suspendido", "Cumplida"]);
  });

  it("resume las otras sanciones y dice si fueron por lo mismo", () => {
    expect(anterioresComoDatos([], [])).toEqual([{ etiqueta: "Otras sanciones", valor: "Ninguna" }]);
    expect(anterioresComoDatos([antes({}), antes({ tipo: "suspension", dias: 7, motivo: "estafa" })], ["datos_contacto"])).toEqual([
      { etiqueta: "Suspensiones", valor: "1, de 7 días" },
      { etiqueta: "Advertencias", valor: "1, por lo mismo" },
    ]);
  });
});

async function abrir(clave: ClavePersona, id: IdSancion | IdApelacion, accion?: string) {
  const repo = crearRepositorioEjemplo("ensayo");
  const x = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!x.ok) throw new Error("no ingresó");
  const y = await repo.verificarCodigo(x.valor.intento, CODIGO_ENSAYO);
  if (!y.ok) throw new Error("código");
  const { token } = y.valor;
  const sesion = await repo.sesion(token);
  const d = await repo.detalleSancion(token, id);
  if (!sesion || !d) throw new Error("sin datos");
  return render(<DetalleDeSancion d={d} sesion={sesion} equipo={await repo.equipo()} parametros={{ id }} alias={{}} {...(accion ? { accion } : {})} />);
}

const boton = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null;

describe("A15 · quién puede decidir", () => {
  it("quien puede resuelve la apelación: confirmar, levantar o cambiar", async () => {
    await abrir("smejia", "AP-00024");
    expect(screen.getByRole("link", { name: "Confirmar la sanción" }).getAttribute("href")).toContain("accion=confirmar");
    expect(screen.getByRole("link", { name: "Levantarla" }).getAttribute("href")).toContain("accion=levantar");
    expect(screen.getByRole("link", { name: "Cambiarla" }).getAttribute("href")).toContain("accion=cambiar");
    expect(boton("Soltarla")).toBeTruthy();
  });

  it("quien puso la sanción ve los botones con candado y la razón", async () => {
    await abrir("smejia", "AP-00025");
    const b = boton("Confirmar la sanción");
    expect(b?.disabled).toBe(true);
    expect(document.getElementById(b?.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Pusiste esta sanción: su apelación la resuelve otra persona.");
    expect(screen.queryByRole("link", { name: "Cambiarla" })).toBeNull();
  });

  it("si otra persona la está revisando, dice quién y desde cuándo", async () => {
    await abrir("vortiz", "AP-00024");
    expect(boton("Levantarla")?.disabled).toBe(true);
    expect(screen.getByText("Santiago Mejía la está revisando desde las 10:40. Puedes verla, pero no decidir.")).toBeTruthy();
  });

  it("quien dio la primera aprobación no da la segunda", async () => {
    await abrir("vortiz", "SN-00052");
    expect(boton("Levantar la expulsión")?.disabled).toBe(true);
    expect(screen.getByText("Ya diste la primera aprobación. La segunda la da otra persona.")).toBeTruthy();
  });

  it("la segunda aprobación enseña quién la pidió, por qué y la evidencia con su enlace", async () => {
    await abrir("smejia", "SN-00088");
    expect(screen.getByText("Andrea Gómez la pidió")).toBeTruthy();
    expect(screen.getByRole("link", { name: "RP-00489" }).getAttribute("href")).toBe("/reportes?pestana=todos&id=RP-00489");
    expect(screen.getByRole("link", { name: "CS-0187" }).getAttribute("href")).toBe("/reclamos?id=CS-0187");
  });

  it("una expulsión no se levanta de una vez: se pide", async () => {
    await abrir("smejia", "SN-00036", "levantar");
    expect(screen.getByText("¿Pedir que se levante la expulsión?")).toBeTruthy();
    expect(screen.getByText("Levantarla pide doble aprobación.")).toBeTruthy();
  });

  it("el dato que Clover ocultó nunca sale completo", async () => {
    const { container } = await abrir("smejia", "AP-00024");
    expect(container.textContent).not.toMatch(/315 ?482|siete siete/);
    expect(screen.getAllByText("teléfono en letras").length).toBeGreaterThan(0);
  });
});

describe("A15 · diálogos", () => {
  it("cambiar: la actual no se puede elegir y dice cuándo terminaría la nueva", () => {
    render(
      <DialogoCambiar
        abierto hrefCerrar="/sanciones" hrefDespues="/sanciones" id="AP-00024" alias="camilo.ar"
        actual={{ tipo: "suspension", dias: 30 }} desde="2026-11-26T15:10:00-05:00" ahora={AHORA}
      />,
    );
    const radio = (name: string) => screen.getByRole("radio", { name, hidden: true }) as HTMLInputElement;
    const oculto = (n: string) => (document.querySelector(`input[type=hidden][name=${n}]`) as HTMLInputElement).value;
    expect(radio("30 días (la actual)").disabled).toBe(true);
    expect(oculto("sancion")).toBe("advertencia");
    fireEvent.click(radio("7 días"));
    expect(screen.getByText("Terminaría el 03/12/2026 15:10: su cuenta queda completa ahora mismo.")).toBeTruthy();
    expect([oculto("sancion"), oculto("dias")]).toEqual(["suspension", "7"]);
  });

  it("explica las tres sanciones", () => {
    render(<DialogoSignificado abierto hrefCerrar="/sanciones" />);
    expect(["Advertencia", "Suspensión", "Expulsión"].every((x) => screen.getByText(x))).toBe(true);
    expect(screen.getByRole("link", { name: "Cerrar", hidden: true }).getAttribute("href")).toBe("/sanciones");
  });
});
