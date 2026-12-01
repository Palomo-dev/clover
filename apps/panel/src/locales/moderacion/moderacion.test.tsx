// @vitest-environment jsdom
/**
 * Pruebas de componentes de A13–A16: selector de sanción, dato enmascarado, hilo
 * con mensajes anteriores plegados, sugerencia sin botones de decidir y chequeos.
 */
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Hilo } from "@/datos/tipos/moderacion";
import { botonSancion, efectoSancion, finSuspension, SelectorSancion, type SancionElegida } from "./formularios";
import { DatoEnmascarado, EtiquetaRiesgo, Fragmentos, HiloChat, ListaChequeos, SugerenciaG3, conMono } from "./piezas";
import { mmss, textoPedido } from "./textos";

afterEach(cleanup);

const AHORA = "2026-12-04T10:42:00-05:00";

function ConSelector({ inicial, conNinguna = false }: { inicial: SancionElegida; conNinguna?: boolean }) {
  const [s, setS] = useState(inicial);
  return (
    <>
      <SelectorSancion valor={s} alCambiar={setS} ahora={AHORA} conNinguna={conNinguna} />
      <p data-testid="efecto">{efectoSancion(s, "juanca88", AHORA, 3)}</p>
      <button type="submit">{botonSancion(s, conNinguna)}</button>
    </>
  );
}

