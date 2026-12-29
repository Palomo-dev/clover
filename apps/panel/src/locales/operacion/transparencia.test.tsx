// @vitest-environment jsdom
/**
 * TA1 en pantalla: en ninguno de los momentos hay un botón o enlace que pida, repita o elija
 * un número; la pregunta abierta de TA1e se ve como pregunta y su opción no se puede elegir.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/acciones/operacion", () => {
  const nada = vi.fn(async () => ({}));
  return { armarSorteo: nada, aprobarArmado: nada, detenerSorteo: nada, firmarActa: nada, proponerFalla: nada, aprobarFalla: nada };
});

import { crearRepositorioEjemplo } from "@/datos/ejemplo";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "@/datos/ejemplo/equipo";
import type { ClavePersona, IdRifa } from "@/datos/tipos/comun";
import { ConducirSorteo } from "./ConducirSorteo";

afterEach(cleanup);

async function vista(clave: ClavePersona, id: IdRifa) {
  const repo = crearRepositorioEjemplo("ensayo");
  const p1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!p1.ok) throw new Error(p1.mensaje);
  const p2 = await repo.verificarCodigo(p1.valor.intento, CODIGO_ENSAYO);
  if (!p2.ok) throw new Error(p2.mensaje);
  const d = await repo.detalleSorteoAleatorio(p2.valor.token, id);
  if (!d) throw new Error(`sin detalle ${id}`);
  const equipo = await repo.equipo();
  const roles = Object.fromEntries(equipo.map((x) => [x.clave, x.rol]));
  return { d, roles, ahora: (await repo.sesion(p2.valor.token))?.ahora ?? "" };
}

const PIDE_NUMERO = /(pedir|repetir|elegir|generar|sortear|otro|nuevo|reenviar).*(n[úu]mero|solicitud)/i;

describe("TA1 · ningún botón de número", () => {
  const casos: [ClavePersona, IdRifa, string][] = [
    ["agomez", "RF-00231", "armar (persona 1)"],
    ["vortiz", "RF-00231", "armado 1 de 2 (persona 2)"],
    ["vortiz", "RF-00232", "resultado y acta"],
    ["agomez", "RF-00233", "esperando el número"],
    ["agomez", "RF-00234", "falla sin respuesta"],
  ];
  for (const [quien, id, nombre] of casos) {
    it(`${nombre}: ningún control pide, repite ni elige un número`, async () => {
      const { d, roles, ahora } = await vista(quien, id);
      render(<ConducirSorteo d={d} ahora={ahora} persona={{ clave: quien, rol: roles[quien] ?? "" }} ruta={`/sorteos?id=${id}`} roles={roles} />);
      const controles = [...screen.queryAllByRole("button"), ...screen.queryAllByRole("link"), ...screen.queryAllByRole("radio")].filter(
        (c) => !(c as HTMLInputElement).disabled,
      );
      for (const c of controles) {
        const nombreControl = `${c.textContent ?? ""} ${c.getAttribute("aria-label") ?? ""} ${(c as HTMLInputElement).value ?? ""}`;
        expect(nombreControl).not.toMatch(PIDE_NUMERO);
      }
    });
  }

  it("TA1e muestra reenviar como pregunta abierta, sin poder elegirla", async () => {
    const { d, roles, ahora } = await vista("agomez", "RF-00234");
    render(<ConducirSorteo d={d} ahora={ahora} persona={{ clave: "agomez", rol: "operaciones" }} ruta="/sorteos?id=RF-00234" roles={roles} />);
    expect(screen.getByText(/falta que la autoridad diga si se permite/)).toBeTruthy();
    const reenviar = screen.getByRole("radio", { name: /Reenviar la misma solicitud/ }) as HTMLInputElement;
    expect(reenviar.disabled).toBe(true);
    expect(screen.getByRole("radio", { name: /Seguir esperando/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Proponer y pedir la segunda firma" })).toBeTruthy();
  });

  it("TA1a: quien armó ve «Esperando a la persona 2» deshabilitado", async () => {
    const { d, roles, ahora } = await vista("agomez", "RF-00231");
    render(<ConducirSorteo d={d} ahora={ahora} persona={{ clave: "agomez", rol: "operaciones" }} ruta="/sorteos?id=RF-00231" roles={roles} />);
    const b = screen.getByRole("button", { name: "Esperando a la persona 2" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(screen.getByText("Nadie pide el número a mano")).toBeTruthy();
  });
});
