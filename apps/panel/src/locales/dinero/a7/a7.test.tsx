// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ClavePersona, Persona, Resultado } from "@/datos/tipos/comun";
import type { Bloqueo } from "@/datos/tipos/dinero";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { ColaConciliacion, ColaDesembolsos } from "./cola";
import { DetalleConciliacionVista, DetalleDesembolsoVista, DetalleDerechosVista, DetalleDevolucionVista } from "./detalles";
import type { ContextoA7 } from "./piezas-detalle";
import { presentar, textoBloqueo, textoRetencion } from "./util";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

afterEach(cleanup);

type Repo = ReturnType<typeof crearRepositorioEjemplo>;
let repo: Repo;
let equipo: Persona[];
const tokens = new Map<ClavePersona, string>();

async function token(clave: ClavePersona): Promise<string> {
  const g = tokens.get(clave);
  if (g) return g;
  const i = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!i.ok) throw new Error(i.mensaje);
  const v = await repo.verificarCodigo(i.valor.intento, CODIGO_ENSAYO);
  if (!v.ok) throw new Error(v.mensaje);
  tokens.set(clave, v.valor.token);
  return v.valor.token;
}

function valor<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(`${r.error}: ${r.mensaje}`);
  return r.valor;
}

function contexto(yo: ClavePersona, id: string, pestana?: string): ContextoA7 {
  const rol = equipo.find((p) => p.clave === yo)?.rol ?? "finanzas";
  return { yo, equipo, p: pestana ? { pestana, id } : { id }, hoy: "2026-12-04", permisos: PERMISOS_POR_ROL[rol] };
}

beforeAll(async () => {
  repo = crearRepositorioEjemplo("ensayo");
  equipo = await repo.equipo();
});

describe("A7 · qué se hace con cada acción", () => {
  const eq: Persona[] = [
    { clave: "crios", nombre: "Camila Ríos", iniciales: "CR", rol: "finanzas", rolTexto: "Finanzas" },
    { clave: "jtorres", nombre: "Julián Torres", iniciales: "JT", rol: "operaciones", rolTexto: "Operaciones" },
  ];

  it("lo que el rol no puede o el estado ya no permite no se muestra", () => {
    for (const razon of ["sin_permiso", "solo_lectura", "estado"] as const) {
      expect(presentar({ razon }, "crios", eq)).toEqual({ tipo: "nada" });
    }
    expect(presentar(true, "crios", eq)).toEqual({ tipo: "boton" });
  });

  it("las demás razones bloquean el botón y dicen por qué", () => {
    const pidioYo: Bloqueo = { razon: "pidio_el_desembolso", quien: "crios", cuando: "2026-12-01T11:30:00-05:00" };
    expect(presentar(pidioYo, "crios", eq)).toEqual({ tipo: "bloqueado", razon: "No puedes aprobarlo: tú lo pediste. Quien pide un desembolso no lo aprueba." });
    expect(textoBloqueo({ razon: "pidio_el_desembolso", quien: "jtorres", cuando: "2026-12-02T17:05:00-05:00" }, "crios", eq)).toBe(
      "Lo pidió Julián Torres el 02/12/2026 17:05. Quien pide un desembolso no lo aprueba.",
    );
    expect(textoBloqueo({ razon: "partidas_abiertas", cantidad: 2 }, "crios", eq)).toBe("Faltan 2 partidas por resolver.");
    expect(textoBloqueo({ razon: "partidas_abiertas", cantidad: 1 }, "crios", eq)).toBe("Falta 1 partida por resolver.");
    expect(textoBloqueo({ razon: "pago_incompleto", cantidad: 50_000 }, "crios", eq)).toBe("Falta $ 50.000");
    expect(textoBloqueo({ razon: "ya_aprobaste" }, "crios", eq)).toBe("Ya diste la primera aprobación.");
  });

  it("la línea 2 de un desembolso retenido dice por qué", () => {
    expect(textoRetencion({ causa: "entrega", venceEntrega: "2026-11-29", vencida: true })).toBe("Entrega vencida 29/11/2026");
    expect(textoRetencion({ causa: "entrega", venceEntrega: "2026-12-19", vencida: false })).toBe("Entrega vence 19/12/2026");
    expect(textoRetencion({ causa: "sorteo" })).toBe("Sorteo por confirmar");
  });
});

