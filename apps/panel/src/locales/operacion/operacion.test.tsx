// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConMono, EtiquetaRiesgo, PieCola, Vence } from "./piezas";
import { DialogoRechazarPerfil } from "./perfiles";
import { DialogoDevolver } from "./revision";
import { AvisoVentasSuspendidas, NumerosRifa } from "./coljuegos";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

beforeAll(() => {
  // jsdom no trae <dialog> modal.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

const accion = async () => ({});
const AHORA = "2026-12-04T10:42:00-05:00";

describe("piezas de Operación", () => {
  it("pone los ids, montos y horas en Mono", () => {
    const { container } = render(<ConMono texto="Hoy cierran ventas a las 20:00 en la RF-00163 por $ 1.260.000." />);
    const mono = [...container.querySelectorAll(".cl-mono")].map((e) => e.textContent);
    expect(mono).toEqual(["20:00", "RF-00163", "$ 1.260.000"]);
  });

  it("«Vence» dice «hoy» con la hora, o la fecha si es otro día", () => {
    render(<Vence vence="2026-12-04T14:12:00-05:00" ahora={AHORA} />);
    expect(screen.getByText("hoy")).toBeTruthy();
    expect(screen.getByText("14:12")).toBeTruthy();
    cleanup();
    render(<Vence vence="2026-12-05T07:15:00-05:00" ahora={AHORA} />);
    expect(screen.getByText("05/12/2026")).toBeTruthy();
  });

  it("el riesgo alto no depende solo del color: lleva texto e ícono", () => {
    const { container } = render(<EtiquetaRiesgo riesgo="alto" largo />);
    expect(screen.getByText("Riesgo alto")).toBeTruthy();
    expect(container.querySelector("svg")).toBeTruthy();
  });

  it("el pie de la cola dice cuántos se muestran", () => {
    render(<PieCola mostrados={8} total={23} pagina={1} porPagina={8} ruta="/perfiles" parametros={{}} />);
    expect(screen.getByText("Mostrando 8 de 23")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Siguiente" })).toBeTruthy();
  });
});

describe("A3 · rechazar un perfil", () => {
  it("muestra cómo lo verá el usuario y bloquea el nuevo intento con los motivos graves", () => {
    render(
      <DialogoRechazarPerfil abierto hrefCerrar="/perfiles" accion={accion} id="US-100745" nombre="Andrés Muñoz" intento={2} maximo={3} />,
    );
    expect(screen.getByRole("dialog", { name: "¿Rechazar este perfil?" })).toBeTruthy();
    const lista = screen.getByLabelText("Motivo (obligatorio)");
    fireEvent.change(lista, { target: { value: "selfie_no_en_vivo" } });
    expect(screen.getByText("Así lo verá Andrés")).toBeTruthy();
    expect(screen.getByText(/Te queda 1 intento\./)).toBeTruthy();
    const casilla = screen.getByRole("checkbox") as HTMLInputElement;
    expect(casilla.checked).toBe(true);
    fireEvent.change(lista, { target: { value: "cedula_alterada" } });
    expect(casilla.disabled).toBe(true);
    expect(casilla.checked).toBe(false);
  });
});

describe("A4 · devolver una rifa", () => {
  it("marca los motivos del chequeo y usa la redacción del asistente solo si la persona la pide", { timeout: 20000 }, () => {
    render(
      <DialogoDevolver
        abierto
        hrefCerrar="/rifas"
        accion={accion}
        id="RF-00170"
        rifador="Sergio Patiño"
        texto="La rifa pasa a Devuelta."
        delChequeo={["premio_menor_40", "factura_no_rifador"]}
        redaccion="Hola, Sergio. Faltan dos cambios."
      />,
    );
    const marcadas = (screen.getAllByRole("checkbox") as HTMLInputElement[]).filter((c) => c.checked).map((c) => c.value);
    expect(marcadas).toEqual(["premio_menor_40", "factura_no_rifador"]);
    const mensaje = screen.getByLabelText("Mensaje para el rifador (obligatorio)") as HTMLTextAreaElement;
    expect(mensaje.value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Usar la redacción del asistente" }));
    expect(mensaje.value).toBe("Hola, Sergio. Faltan dos cambios.");
    expect(screen.getByText("Texto propuesto por el asistente: revísalo antes de enviar")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Ver los otros/ }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(10);
  });
});

describe("Coljuegos A-14 · aviso de ventas suspendidas en el tablero", () => {
  const base = { clave: "ventas_suspendidas", fuente: "ley" as const };
  it("no se ve con las ventas activas", () => {
    const { container } = render(<AvisoVentasSuspendidas parametros={{ ventas_suspendidas: { ...base, valor: false } }} />);
    expect(container.textContent).toBe("");
  });
  it("dice quién, cuándo y por qué, y lleva a Configuración", () => {
    render(
      <AvisoVentasSuspendidas
        parametros={{
          ventas_suspendidas: {
            ...base,
            valor: true,
            cambio: { quien: "dcardenas", cuando: "2026-12-04T10:30:00-05:00", motivo: { codigo: "orden_autoridad", detalle: "Coljuegos pidió suspender las ventas." } },
          },
        }}
      />,
    );
    const aviso = screen.getByRole("alert");
    expect(aviso.textContent).toContain("Ventas suspendidas en toda la plataforma");
    expect(aviso.textContent).toContain("Daniel Cárdenas");
    expect(aviso.textContent).toContain("04/12/2026 10:30");
    expect(aviso.textContent).toContain("Coljuegos pidió suspender las ventas.");
    expect(screen.getByRole("link", { name: "Ver en Configuración" }).getAttribute("href")).toBe("/configuracion");
  });
});

describe("Coljuegos A-10 · estados de los números", () => {
  it("usa el vocabulario de la norma con su código", () => {
    render(<NumerosRifa conteo={{ vendido: 87, no_vendido: 12, ganador: 1 }} total={100} />);
    const lista = screen.getByRole("list", { name: "Números por estado" });
    expect(lista.textContent).toBe("VVendida87NNo vendida12GGanadora1");
  });
});
