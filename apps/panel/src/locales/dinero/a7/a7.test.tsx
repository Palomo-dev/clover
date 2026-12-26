// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ClavePersona, Persona, Resultado } from "@/datos/tipos/comun";
import type { Bloqueo, FilaDesembolso } from "@/datos/tipos/dinero";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { FilasConciliacion, FilasDesembolsos } from "./cola";
import { DetalleConciliacionVista, DetalleDesembolsoVista, DetalleDerechosVista, DetalleDevolucionVista } from "./detalles";
import { DialogosDesembolso } from "./dialogos";
import { lineaDesembolso, presentar, textoBloqueo, type ContextoA7 } from "./util";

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
  // jsdom no trae el diálogo nativo.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  repo = crearRepositorioEjemplo("ensayo");
  equipo = await repo.equipo();
});

const PROPIO = "No puedes aprobarlo: tú lo pediste. Lo aprueba otra persona de Finanzas o el superadministrador.";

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
    expect(presentar(pidioYo, "crios", eq)).toEqual({ tipo: "bloqueado", razon: PROPIO });
    expect(textoBloqueo({ razon: "pidio_el_desembolso", quien: "jtorres", cuando: "2026-12-02T17:05:00-05:00" }, "crios", eq)).toBe(
      "Lo pidió Julián Torres el 02/12/2026 17:05. Quien pide un desembolso no lo aprueba.",
    );
    expect(textoBloqueo({ razon: "partidas_abiertas", cantidad: 2 }, "crios", eq)).toBe("Faltan 2 partidas por resolver.");
    expect(textoBloqueo({ razon: "partidas_abiertas", cantidad: 1 }, "crios", eq)).toBe("Falta 1 partida por resolver.");
    expect(textoBloqueo({ razon: "pago_incompleto", cantidad: 50_000 }, "crios", eq)).toBe("Faltan $ 50.000 para poder verificar.");
    expect(textoBloqueo({ razon: "ya_aprobaste" }, "crios", eq)).toBe("Ya diste la primera aprobación. La segunda la da otra persona.");
  });

  it("bajo el valor, cada desembolso dice en qué va", () => {
    const f = (x: Partial<FilaDesembolso>) => lineaDesembolso({ estado: "por_aprobar", valor: 1, ...x } as FilaDesembolso, "2026-12-04");
    expect(f({ estado: "retenido", retencion: { causa: "entrega", venceEntrega: "2026-11-29", vencida: true } })).toBe("Retenido");
    expect(f({ estado: "retenido", retencion: { causa: "sorteo" } })).toBe("Falta el sorteo");
    expect(f({ estado: "aprobacion_1", vence: "2026-12-07" })).toBe("1 de 2 · 07/12");
    expect(f({ vence: "2026-12-04" })).toBe("Vence hoy");
    expect(f({ vence: "2026-12-09" })).toBe("Vence 09/12");
    expect(f({ estado: "pagado", pagado: "2026-12-04T10:42:00-05:00" })).toBe("Pagado hoy");
  });
});

const texto = (x: Element | null | undefined) => (x?.textContent ?? "").replace(/\s+/g, " ");

