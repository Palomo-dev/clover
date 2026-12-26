// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ClavePersona, Persona, Resultado } from "@/datos/tipos/comun";
import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import { estadoDeFila, ListaLotes, MarcaFalla, textoResumen } from "./cola";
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
  it("cada fila dice su franja, sus boletos y en qué va; una sola ancla y nunca «rápida»", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "lotes", porPagina: 8 }));
    expect(textoResumen(cola)).toBe("Hoy: 3.412 boletos sellados · 1.290 en camino · 4 con falla");
    const { container } = render(<ListaLotes cola={cola} pestana="lotes" elegido="L-0951" p={{}} />);
    expect(container.textContent).not.toMatch(/rápida/i);
    const fila = screen.getByRole("link", { name: /L-0951/ });
    expect(fila.textContent).toContain("09:45 a 09:50 · 412 boletos");
    expect(fila.textContent).toContain("EsperandoBitcoin");
    expect(fila.getAttribute("href")).toContain("id=L-0951");
    expect(container.querySelector(".is-elegida")?.textContent).toContain("L-0951");
    expect(screen.getByRole("link", { name: /L-0950/ }).textContent).toContain("SelladoBloque 979.022");
  });

  it("con falla: el intento va en la fila y la marca lo cuenta junto al título", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "falla" }));
    render(<ListaLotes cola={cola} pestana="falla" p={{ pestana: "falla" }} />);
    expect(screen.getByRole("link", { name: /L-0953/ }).textContent).toContain("FallaIntento 3 de 6");
    cleanup();
    const { container } = render(<MarcaFalla n={1} />);
    expect(container.textContent).toBe("1 lote con falla");
    cleanup();
    expect(render(<MarcaFalla n={0} />).container.textContent).toBe("");
  });

  it("un lote marcado para revisión lo dice en su fila", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "falla" }));
    const l = cola.filas.elementos[0];
    if (!l) throw new Error("sin lotes");
    expect(estadoDeFila({ ...l, enRevision: true }).detalle).toBe("Intento 3 de 6 · En revisión");
  });

  it("una búsqueda sin resultados ofrece quitarla", async () => {
    const cola = valor(await repo.colaSellado(await token("vortiz"), { pestana: "lotes", busqueda: "zzz" }));
    render(<ListaLotes cola={cola} pestana="lotes" p={{ q: "zzz" }} />);
    expect(screen.getByText("Ningún lote coincide con «zzz».")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Quitar la búsqueda" }).getAttribute("href")).toBe("/sellado");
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
    expect(textoBoletosPorRifa(d)).toBe("0611 y 0612 de Moto Yamaha MT-03 2027, 0007 y 0052 de iPhone 17 Pro");
    expect(screen.getByText("Los 4 boletos son válidos.")).toBeTruthy();
    expect(screen.getByText(`${d.esperaMinutos.slice(0, -1).join(", ")} y ${d.esperaMinutos.at(-1)} min`)).toBeTruthy();
    expect(screen.getByText(`Si pasan ${d.avisoHoras} horas`)).toBeTruthy();
    expect(screen.getByText("Bitcoin (OpenTimestamps)")).toBeTruthy();
    expect(container.querySelectorAll("table tbody tr")).toHaveLength(3);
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
