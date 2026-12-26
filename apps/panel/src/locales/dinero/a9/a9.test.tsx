// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FilaCaso } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

vi.mock("@/acciones/dinero", () => ({}));

import { lineaCaso, situacion } from "./ColaReclamos";
import { DecisionAlerta, opcionesDecision } from "./DecisionAlerta";
import { DecisionBloqueo } from "./DecisionBloqueo";
import { DialogoReasignar } from "./DialogoReasignar";
import { IngresoBloqueado } from "./DetalleCaso";
import { leerHallazgos } from "./hallazgos";
import { resultadoCorto } from "./util";
import { opcionesResolucion, ResolucionSoporte, type DatosResolucion } from "./ResolucionSoporte";

afterEach(cleanup);

const nada = async () => ({});

const SOPORTE: DatosResolucion = {
  id: "CS-0418",
  persona: "Juan Carlos Pineda",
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
  it("la línea 2 dice quién: la persona, las dos cuentas o quien escribió lo bloqueado", () => {
    expect(lineaCaso(caso({}))).toBe("CS-0428 · Electro Antioquia");
    expect(lineaCaso(caso({ tipo: "soporte", participantes: [{ usuario: { id: "US-100552", alias: "juanca88", nombre: "Juan Carlos Pineda" } }] }))).toBe("CS-0428 · Juan Carlos Pineda");
    expect(lineaCaso(caso({ tipo: "alerta", participantes: [{ usuario: { id: "US-100877", alias: "karen.h" } }, { usuario: { id: "US-104512", alias: "k.hoyos22" } }] })))
      .toBe("CS-0428 · karen.h y k.hoyos22");
  });

  it("una alerta de ingreso bloqueado lleva canal y motivo en la línea 2", () => {
    const f = caso({ id: "CS-0429", tipo: "alerta", clase: "ingreso_bloqueado", asunto: "Ingreso bloqueado", participantes: [] });
    expect(lineaCaso(f, { canal: "panel", motivo: "Contraseñas fallidas" })).toBe("CS-0429 · Panel · Contraseñas fallidas");
    expect(lineaCaso(f)).toBe("CS-0429");
  });
});

describe("A9 · lo que dice cada fila", () => {
  it("quién lo tiene, dónde está o su riesgo", () => {
    const s = (x: Partial<FilaCaso>) => situacion(caso({ tipo: "soporte", ...x }), "agomez", { jtorres: "Julián Torres" });
    expect([s({}), s({ responsable: "agomez" }), s({ responsable: "jtorres" }), s({ estado: "esperando_finanzas" }), s({ tipo: "alerta", riesgo: "alto" })])
      .toEqual(["Sin asignar", "Tuyo", "Julián Torres", "En Finanzas", "Riesgo alto"]);
  });

  it("cómo terminó un caso cerrado, en corto", () => {
    expect(["Resuelto con información", "Alerta descartada", "Bloqueo levantado", "Cuenta bloqueada: k.hoyos22", "Boleto N.º 0093 emitido", "Cerrado sin acción"].map(resultadoCorto))
      .toEqual(["Con información", "Descartada", "Levantado", "Cuenta bloqueada", "Boleto emitido", "Sin acción"]);
  });
});

describe("A9 · lo que encontramos", () => {
  const pago = { movimiento: "MV-004801", valor: 150_000, aprobado: "2026-12-03T21:14:00-05:00" } as const;
  const hallazgos = [
    { etiqueta: "Pago", valor: "MV-004801" },
    { etiqueta: "Valor", valor: "$ 150.000" },
    { etiqueta: "Aprobado por la pasarela", valor: "03/12/2026 21:14" },
    { etiqueta: "Reserva", valor: "N.º 0093 · de 21:03 a 21:13 (10 minutos)" },
    { etiqueta: "Boleto N.º 0093", valor: "Sigue libre" },
    { etiqueta: "Conciliación", valor: "Partida abierta", enlace: { texto: "Ver en Finanzas", ruta: "/finanzas" } },
  ];

  it("lee el pago, la reserva y el boleto como reglas, y deja el resto como dato", () => {
    const r = leerHallazgos({ pago, hallazgos, boleto: { rifa: "RF-00151", numero: 93, libre: true, alternativas: [] } });
    expect(r.reglas.map((x) => [x.texto, x.dice])).toEqual([["El pago llegó", "Aprobado"], ["La reserva venció un minuto antes", "Vencida"], ["El boleto 0093 sigue libre", "Libre"]]);
    expect(r.datos.map((x) => x.etiqueta)).toEqual(["Conciliación"]);
    expect(r.enlace?.ruta).toBe("/finanzas");
  });

  it("si no reconoce nada, muestra todo tal cual", () => {
    const r = leerHallazgos({ hallazgos: [{ etiqueta: "Reserva", valor: "Sin reserva" }] });
    expect(r.reglas).toEqual([]);
    expect(r.datos).toHaveLength(1);
  });
});