describe("A7 · cola de desembolsos", () => {
  it("marca la fila elegida y escribe «Sin solicitud» y la retención", async () => {
    const cola = valor(await repo.colaFinanzas(await token("crios"), { pestana: "desembolsos" }));
    if (cola.pestana !== "desembolsos") throw new Error("pestaña");
    render(<ColaDesembolsos filas={cola.filas.elementos} segmento="abiertos" elegido="MV-004812" href={(id) => `/finanzas?id=${id}`} />);
    const filas = screen.getAllByRole("row").slice(1);
    expect(filas).toHaveLength(8);
    const elegida = filas.find((f) => f.getAttribute("aria-selected") === "true");
    expect(elegida?.querySelector(".px-a7-sub")?.textContent).toBe("MV-004812 · RF-00144");
    expect(filas.some((f) => f.querySelector(".px-a7-sub")?.textContent === "Sin solicitud · RF-00146")).toBe(true);
    expect(screen.getByText("Entrega vencida 29/11/2026")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Valor" })).toBeTruthy();
  });

  it("la conciliación escribe la diferencia con signo y las partidas abiertas", async () => {
    const cola = valor(await repo.colaFinanzas(await token("crios"), { pestana: "conciliacion" }));
    if (cola.pestana !== "conciliacion") throw new Error("pestaña");
    render(<ColaConciliacion filas={cola.filas.elementos} elegido="RF-00151" href={(id) => `/finanzas?id=${id}`} />);
    expect(screen.getByText("+ $ 150.000")).toBeTruthy();
    const lineas2 = [...document.querySelectorAll("td.cl-tabla__num .px-g2-sub-mono")].map((x) => x.textContent?.replace(/\s+/g, " "));
    expect(lineas2).toContain("3 partidas · 2 abiertas");
    expect(lineas2).toContain("1.000 boletos · 1.000 pagos");
    expect(screen.getByText("− $ 320.000")).toBeTruthy();
  });
});

describe("A7 · detalle de un desembolso", () => {
  it("segunda aprobación (MV-004812, Camila): motivo, botón 2 de 2 y quién no puede darla", async () => {
    const d = valor(await repo.detalleDesembolso(await token("crios"), "MV-004812"));
    const { container } = render(<DetalleDesembolsoVista d={d} c={contexto("crios", "MV-004812")} />);
    expect(screen.getByRole("heading", { level: 2, name: "Desembolso a Electro Antioquia S.A.S." })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aprobar desembolso (2 de 2)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retener" }).getAttribute("href")).toContain("accion=retener");
    expect(screen.getByRole("combobox", { name: "Motivo de tu aprobación (obligatorio)" })).toBeTruthy();
    expect(container.textContent).toContain("Ni él ni Daniel Cárdenas pueden dar la segunda aprobación.");
    // La sugerencia va en el cuerpo, nunca en la barra de acciones.
    const acciones = container.querySelector(".cl-acciones");
    expect(acciones?.querySelector(".px-sugerencia")).toBeNull();
    expect(container.querySelector(".cl-detalle__cuerpo .px-sugerencia")).not.toBeNull();
    // Verde solo en «Conciliado» y en los chulos de «Antes de aprobar».
    expect(screen.getByText("Conciliado").className).toContain("cl-etiqueta--exito");
    expect(container.querySelectorAll(".px-chequeo .is-cumple")).toHaveLength(6);
  });

  it("separación de funciones (MV-004797, que pidió Camila): aviso y botón bloqueado con su razón", async () => {
    const d = valor(await repo.detalleDesembolso(await token("crios"), "MV-004797"));
    const { container } = render(<DetalleDesembolsoVista d={d} c={contexto("crios", "MV-004797")} />);
    expect(container.textContent).toContain("Pediste este desembolso el 01/12/2026 11:30. Lo aprueba otra persona de Finanzas o el superadministrador.");
    const boton = screen.getByRole("button", { name: "Aprobar desembolso" }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    const razon = document.getElementById(boton.getAttribute("aria-describedby") ?? "");
    expect(razon?.textContent).toBe("No puedes aprobarlo: tú lo pediste. Quien pide un desembolso no lo aprueba.");
    expect(screen.queryByText("Antes de aprobar")).toBeNull();
  });

  it("Operaciones (agomez) no ve ni aprobar ni retener: no hay barra de acciones", async () => {
    const d = valor(await repo.detalleDesembolso(await token("agomez"), "MV-004812"));
    const { container } = render(<DetalleDesembolsoVista d={d} c={contexto("agomez", "MV-004812")} />);
    expect(container.querySelector(".cl-acciones")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("Daniel Cárdenas, que dio la primera, ve la segunda bloqueada: «Ya diste la primera aprobación.»", async () => {
    const d = valor(await repo.detalleDesembolso(await token("dcardenas"), "MV-004812"));
    render(<DetalleDesembolsoVista d={d} c={contexto("dcardenas", "MV-004812")} />);
    expect((screen.getByRole("button", { name: "Aprobar desembolso" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Ya diste la primera aprobación.")).toBeTruthy();
  });
});

describe("A7 · devoluciones", () => {
  it("después de dar la primera aprobación, Camila ve sus dos botones deshabilitados con la razón", async () => {
    const t = await token("crios");
    valor(await repo.aprobarDevolucion(t, "MV-004819", { codigo: "cobro_duplicado", detalle: "Cobro duplicado confirmado con la pasarela." }));
    const d = valor(await repo.detalleDevolucion(t, "MV-004819"));
    const { container } = render(<DetalleDevolucionVista d={d} c={contexto("crios", "MV-004819", "devoluciones")} />);
    expect(container.textContent).toContain("Aprobación 1 de 2 · Camila Ríos");
    expect(screen.getByText("Ya diste la primera aprobación.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aprobar devolución (2 de 2)" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Retener" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("A7 · conciliación y derechos", () => {
  it("RF-00151: «Conciliar rifa» bloqueado y acciones por partida", async () => {
    const d = valor(await repo.detalleConciliacion(await token("crios"), "RF-00151"));
    render(<DetalleConciliacionVista d={d} c={contexto("crios", "RF-00151", "conciliacion")} hrefExportar="/finanzas/partidas?rifa=RF-00151" />);
    expect((screen.getByRole("button", { name: "Conciliar rifa" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Faltan 2 partidas por resolver.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Anular boleto" }).getAttribute("href")).toContain("partida=MV-004803");
    expect(screen.getByRole("link", { name: "Exportar partidas" }).getAttribute("href")).toBe("/finanzas/partidas?rifa=RF-00151");
    expect(screen.getByText("+ $ 150.000", { selector: "b" })).toBeTruthy();
  });

  it("Operaciones no ve las acciones de las partidas que su rol no hace", async () => {
    const d = valor(await repo.detalleConciliacion(await token("agomez"), "RF-00151"));
    render(<DetalleConciliacionVista d={d} c={contexto("agomez", "RF-00151", "conciliacion")} hrefExportar="/x" />);
    expect(screen.queryByRole("link", { name: "Anular boleto" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Marcar como explicada" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Conciliar rifa" })).toBeNull();
  });

  it("RF-00158: «Pedir el saldo» y «Verificar pago» bloqueado con «Falta $ 50.000»", async () => {
    const d = valor(await repo.detalleDerechos(await token("crios"), "RF-00158"));
    render(<DetalleDerechosVista d={d} c={contexto("crios", "RF-00158", "derechos")} />);
    expect(screen.getByRole("link", { name: "Pedir el saldo" }).getAttribute("href")).toContain("accion=pedir-saldo");
    expect((screen.getByRole("button", { name: "Verificar pago" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Falta $ 50.000")).toBeTruthy();
    expect(screen.getByText("Sin el pago completo la rifa no se radica ante el operador.")).toBeTruthy();
  });
});