describe("A7 · cola", () => {
  it("cada fila es un enlace; la elegida lleva aria-current y todas dicen rifa, rifador, valor y en qué van", async () => {
    const cola = valor(await repo.colaFinanzas(await token("crios"), { pestana: "desembolsos" }));
    if (cola.pestana !== "desembolsos") throw new Error("pestaña");
    render(<FilasDesembolsos filas={cola.filas.elementos} elegido="MV-004812" href={(id) => `/finanzas?id=${id}`} hoy="2026-12-04" />);
    const filas = screen.getAllByRole("link");
    expect(filas).toHaveLength(8);
    const elegidas = filas.filter((f) => f.getAttribute("aria-current"));
    expect(elegidas).toHaveLength(1);
    expect(elegidas[0]?.getAttribute("href")).toBe("/finanzas?id=MV-004812");
    expect(texto(elegidas[0])).toContain("RF-00144 · Electro Antioquia");
    // Sin solicitud todavía: se abre por la rifa.
    const sinPedir = filas.find((f) => f.getAttribute("href") === "/finanzas?id=RF-00146");
    expect(texto(sinPedir)).toContain("Retenido");
  });

  it("la conciliación escribe la diferencia con signo y las partidas abiertas", async () => {
    const cola = valor(await repo.colaFinanzas(await token("crios"), { pestana: "conciliacion" }));
    if (cola.pestana !== "conciliacion") throw new Error("pestaña");
    render(<FilasConciliacion filas={cola.filas.elementos} elegido="RF-00151" href={(id) => `/finanzas?id=${id}`} />);
    expect(screen.getByText("+ $ 150.000")).toBeTruthy();
    expect(screen.getByText("− $ 320.000")).toBeTruthy();
    expect(screen.getByText("2 abiertas")).toBeTruthy();
    expect(screen.getByText("RF-00144 · 1.000 pagos")).toBeTruthy();
  });
});