describe("selector de sanción (A14)", () => {
  it("suspensión de 30 días: fecha de fin, texto y botón como en el diseño", () => {
    render(<ConSelector inicial={{ tipo: "suspension", dias: 30 }} />);
    expect(screen.getByText("Termina el 03/01/2027 10:42")).toBeTruthy();
    expect(screen.getByTestId("efecto").textContent).toBe(
      "juanca88 no podrá comprar, escribir, publicar ni entrar a grupos hasta el 03/01/2027 10:42. Conserva sus boletos y puede ver sus sorteos. Puede apelar una vez en los próximos 15 días. Este caso cierra los 3 reportes agrupados.",
    );
    expect(screen.getByRole("button", { name: "Suspender 30 días" })).toBeTruthy();
    expect((document.querySelector('input[name="sancion"]') as HTMLInputElement).value).toBe("suspension");
    expect((document.querySelector('input[name="dias"]') as HTMLInputElement).value).toBe("30");
  });

  it("cambiar la duración cambia la fecha y el botón", () => {
    render(<ConSelector inicial={{ tipo: "suspension", dias: 30 }} />);
    fireEvent.click(screen.getByRole("radio", { name: "7 días" }));
    expect(screen.getByText("Termina el 11/12/2026 10:42")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Suspender 7 días" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "7 días" }).getAttribute("aria-checked")).toBe("true");
  });

  it("expulsión avisa la doble aprobación y quita la duración", () => {
    render(<ConSelector inicial={{ tipo: "suspension", dias: 30 }} />);
    fireEvent.click(screen.getByRole("radio", { name: "Expulsión" }));
    expect(screen.queryByText(/Termina el/)).toBeNull();
    expect(screen.getByTestId("efecto").textContent).toMatch(/^Expulsar pide doble aprobación\. Tu aprobación queda como 1 de 2/);
    expect(screen.getByRole("button", { name: "Pedir la expulsión" })).toBeTruthy();
  });

  it("en un grupo se puede no sancionar y solo cerrarlo", () => {
    render(<ConSelector inicial={{ tipo: "ninguna", dias: 30 }} conNinguna />);
    expect(screen.getByRole("button", { name: "Cerrar el grupo" })).toBeTruthy();
    expect((document.querySelector('input[name="sancion"]') as HTMLInputElement).value).toBe("");
  });

  it("la fecha de fin cruza el año sin perder la hora de Bogotá", () => {
    expect(finSuspension("2026-12-28T23:30:00-05:00", 7)).toBe("04/01/2027 23:30");
  });
});

describe("datos enmascarados y chat", () => {
  it("el dato enmascarado va con candado, en Mono y sin forma de verlo completo", () => {
    const { container } = render(<DatoEnmascarado texto="3•• ••• ••12" />);
    const dato = container.querySelector(".cl-dato-oculto");
    expect(dato?.getAttribute("title")).toBe("Dato enmascarado. El panel no muestra datos personales completos.");
    expect(dato?.textContent).toContain("3•• ••• ••12");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("los fragmentos mezclan texto y datos enmascarados", () => {
    const { container } = render(
      <p>
        <Fragmentos fragmentos={[
          { tipo: "texto", texto: "Paguen por " },
          { tipo: "enmascarado", clase: "enlace_pago", texto: "nequi.me/••••••" },
          { tipo: "texto", texto: " y me mandan el comprobante." },
        ]} />
      </p>,
    );
    expect(container.textContent).toContain("Paguen por nequi.me/•••••• (dato enmascarado) y me mandan el comprobante.");
  });

  const hilo: Hilo = {
    tipo: "uno_a_uno",
    participantes: ["juanca88", "laura.r"],
    mensajes: [
      { id: "M-001", cuando: "2026-12-03T19:02:00-05:00", lado: "izquierda", autor: { tipo: "usuario", id: "US-100552", alias: "juanca88" }, fragmentos: [{ tipo: "texto", texto: "Hola" }] },
      { id: "M-002", cuando: "2026-12-03T19:03:00-05:00", lado: "derecha", autor: { tipo: "usuario", id: "US-100214", alias: "laura.r" }, fragmentos: [{ tipo: "texto", texto: "¿Por?" }] },
      { id: "M-003", cuando: "2026-12-03T19:05:00-05:00", lado: "izquierda", autor: { tipo: "usuario", id: "US-100552", alias: "juanca88" }, fragmentos: [{ tipo: "texto", texto: "Tengo boletos" }] },
      { id: "M-004", cuando: "2026-12-03T19:06:00-05:00", lado: "derecha", autor: { tipo: "usuario", id: "US-100214", alias: "laura.r" }, fragmentos: [{ tipo: "texto", texto: "¿Cómo?" }] },
      {
        id: "M-005", cuando: "2026-12-03T19:08:00-05:00", lado: "izquierda", resaltado: "reportado",
        autor: { tipo: "usuario", id: "US-100552", alias: "juanca88" },
        fragmentos: [{ tipo: "texto", texto: "Consígname al " }, { tipo: "enmascarado", clase: "telefono", texto: "3•• ••• ••12" }],
      },
      { id: "M-006", cuando: "2026-12-03T19:08:00-05:00", lado: "centro", autor: { tipo: "sistema" }, fragmentos: [{ tipo: "texto", texto: "Clover bloqueó un número de teléfono en este mensaje. laura.r lo vio oculto." }] },
    ],
  };

  it("el hilo pliega los mensajes anteriores y resalta el reportado", () => {
    const { container } = render(<HiloChat hilo={hilo} contexto />);
    expect(screen.getByText("Ver 2 mensajes anteriores (19:02 y 19:03)")).toBeTruthy();
    expect(screen.getByText("Mensaje reportado")).toBeTruthy();
    expect(container.querySelectorAll(".cl-chat__dia")).toHaveLength(1);
    expect(screen.getByRole("note").textContent).toContain("Clover bloqueó un número de teléfono en este mensaje.");
  });
});

describe("piezas de moderación", () => {
  it("la sugerencia del asistente no trae botones de decidir", () => {
    render(<SugerenciaG3 s={{ accion: "Rechazar", confianza: 91, motivo: "Quedan 59 de 100.", modelo: "Clasificador de videos v3", cuando: "2026-12-04T08:48:00-05:00" }} />);
    expect(screen.getByText("Sugiere: rechazar")).toBeTruthy();
    expect(screen.getByText("Es una sugerencia. Decides tú.", { exact: false })).toBeTruthy();
    expect(screen.getByText("Clasificador de videos v3 · 04/12/2026 08:48")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("los chequeos se leen sin color: ícono y texto, y «—» cuando no aplica", () => {
    render(<ListaChequeos chequeos={[
      { codigo: "a", texto: "Sin promesas de ganar", estado: "no_cumple", evidencia: "«gana seguro» en 00:07", confianza: 91 },
      { codigo: "b", texto: "Pide confirmación explícita", estado: "no_aplica", confianza: null },
    ]} />);
    expect(screen.getByText("No cumple")).toBeTruthy();
    expect(screen.getByText("No aplica")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("el riesgo alto lleva ícono además del texto", () => {
    const { container } = render(<EtiquetaRiesgo riesgo="alto" larga />);
    expect(container.textContent).toBe("Riesgo alto");
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("montos, ids, fechas y horas van en Mono", () => {
    const { container } = render(<p>{conMono("Boletos a $ 60.000 en RF-00142 el 03/12/2026 19:08")}</p>);
    expect([...container.querySelectorAll(".cl-mono")].map((x) => x.textContent)).toEqual(["$ 60.000", "RF-00142", "03/12/2026 19:08"]);
  });

  it("textos de las filas de A15 y marcas de tiempo", () => {
    expect(textoPedido({ clase: "apelacion", tipo: "suspension", dias: 30 })).toBe("Apelación · Suspensión 30 días");
    expect(textoPedido({ clase: "sancion", tipo: "suspension", dias: 7, motivo: "acoso" })).toBe("7 días · Acoso o lenguaje ofensivo");
    expect(textoPedido({ clase: "levantar_expulsion" })).toBe("Levantar expulsión");
    expect(mmss(28)).toBe("00:28");
  });
});
