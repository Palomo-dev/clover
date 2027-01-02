// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { ClavePersona, IdRifa, Resultado } from "@/datos/tipos/comun";
import type { FilaEntrega, RevisionEntrega as TRevision } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { ConMono } from "@/locales/ConMono";
import { Historial } from "@/locales/bloques";
import { conNombres, conPunto, dia } from "../piezas";
import { DetalleEntrega, pasosEntrega } from "./DetalleEntrega";
import { RevisionEntrega, sinMarcar } from "./RevisionEntrega";
import { diasDeAtraso, enumerar, fechaFila, lineaRifa, textoCita } from "./util";

afterEach(cleanup);

const REVISION: TRevision[] = [
  { codigo: "acta_nombre_boleto", texto: "El acta tiene el nombre de quien ganó y el número de boleto", marcado: true },
  { codigo: "fecha_entrega", texto: "La fecha de entrega es 03/12/2026", marcado: true },
  { codigo: "serial_factura", texto: "El serial del premio coincide con la factura", marcado: false },
];

const fila = (x: Partial<FilaEntrega>): FilaEntrega => ({
  rifa: { id: "RF-00143", nombre: "Bicicleta", rifadorId: "US-101201", rifador: "Ruedas de Boyacá S.A.S.", loteria: "boyaca", sorteo: "2026-11-28T22:40:00-05:00" },
  estado: "acta_por_revisar",
  pausada: false,
  ...x,
});

describe("A8 · piezas", () => {
  it("la línea 2 de la cola dice quién ganó o que está por confirmar", () => {
    expect(lineaRifa(fila({ ganador: { id: "US-100318", alias: "pao.v" }, boleto: 85 }))).toBe("RF-00143 · pao.v");
    expect(lineaRifa(fila({ ganador: { id: "US-100318", alias: "pao.v", nombre: "Paola Vargas" }, boleto: 85 }))).toBe("RF-00143 · Paola Vargas");
    expect(lineaRifa(fila({ estado: "esperando_resultado" }))).toBe("RF-00143 · por confirmar");
  });

  it("las fechas sin hora no se corren un día y los textos no duplican el punto", () => {
    expect(dia("2026-12-29")).toBe("29/12/2026");
    expect(conPunto("Ruedas de Boyacá S.A.S.")).toBe("Ruedas de Boyacá S.A.S.");
    expect(conPunto("Hogar")).toBe("Hogar.");
  });

  it("los números, ids y fechas van en Mono", () => {
    const { container } = render(<ConMono texto="Partida abierta de + $ 150.000 en MV-004801 el 03/12/2026 21:14" />);
    const mono = [...container.querySelectorAll(".cl-mono")].map((x) => x.textContent);
    expect(mono).toEqual(["$ 150.000", "MV-004801", "03/12/2026", "21:14"]);
  });

  it("el historial nombra al rifador por su razón social", () => {
    render(
      <Historial
        eventos={conNombres(
          [{ cuando: "2026-12-03T18:22:00-05:00", actor: { tipo: "usuario", id: "US-101201" }, accion: "Subió el acta de entrega" }],
          { "US-101201": "Ruedas de Boyacá S.A.S." },
        )}
        hrefBitacora="/bitacora?rifa=RF-00143"
      />,
    );
    expect(screen.getByText("Ruedas de Boyacá S.A.S.").parentElement?.textContent).toBe("Ruedas de Boyacá S.A.S. subió el acta de entrega");
  });
});

describe("A8 · lista de revisión", () => {
  it("sinMarcar devuelve lo que quedó sin marcar, en orden", () => {
    expect(sinMarcar(REVISION, { acta_nombre_boleto: true, fecha_entrega: false }).map((r) => r.codigo)).toEqual(["fecha_entrega", "serial_factura"]);
  });

  it("sin permiso para cerrar, las casillas se ven pero no se marcan", () => {
    render(<RevisionEntrega revision={REVISION} cierre={null} />);
    const casillas = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(casillas).toHaveLength(3);
    expect(casillas.every((c) => c.disabled)).toBe(true);
    expect(casillas.map((c) => c.checked)).toEqual([true, true, false]);
  });

  it("quien puede cerrar marca y desmarca las casillas", () => {
    render(
      <RevisionEntrega
        revision={REVISION}
        cierre={{ abierto: false, hrefCerrar: "/entregas?id=RF-00143", rifa: "RF-00143", texto: "…", accion: async () => ({}) }}
      />,
    );
    const serial = screen.getByRole("checkbox", { name: "El serial del premio coincide con la factura" }) as HTMLInputElement;
    expect(serial.disabled).toBe(false);
    fireEvent.click(serial);
    expect(serial.checked).toBe(true);
  });
});

