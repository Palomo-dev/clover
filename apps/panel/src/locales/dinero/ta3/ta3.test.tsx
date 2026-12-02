// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ClavePersona, Persona, Resultado } from "@/datos/tipos/comun";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import { TablaLotes, textoResumen } from "./cola";
import { DetalleLoteVista, horaSegundos, raizEnGrupos, textoBoletosPorRifa } from "./detalle";

afterEach(cleanup);

type Repo = ReturnType<typeof crearRepositorioEjemplo>;
let repo: Repo;
let equipo: Persona[];

async function token(clave: ClavePersona): Promise<string> {
  const i = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!i.ok) throw new Error(i.mensaje);
  const v = await repo.verificarCodigo(i.valor.intento, CODIGO_ENSAYO);
  if (!v.ok) throw new Error(v.mensaje);
  return v.valor.token;
}
function valor<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(`${r.error}: ${r.mensaje}`);
  return r.valor;
}

beforeAll(async () => {
  repo = crearRepositorioEjemplo("ensayo");
  equipo = await repo.equipo();
});

describe("TA3 · cola de sellado", () => {
  it("una sola ancla: la columna es «Bitcoin (OpenTimestamps)» y no hay «Ancla rápida»", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "lotes" }));
    expect(textoResumen(cola, "lotes")).toBe("Hoy 3.412 sellados · 1.290 en camino · 4 con falla");
    const { container } = render(<TablaLotes filas={cola.filas.elementos} pestana="lotes" ancla={cola.ancla} elegido="L-0951" href={(x) => `/sellado?id=${x}`} />);
    expect(screen.getByRole("columnheader", { name: "Bitcoin (OpenTimestamps)" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/rápida/i);
    expect(container.querySelector('tr[aria-selected="true"]')?.textContent).toContain("L-0951");
  });

  it("con falla: columnas Lote · Boletos · Error · Intentos · Próximo y el resumen del lote", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "falla" }));
    expect(textoResumen(cola, "falla")).toBe("1 lote con falla · 4 boletos");
    render(<TablaLotes filas={cola.filas.elementos} pestana="falla" ancla={cola.ancla} href={(x) => `/sellado?id=${x}`} />);
    expect(screen.getAllByRole("columnheader").map((x) => x.textContent)).toEqual(["Lote", "Boletos", "Error", "Intentos", "Próximo"]);
    expect(screen.getByText("3 de 6")).toBeTruthy();
  });
});

describe("TA3 · detalle de un lote", () => {
  const ctx = (yo: ClavePersona, id: string) => ({ yo, equipo, p: { id } });

  it("L-0951: raíz en 8 grupos, pasos de OpenTimestamps y boletos ya válidos", async () => {
    const d = valor(await repo.detalleLote(await token("vortiz"), "L-0951"));
    expect(raizEnGrupos(d.raiz).split(" ")).toHaveLength(8);
    const { container } = render(<DetalleLoteVista d={d} c={ctx("vortiz", "L-0951")} />);
    expect(screen.getByText("Esperando el bloque de Bitcoin")).toBeTruthy();
    expect(screen.getByText("412 de 412")).toBeTruthy();
    expect(container.textContent).not.toMatch(/rápida/i);
    // No hay falla: no se ofrece reintentar.
    expect(screen.queryByRole("link", { name: "Reintentar ahora" })).toBeNull();
  });

  it("L-0953 con falla: intentos, espera y aviso salen del dato; vortiz ve las dos acciones", async () => {
    const d = valor(await repo.detalleLote(await token("vortiz"), "L-0953"));
    const { container } = render(<DetalleLoteVista d={d} c={ctx("vortiz", "L-0953")} />);
    expect(textoBoletosPorRifa(d)).toBe("Moto Yamaha MT-03 2027 · 0611, 0612 · iPhone 17 Pro · 0007, 0052");
    expect(screen.getByText("Los 4 boletos son válidos")).toBeTruthy();
    expect(screen.getByText(`${d.esperaMinutos.join(", ")} min`)).toBeTruthy();
    expect(screen.getByText(`Si pasan ${d.avisoHoras} horas`)).toBeTruthy();
    expect(screen.getByText("Bitcoin (OpenTimestamps)")).toBeTruthy();
    expect(container.querySelectorAll(".px-ta3-tabla-mini tbody tr")).toHaveLength(3);
    expect(screen.getByRole("link", { name: "Reintentar ahora" }).getAttribute("href")).toContain("accion=reintentar");
    expect(screen.getByRole("link", { name: "Marcar para revisión" }).getAttribute("href")).toContain("accion=revision");
  });

  it("crios y agomez solo ven: sin barra de acciones", async () => {
    for (const quien of ["crios", "agomez"] as const) {
      const d = valor(await repo.detalleLote(await token(quien), "L-0953"));
      const { container } = render(<DetalleLoteVista d={d} c={ctx(quien, "L-0953")} />);
      expect(container.querySelector(".cl-acciones")).toBeNull();
      cleanup();
    }
  });

  it("sin la acción del servidor, el botón no se muestra", async () => {
    const d = valor(await repo.detalleLote(await token("vortiz"), "L-0953"));
    render(<DetalleLoteVista d={d} c={ctx("vortiz", "L-0953")} servidor={{ reintentar: false, marcarRevision: true }} />);
    expect(screen.queryByRole("link", { name: "Reintentar ahora" })).toBeNull();
    expect(screen.getByRole("link", { name: "Marcar para revisión" })).toBeTruthy();
  });

  it("la hora de los pasos lleva segundos (hora de Bogotá)", () => {
    expect(horaSegundos("2026-12-04T09:50:02-05:00")).toBe("09:50:02");
  });
});
