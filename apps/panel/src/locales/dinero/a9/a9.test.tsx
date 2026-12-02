// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FilaCaso } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { lineaCaso } from "./ColaReclamos";
import { DecisionAlerta, opcionesDecision } from "./DecisionAlerta";
import { DecisionBloqueo } from "./DecisionBloqueo";
import { opcionesResolucion, ResolucionSoporte, type DatosResolucion } from "./ResolucionSoporte";

afterEach(cleanup);

const nada = async () => ({});

const SOPORTE: DatosResolucion = {
  id: "CS-0418",
  alias: "juanca88",
  rifa: { id: "RF-00151", nombre: "iPhone 17 Pro" },
  boleto: { numero: 93, libre: true, alternativas: [95, 97] },
  pago: { valor: 150_000 },
  disponibles: ["emitir_boleto", "devolver", "responder", "cerrar_sin_accion"],
  sugerida: "emitir_boleto",
  respuesta: "Hola, juanca88.",
};

const caso = (x: Partial<FilaCaso>): FilaCaso => ({
  id: "CS-0428", tipo: "bloqueo", asunto: "Enlace de pago bloqueado", estado: "abierto",
  participantes: [
    { usuario: { id: "US-101203", alias: "Electro Antioquia S.A.S." }, papel: "rifador" },
    { usuario: { id: "US-100552", alias: "juanca88" }, papel: "ganador" },
  ],
  recibido: "2026-12-03T19:52:00-05:00", vence: "2026-12-05T19:52:00-05:00", origen: "regla",
  ...x,
});

describe("A9 · cola", () => {
  it("la línea 2 junta id, participantes y rifa", () => {
    expect(lineaCaso(caso({}))).toBe("CS-0428 · Electro Antioquia S.A.S. → juanca88");
    expect(lineaCaso(caso({ tipo: "alerta", participantes: [{ usuario: { id: "US-100877", alias: "karen.h" } }, { usuario: { id: "US-104512", alias: "k.hoyos22" } }] })))
      .toBe("CS-0428 · karen.h y k.hoyos22");
  });

  it("una alerta de ingreso bloqueado lleva canal y motivo en la línea 2", () => {
    const f = caso({ id: "CS-0429", tipo: "alerta", clase: "ingreso_bloqueado", asunto: "Ingreso bloqueado", participantes: [] });
    expect(lineaCaso(f, { canal: "panel", motivo: "Contraseñas fallidas" })).toBe("CS-0429 · Panel · Contraseñas fallidas");
    expect(lineaCaso(f)).toBe("CS-0429");
  });
});