describe("A7 · detalle de un desembolso", () => {
  it("segunda aprobación (MV-004812, Camila): botón 2 de 2 y quién no puede darla", async () => {
    const d = valor(await repo.detalleDesembolso(await token("crios"), "MV-004812"));
    const { container } = render(<DetalleDesembolsoVista d={d} c={contexto("crios", "MV-004812")} />);
    expect(screen.getByRole("heading", { level: 2, name: "Desembolso a Electro Antioquia S.A.S." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Aprobar 2 de 2" }).getAttribute("href")).toContain("accion=aprobar");
    expect(screen.getByRole("link", { name: "Retener" }).getAttribute("href")).toContain("accion=retener");
    expect(container.textContent).toContain("No pueden darla Daniel Cárdenas ni Julián Torres, que lo pidió");
    expect(container.textContent).toContain("6 condiciones cumplen");
    // La sugerencia va en el cuerpo, nunca en la barra de acciones; y un solo botón Trébol.
    expect(container.querySelector(".cl-acciones .cl-sugerencia-panel")).toBeNull();
    expect(container.querySelector(".cl-sugerencia-panel")).not.toBeNull();
    expect(container.querySelectorAll(".cl-acciones .cl-btn--compra")).toHaveLength(1);
  });

  it("al aprobar, el diálogo pide el motivo y la casilla del desglose y la cuenta", async () => {
    const d = valor(await repo.detalleDesembolso(await token("crios"), "MV-004812"));
    const { container } = render(<DialogosDesembolso d={d} c={contexto("crios", "MV-004812")} volver="/finanzas" accion="aprobar" />);
    const dialogo = within(container.querySelector("dialog[open]") as HTMLElement);
    expect(dialogo.getByRole("combobox", { name: /Motivo/ })).toBeTruthy();
    expect(dialogo.getByRole("checkbox", { name: "Revisé el desglose y la cuenta de destino." })).toBeTruthy();
  });

  it("separación de funciones (MV-004797, que pidió Camila): aviso y botón bloqueado con su razón", async () => {
    const d = valor(await repo.detalleDesembolso(await token("crios"), "MV-004797"));
    const { container } = render(<DetalleDesembolsoVista d={d} c={contexto("crios", "MV-004797")} />);
    expect(container.textContent).toContain("Lo pediste tú el 01/12/2026 11:30.");
    const boton = screen.getByRole("button", { name: "Aprobar" }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    expect(texto(document.getElementById(boton.getAttribute("aria-describedby") ?? ""))).toBe(PROPIO);
    expect(screen.queryByRole("link", { name: /^Aprobar/ })).toBeNull();
  });

  it("Operaciones (agomez) consulta pero no decide: botones con candado y la razón, ninguno que funcione", async () => {
    const d = valor(await repo.detalleDesembolso(await token("agomez"), "MV-004812"));
    render(<DetalleDesembolsoVista d={d} c={contexto("agomez", "MV-004812")} />);
    const botones = screen.getAllByRole("button") as HTMLButtonElement[];
    expect(botones).toHaveLength(2);
    expect(botones.every((b) => b.disabled)).toBe(true);
    expect(screen.queryByRole("link", { name: /Aprobar|Retener/ })).toBeNull();
    expect(screen.getByText("Puedes consultar Finanzas, pero no decidir. Eso lo hace el equipo de Finanzas.")).toBeTruthy();
  });

  it("Daniel Cárdenas, que dio la primera, ve la segunda bloqueada con la razón", async () => {
    const d = valor(await repo.detalleDesembolso(await token("dcardenas"), "MV-004812"));
    render(<DetalleDesembolsoVista d={d} c={contexto("dcardenas", "MV-004812")} />);
    expect((screen.getByRole("button", { name: "Aprobar 2 de 2" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Ya diste la primera aprobación. La segunda la da otra persona.")).toBeTruthy();
  });
});

describe("A7 · devoluciones", () => {
  it("después de dar la primera aprobación, Camila no puede dar la segunda ni retener", async () => {
    const t = await token("crios");
    valor(await repo.aprobarDevolucion(t, "MV-004819", { codigo: "cobro_duplicado", detalle: "Cobro duplicado confirmado con la pasarela." }));
    const d = valor(await repo.detalleDevolucion(t, "MV-004819"));
    const { container } = render(<DetalleDevolucionVista d={d} c={contexto("crios", "MV-004819", "devoluciones")} />);
    expect(container.textContent).toContain("Aprobación 1 de 2");
    expect(container.textContent).toContain("Camila Ríos aprobó");
    expect(screen.getByText("Ya diste la primera aprobación. La segunda la da otra persona.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aprobar 2 de 2" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("link", { name: "Retener" })).toBeNull();
  });
});

describe("A7 · conciliación y derechos", () => {
  it("RF-00151: «Conciliar» bloqueado y acciones por partida", async () => {
    const d = valor(await repo.detalleConciliacion(await token("crios"), "RF-00151"));
    render(<DetalleConciliacionVista d={d} c={contexto("crios", "RF-00151", "conciliacion")} hrefExportar="/finanzas/partidas?rifa=RF-00151" />);
    expect((screen.getByRole("button", { name: "Conciliar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Faltan 2 partidas por resolver.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Anular el boleto" }).getAttribute("href")).toContain("partida=MV-004803");
    expect(screen.getByRole("link", { name: "Exportar partidas" }).getAttribute("href")).toBe("/finanzas/partidas?rifa=RF-00151");
    expect(screen.getAllByText("+ $ 150.000").length).toBeGreaterThan(0);
  });

  it("Operaciones no ve las acciones de las partidas que su rol no hace", async () => {
    const d = valor(await repo.detalleConciliacion(await token("agomez"), "RF-00151"));
    render(<DetalleConciliacionVista d={d} c={contexto("agomez", "RF-00151", "conciliacion")} hrefExportar="/x" />);
    expect(screen.queryByRole("link", { name: "Anular el boleto" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Marcar como explicada" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Conciliar" })).toBeNull();
  });

  it("RF-00158: «Pedir el saldo» y «Verificar» bloqueado con lo que falta", async () => {
    const d = valor(await repo.detalleDerechos(await token("crios"), "RF-00158"));
    render(<DetalleDerechosVista d={d} c={contexto("crios", "RF-00158", "derechos")} />);
    expect(screen.getByRole("link", { name: "Pedir el saldo" }).getAttribute("href")).toContain("accion=pedir-saldo");
    expect((screen.getByRole("button", { name: "Verificar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Faltan $ 50.000 para poder verificar.")).toBeTruthy();
    expect(screen.getByText("Sin el pago completo la rifa no se radica")).toBeTruthy();
  });
});