beforeAll(() => {
  // jsdom no abre <dialog>.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});

describe("A9 · ingreso bloqueado (A-07)", () => {
  it("dice dónde, por qué, cuántos intentos y cuándo", () => {
    render(<IngresoBloqueado d={{ ingreso: { canal: "app", motivo: "Códigos de ingreso fallidos", intentos: 3, cuando: "2026-12-02T23:47:00-05:00" } }} />);
    const dato = (dt: string) => screen.getByText(dt).nextElementSibling?.textContent;
    expect(screen.getByRole("heading", { name: "Qué pasó" })).toBeTruthy();
    expect(["Dónde", "Motivo", "Intentos", "Cuándo"].map(dato)).toEqual(["App", "Códigos de ingreso fallidos", "3", "02/12/2026 23:47"]);
  });
});

describe("A9 · reasignar", () => {
  it("el botón dice a quién se le pasa y envía su clave", () => {
    render(
      <DialogoReasignar
        id="CS-0418" que="este caso" abierto hrefCerrar="/reclamos" accion={nada}
        personas={[{ clave: "jtorres", nombre: "Julián Torres", rol: "Operaciones", enCola: 2 }, { clave: "vortiz", nombre: "Valentina Ortiz", rol: "Cumplimiento", enCola: 0 }]}
      />,
    );
    expect(screen.getByText("Pasar a Julián")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Valentina Ortiz/, hidden: true }));
    expect(screen.getByText("Pasar a Valentina")).toBeTruthy();
    expect((document.querySelector("input[name=a]:checked") as HTMLInputElement).value).toBe("vortiz");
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
        escalar="/reclamos?id=CS-0418&accion=escalar"
        resolverCaso={nada}
      />,
    );
    const emitir = screen.getByRole("radio", { name: /Emitir el boleto 0093 a su nombre/ }) as HTMLInputElement;
    expect(emitir.checked).toBe(true);
    expect(screen.getByRole("link", { name: "Resolver el caso" }).getAttribute("href")).toBe("/reclamos?id=CS-0418&accion=resolver");
    fireEvent.click(screen.getByRole("radio", { name: /Cerrar sin acción/ }));
    expect(screen.getByRole("link", { name: "Resolver el caso" }).getAttribute("href")).toBe("/reclamos?id=CS-0418&accion=cerrar-sin-accion");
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
    expect(screen.getByText(/ya no está libre/).textContent).toContain("Elige otro número o devuelve el dinero.");
    expect((screen.getByRole("radio", { name: /Emitir otro boleto libre/ }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("combobox", { name: "Boleto libre" }) as HTMLSelectElement).value).toBe("95");
  });
});

describe("A9 · decisión de una alerta", () => {
  const cuentas = [
    { id: "US-100877", alias: "karen.h" },
    { id: "US-104512", alias: "k.hoyos22" },
  ];

  it("ofrece primero la sugerida, luego las dos y descartar; sin sugerencia, cada una por aparte", () => {
    const o = opcionesDecision(cuentas, { decision: "bloquear_una", cuenta: "US-104512" });
    expect(o.map((x) => x.valor)).toEqual(["una:US-104512", "todas", "descartar"]);
    expect(opcionesDecision(cuentas).map((x) => x.valor)).toEqual(["todas", "una:US-100877", "una:US-104512", "descartar"]);
  });

  it("al elegir «Descartar» cambia el enlace del botón y no se pausa la entrega", () => {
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
    expect((screen.getByRole("checkbox", { name: "Además, pausar la entrega de la RF-00153" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("link", { name: "Aplicar la decisión" }).getAttribute("href")).toBe("/b");
    fireEvent.click(screen.getByRole("radio", { name: /Descartar la alerta/ }));
    expect(screen.getByRole("link", { name: "Aplicar la decisión" }).getAttribute("href")).toBe("/d");
    expect((screen.getByRole("checkbox", { name: "Además, pausar la entrega de la RF-00153" }) as HTMLInputElement).disabled).toBe(true);
  });
});

describe("A9 · motivos de cada diálogo", () => {
  const abrir = (accion: string) =>
    render(
      <DecisionAlerta
        id="CS-0423" cuentas={[{ id: "US-104512", alias: "k.hoyos22" }]} entregaPausable="RF-00153" pausarSugerido antes={null} despues={null}
        accion={accion} hrefCerrar="/reclamos" hrefs={{ bloquear: "/b", descartar: "/d" }} decidirAlerta={nada}
      />,
    );

  it("bloquear pide su motivo y dice que también pausa la entrega", () => {
    abrir("bloquear");
    expect(screen.getByText("¿Bloquear la cuenta k.hoyos22?")).toBeTruthy();
    expect(screen.getByText("Cuentas duplicadas con el mismo documento")).toBeTruthy();
    expect(screen.getByText(/También queda en pausa/).textContent).toContain("RF-00153");
    expect((document.querySelector("input[name=pausar]") as HTMLInputElement).value).toBe("on");
  });

  it("descartar pide otro motivo", () => {
    abrir("descartar");
    expect(screen.getByText("Falso positivo: compra legítima verificada")).toBeTruthy();
    expect(document.querySelector("input[name=pausar]")).toBeNull();
  });

  it("si el boleto ya no está libre, el diálogo lo dice y emite el que se eligió", () => {
    render(
      <ResolucionSoporte
        datos={{ ...SOPORTE, boleto: { numero: 93, libre: false, alternativas: [95, 97] } }}
        antes={null} despues={null} accion="resolver" hrefCerrar="/reclamos" hrefs={{ resolver: "/r", cerrarSinAccion: "/c" }} resolverCaso={nada}
      />,
    );
    expect(screen.getByText("El boleto 0093 ya no está libre")).toBeTruthy();
    expect((document.querySelector("input[name=boleto]") as HTMLInputElement).value).toBe("95");
  });
});

describe("A9 · bloqueo en un chat", () => {
  it("mantener y levantar se excluyen, y levantar lleva al diálogo con motivo", () => {
    render(
      <DecisionBloqueo
        id="CS-0428"
        dato="enlace_pago"
        destinatario={{ nombre: "Juan Carlos Pineda", papel: "ganador" }}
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
    expect((screen.getByLabelText("Mensaje para Juan Carlos Pineda") as HTMLTextAreaElement).value).toBe("Hola, juanca88.");
    fireEvent.click(levantar);
    expect([mantener.checked, levantar.checked]).toEqual([false, true]);
    expect(screen.getByRole("link", { name: "Resolver" }).getAttribute("href")).toBe("/l");
  });
});
