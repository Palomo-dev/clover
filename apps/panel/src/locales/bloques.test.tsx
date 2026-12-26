// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Persona } from "@/datos/tipos/comun";
import { BloqueDobleAprobacion, BotonBloqueado, Etiqueta, Historial, Sugerencia } from "./bloques";
import { CampoMotivo } from "./CampoMotivo";

afterEach(cleanup);

const equipo: Persona[] = [
  { clave: "vortiz", nombre: "Valentina Ortiz", iniciales: "VO", rol: "cumplimiento", rolTexto: "Cumplimiento" },
  { clave: "dcardenas", nombre: "Daniel Cárdenas", iniciales: "DC", rol: "superadministrador", rolTexto: "Superadministrador" },
];

describe("bloques del panel", () => {
  it("la sugerencia del asistente dice que decide una persona", () => {
    render(<Sugerencia sugerencia={{ accion: "Devolver al rifador", motivo: "El premio es el 38,3 %.", confianza: 88 }} />);
    expect(screen.getByRole("note", { name: "Sugerencia del asistente" })).toBeTruthy();
    expect(screen.getByText(/confianza 88 %/)).toBeTruthy();
    expect(screen.getByText(/Decide una persona\./)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("la doble aprobación muestra quién falta", () => {
    render(
      <BloqueDobleAprobacion
        equipo={equipo}
        doble={{
          accion: "reabrir_rifa",
          motivo: { codigo: "error", detalle: "Documento válido rechazado por error." },
          primera: { quien: "vortiz", cuando: "2026-12-04T09:30:00-05:00" },
        }}
      />,
    );
    expect(screen.getByText(/Valentina Ortiz/)).toBeTruthy();
    expect(screen.getByText(/04\/12 09:30/)).toBeTruthy();
    expect(screen.getByText("Falta la segunda aprobación")).toBeTruthy();
  });

  it("el botón bloqueado está deshabilitado y enlaza su razón", () => {
    render(<BotonBloqueado id="confirmar" texto="Confirmar el resultado" razon="Aprobaste esta rifa." />);
    const boton = screen.getByRole("button", { name: /Confirmar el resultado/ }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    expect(boton.getAttribute("aria-describedby")).toBe("confirmar-razon");
    expect(document.getElementById("confirmar-razon")?.textContent).toContain("Aprobaste esta rifa.");
  });

  it("las etiquetas de alerta llevan palabra, no solo color", () => {
    render(<Etiqueta etiqueta={{ texto: "Riesgo alto", tono: "alerta" }} />);
    expect(screen.getByText("Riesgo alto").className).toContain("cl-etiqueta--alerta");
  });

  it("el historial lista fecha, persona y acción", () => {
    render(
      <Historial
        equipo={equipo}
        hrefBitacora="/bitacora?rifa=RF-00160"
        eventos={[{ cuando: "2026-12-04T09:30:00-05:00", actor: { tipo: "persona", clave: "vortiz" }, accion: "Pidió reabrir la rifa" }]}
      />,
    );
    const fila = screen.getByRole("listitem");
    expect(fila.textContent).toContain("04/12 09:30");
    expect(fila.textContent).toContain("Valentina Ortiz pidió reabrir la rifa");
    expect(screen.getByRole("link", { name: "Ver todo en la bitácora" }).getAttribute("href")).toBe("/bitacora?rifa=RF-00160");
  });

  it("el campo de motivo es obligatorio y muestra el error enlazado", () => {
    render(<CampoMotivo id="m" opciones={[{ codigo: "a", texto: "Opción A" }]} error="Escribe el motivo con al menos 10 caracteres." />);
    const lista = screen.getByLabelText("Motivo (obligatorio)") as HTMLSelectElement;
    const texto = screen.getByLabelText(/^Explícalo/) as HTMLTextAreaElement;
    expect(lista.required).toBe(true);
    expect(texto.required).toBe(true);
    expect(texto.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("al menos 10");
  });
});