describe("A9 · resolución de soporte", () => {
  it("muestra emitir, devolver y cerrar sin acción; «Responder y cerrar» solo para casos de información", () => {
    expect(opcionesResolucion(SOPORTE).map((o) => o.codigo)).toEqual(["emitir_boleto", "devolver", "cerrar_sin_accion"]);
    expect(opcionesResolucion({ ...SOPORTE, boleto: undefined, pago: undefined, disponibles: ["responder", "cerrar_sin_accion"], sugerida: "responder" }).map((o) => o.codigo))
      .toEqual(["responder", "cerrar_sin_accion"]);
  });

  it("sin permiso para resolver no hay opciones", () => {
    expect(opcionesResolucion({ ...SOPORTE, disponibles: [] })).toEqual([]);
  });

  it("lo sugerido llega elegido y al cambiar a «Cerrar sin acción» el botón abre ese diálogo", () => {
    render(
      <ResolucionSoporte
        datos={SOPORTE}
        antes={null}
        despues={null}
        hrefCerrar="/reclamos?id=CS-0418"
        hrefs={{ resolver: "/reclamos?id=CS-0418&accion=resolver", cerrarSinAccion: "/reclamos?id=CS-0418&accion=cerrar-sin-accion" }}
        escalar={{ href: "/reclamos?id=CS-0418&accion=escalar", texto: "Escalar a Finanzas" }}
        resolverCaso={nada}
      />,
    );
    const emitir = screen.getByRole("radio", { name: /Emitir el boleto N\.º 0093/ }) as HTMLInputElement;
    expect(emitir.checked).toBe(true);
    expect(screen.getByText(/Resolución elegida/).textContent).toBe("Resolución elegida: emitir el boleto N.º 0093.");
    fireEvent.click(screen.getByRole("radio", { name: /Cerrar sin acción/ }));
    expect(screen.getByRole("link", { name: "Resolver caso" }).getAttribute("href")).toBe("/reclamos?id=CS-0418&accion=cerrar-sin-accion");
    expect(screen.getByRole("link", { name: "Escalar a Finanzas" })).toBeTruthy();
  });

  it("si el boleto ya no está libre, avisa y ofrece otro número libre", () => {
    render(
      <ResolucionSoporte
        datos={{ ...SOPORTE, boleto: { numero: 93, libre: false, alternativas: [95, 97] }, disponibles: ["devolver", "cerrar_sin_accion"] }}
        antes={null}
        despues={null}
        hrefCerrar="/reclamos"
        hrefs={{ resolver: "/r", cerrarSinAccion: "/c" }}
        resolverCaso={nada}
      />,
    );
    expect(screen.getByText(/ya no está libre/).textContent).toContain("Elige otro número libre o devuelve el dinero.");
    expect((screen.getByRole("radio", { name: /Emitir otro boleto libre/ }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("combobox", { name: "Boleto libre" }) as HTMLSelectElement).value).toBe("95");
  });
});

describe("A9 · decisión de una alerta", () => {
  const cuentas = [
    { id: "US-100877", alias: "karen.h" },
    { id: "US-104512", alias: "k.hoyos22" },
  ];

  it("ofrece bloquear las dos, solo la sugerida o descartar", () => {
    const o = opcionesDecision(cuentas, { decision: "bloquear_una", cuenta: "US-104512" });
    expect(o.map((x) => x.valor)).toEqual(["todas", "una:US-104512", "descartar"]);
  });

  it("al elegir «Descartar» cambia la lista de motivos y el enlace del botón", () => {
    render(
      <DecisionAlerta
        id="CS-0423"
        cuentas={cuentas}
        sugerida={{ decision: "bloquear_una", cuenta: "US-104512" }}
        entregaPausable="RF-00153"
        pausarSugerido
        antes={null}
        despues={null}
        hrefCerrar="/reclamos"
        hrefs={{ bloquear: "/b", descartar: "/d" }}
        decidirAlerta={nada}
      />,
    );
    expect((screen.getByRole("radio", { name: "Bloquear solo k.hoyos22" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Además, pausar la entrega de RF-00153" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByLabelText("Motivo del bloqueo (obligatorio)")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Descartar la alerta/ }));
    expect(screen.getByLabelText("Motivo para descartar (obligatorio)")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Aplicar decisión" }).getAttribute("href")).toBe("/d");
    expect((screen.getByRole("checkbox", { name: "Además, pausar la entrega de RF-00153" }) as HTMLInputElement).disabled).toBe(true);
  });
});

describe("A9 · bloqueo en un chat", () => {
  it("mantener y levantar se excluyen, y levantar lleva al diálogo con motivo", () => {
    render(
      <DecisionBloqueo
        id="CS-0428"
        dato="enlace_pago"
        destinatario="juanca88"
        rifa="RF-00150"
        mensajeSugerido="Hola, juanca88."
        bloqueoVigente
        antes={null}
        despues={null}
        hrefCerrar="/reclamos"
        hrefs={{ resolver: "/r", levantar: "/l" }}
        resolverBloqueoChat={nada}
      />,
    );
    const mantener = screen.getByRole("checkbox", { name: "Mantener el bloqueo" }) as HTMLInputElement;
    const levantar = screen.getByRole("checkbox", { name: /Levantar el bloqueo/ }) as HTMLInputElement;
    expect([mantener.checked, levantar.checked]).toEqual([true, false]);
    expect((screen.getByLabelText("Mensaje para juanca88") as HTMLTextAreaElement).value).toBe("Hola, juanca88.");
    fireEvent.click(levantar);
    expect([mantener.checked, levantar.checked]).toEqual([false, true]);
    expect(screen.getByRole("link", { name: "Resolver bloqueo" }).getAttribute("href")).toBe("/l");
  });
});