describe("A8 · fechas", () => {
  it("atraso, cita y fecha de la fila", () => {
    expect(diasDeAtraso("2026-11-29", "2026-12-04")).toBe(5);
    expect(diasDeAtraso("2026-12-19", "2026-12-04")).toBe(0);
    expect(textoCita("2026-12-05T10:00:00-05:00", "2026-12-04")).toBe("Mañana, 10:00");
    expect(textoCita("2026-12-04T22:30:00-05:00", "2026-12-04")).toBe("Hoy, 22:30");
    expect(textoCita("2026-12-09T08:00:00-05:00", "2026-12-04")).toBe("09/12/2026, 08:00");
    expect(fechaFila(fila({ vence: "2026-11-29" }), "2026-12-04")).toBe("29/11");
    expect(fechaFila(fila({ estado: "esperando_resultado" }), "2026-12-04")).toBe("—");
    expect(fechaFila(fila({ estado: "cerrada", cerrada: "2026-12-04T10:42:00-05:00" }), "2026-12-04")).toBe("hoy 10:42");
    expect(fechaFila(fila({ estado: "cerrada", cerrada: "2026-12-02T10:42:00-05:00" }), "2026-12-04")).toBe("02/12");
    expect(enumerar(["el acta", "la declaración", "la foto"])).toBe("el acta, la declaración y la foto");
  });

  it("en una entrega vencida, el paso que no se hizo queda como falla", () => {
    const seguimiento = [{ texto: "Sorteo confirmado", hecho: true }, { texto: "Entrega sin agendar", hecho: false }, { texto: "Entrega cerrada", hecho: false }];
    expect(pasosEntrega({ seguimiento, estado: "vencida", vence: "2026-11-29" }).map((x) => x.estado)).toEqual(["hecho", "falla", "falta"]);
    expect(pasosEntrega({ seguimiento, estado: "por_agendar", vence: "2026-12-29" }).map((x) => x.estado)).toEqual(["hecho", "ahora", "falta"]);
  });
});

describe("A8 · barra de decisión", () => {
  function valor<T>(r: Resultado<T>): T {
    if (!r.ok) throw new Error(`${r.error}: ${r.mensaje}`);
    return r.valor;
  }

  async function pintar(clave: ClavePersona, id: IdRifa, antes?: (repo: ReturnType<typeof crearRepositorioEjemplo>, token: string) => Promise<unknown>) {
    const repo = crearRepositorioEjemplo("ensayo");
    const intento = valor(await repo.ingresar(clave, CONTRASENA_ENSAYO)).intento;
    const { token } = valor(await repo.verificarCodigo(intento, CODIGO_ENSAYO));
    await antes?.(repo, token);
    const sesion = await repo.sesion(token);
    if (!sesion) throw new Error("sesión");
    const d = valor(await repo.detalleEntrega(token, id));
    return render(<DetalleEntrega d={d} sesion={sesion} equipo={await repo.equipo()} parametros={{ id }} plazoDias={30} />);
  }

  it("vencida: proponer sanción, escribir y abrir el caso", async () => {
    await pintar("agomez", "RF-00146");
    expect(screen.getByText("5 días")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Proponer sanción" }).getAttribute("href")).toContain("/sanciones?q=Hogar");
    expect(screen.getByRole("link", { name: "Escribir al rifador" }).getAttribute("href")).toContain("accion=escribir");
    expect(screen.getByRole("link", { name: "Abrir caso de incumplimiento" }).getAttribute("href")).toContain("accion=incumplimiento");
    expect(screen.queryByRole("link", { name: "Cerrar la entrega" })).toBeNull();
  });

  it("sin la declaración, «Cerrar» va con candado y dice qué falta", async () => {
    await pintar("agomez", "RF-00149");
    const cerrar = screen.getByRole("button", { name: "Cerrar" }) as HTMLButtonElement;
    expect(cerrar.disabled).toBe(true);
    expect(document.getElementById(cerrar.getAttribute("aria-describedby") ?? "")?.textContent).toContain("Se cierra cuando estén el acta, la declaración y la foto.");
  });

  it("con todo subido se puede cerrar; quien no cierra entregas no ve la barra y ve el código enmascarado", async () => {
    await pintar("agomez", "RF-00143");
    expect(screen.getByRole("link", { name: "Cerrar la entrega" }).getAttribute("href")).toContain("accion=cerrar");
    cleanup();
    const { container } = await pintar("crios", "RF-00143");
    expect(container.querySelector(".cl-acciones")).toBeNull();
    expect(screen.getByText("Solo lo ve completo quien cierra entregas.")).toBeTruthy();
  });

  it("el acta, la declaración firmada y la foto se abren con «Ver»", async () => {
    const repo = crearRepositorioEjemplo("ensayo");
    const { token } = valor(await repo.verificarCodigo(valor(await repo.ingresar("agomez", CONTRASENA_ENSAYO)).intento, CODIGO_ENSAYO));
    const sesion = await repo.sesion(token);
    if (!sesion) throw new Error("sesión");
    const d = valor(await repo.detalleEntrega(token, "RF-00143"));
    const documentos = d.documentos.map((x) => ({ ...x, archivo: x.tipo === "acta" ? "acta_entrega" : `ARC-${x.tipo}` }));
    render(<DetalleEntrega d={{ ...d, documentos }} sesion={sesion} equipo={await repo.equipo()} parametros={{ id: "RF-00143" }} plazoDias={30} />);
    expect(screen.getByRole("link", { name: "Ver la declaración" }).getAttribute("href")).toBe("/rifas/archivo?ref=ARC-declaracion");
    expect(screen.getByRole("link", { name: "Ver la foto" }).getAttribute("href")).toBe("/rifas/archivo?ref=ARC-foto");
    expect(screen.getByRole("link", { name: "Ver el acta" }).getAttribute("href")).toBe("/rifas/documento?rifa=RF-00143&clave=acta_entrega&formato=pdf&ver=1");
  });

  it("cerrada: lleva a pedir el desembolso", async () => {
    await pintar("agomez", "RF-00143", (repo, t) => repo.cerrarEntrega(t, "RF-00143", { revisado: true, revision: {} }));
    expect(screen.getByRole("link", { name: "Pedir el desembolso" }).getAttribute("href")).toBe("/finanzas?id=RF-00143&accion=pedir");
  });

  it("sin resultado: solo se puede ir a Sorteos", async () => {
    await pintar("agomez", "RF-00139");
    expect(screen.getByRole("link", { name: "Ir a Sorteos" }).getAttribute("href")).toBe("/sorteos?id=RF-00139");
    expect(screen.queryByText("Ganador")).toBeNull();
  });
});
