// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Paginacion } from "@/locales/marco";
import { ConMono, EtiquetaRiesgo } from "./piezas";
import { DialogoRechazarPerfil } from "./perfiles";
import { DialogoDevolver } from "./revision";
import { MOTIVOS_DEVOLVER_RIFA } from "@/datos/tipos/operacion";
import { AvisoVentasSuspendidas } from "./coljuegos";
import { corta, larga, NumerosRifa } from "./sorteos";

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

  it("los plazos dicen «hoy» con la hora, o la fecha si es otro día", () => {
    expect(corta("2026-12-04T14:12:00-05:00", AHORA)).toBe("hoy 14:12");
    expect(corta("2026-12-05T07:15:00-05:00", AHORA)).toBe("05/12 07:15");
    expect(larga("2026-12-05T07:15:00-05:00", AHORA)).toBe("05/12/2026 07:15");
  });

  it("el riesgo se dice con texto, no solo con color", () => {
    render(<EtiquetaRiesgo riesgo="alto" largo />);
    expect(screen.getByText("Riesgo alto")).toBeTruthy();
  });

  it("el pie de la cola dice cuántos se muestran", () => {
    render(<Paginacion total={23} pagina={1} porPagina={8} ruta="/perfiles" parametros={{}} />);
    expect(screen.getByText("1 a 8 de 23")).toBeTruthy();
    expect(screen.getByRole("link", { name: /siguiente/i })).toBeTruthy();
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
  const abrir = async (campos?: Record<string, string>, mensaje = "Falta algo.") => {
    render(
      <DialogoDevolver
        abierto hrefCerrar="/rifas" id="RF-00170" rifador="Sergio Patiño" texto="La rifa pasa a Devuelta." motivos={MOTIVOS_DEVOLVER_RIFA} delChequeo={[]}
        accion={async () => ({ ok: false, mensaje, ...(campos ? { campos } : {}) })}
      />,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Devolver" })));
    return screen.getByLabelText("Mensaje para el rifador (obligatorio)");
  };

  it("el error sale junto a su campo y se va al corregirlo", { timeout: 20000 }, async () => {
    const mensaje = await abrir({ motivos: "Elige un motivo de la lista." });
    expect(screen.getByRole("alert").closest("fieldset")).toBe(screen.getByRole("group"));
    expect(mensaje.getAttribute("aria-invalid")).toBeNull();
    fireEvent.click(screen.getAllByRole("checkbox")[0] as HTMLElement);
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    const otro = await abrir({ motivo_detalle: "Escribe el motivo con al menos 10 caracteres." });
    expect(otro.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(otro, { target: { value: "Falta la factura del celular." } });
    expect(otro.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lo que no es de un campo sale junto a los botones, sin pintar ninguno", { timeout: 20000 }, async () => {
    const mensaje = await abrir(undefined, "Otra persona ya decidió este caso. Actualiza la página para verlo.");
    expect(screen.getByRole("alert").textContent).toContain("Otra persona ya decidió");
    expect(screen.getByRole("alert").closest(".cl-campo, fieldset")).toBeNull();
    expect(mensaje.getAttribute("aria-invalid")).toBeNull();
  });

  it("marca los motivos del chequeo y usa la redacción del asistente solo si la persona la pide", { timeout: 20000 }, () => {
    render(
      <DialogoDevolver
        abierto
        hrefCerrar="/rifas"
        accion={accion}
        id="RF-00170"
        rifador="Sergio Patiño"
        texto="La rifa pasa a Devuelta."
        motivos={MOTIVOS_DEVOLVER_RIFA}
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
    expect(screen.getByText("Texto propuesto por el asistente: revísalo antes de enviarlo.")).toBeTruthy();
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
