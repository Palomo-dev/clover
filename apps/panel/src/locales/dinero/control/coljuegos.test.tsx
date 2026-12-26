// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { filtrosBitacora, parametrosFiltroBitacora, resumenFiltrosBitacora, textoEvento, textosFiltroBitacora } from "./filtros";
import { NumerosPorEstado, resumenNumeros, SeccionGanador, tituloNumeros } from "./fiscal";
import { SeccionVentas } from "./ventas";

afterEach(cleanup);

describe("A-25 · filtros de código de usuario y evento (A10 y A12)", () => {
  it("lee ?usuario_codigo= y ?evento= y descarta lo que no existe", () => {
    const f = filtrosBitacora({ usuario_codigo: " us-104871 ", evento: ["compra", "reserva,inventado"] });
    expect(f.filtro.codigoUsuario).toBe("US-104871");
    expect(f.filtro.eventos).toEqual(["compra", "reserva"]);
    expect(f.activos).toBe(true);
    expect(filtrosBitacora({ usuario_codigo: "laura.r" }).filtro.codigoUsuario).toBeUndefined();
  });

  it("los chips, el resumen y los parámetros de exportar llevan los dos filtros", () => {
    const { filtro } = filtrosBitacora({ usuario_codigo: "US-104871", evento: "compra" });
    const t = textosFiltroBitacora(filtro);
    expect(t.codigo).toBe("Código de usuario: US-104871");
    expect(t.eventos).toBe("Evento: EV-06");
    expect(resumenFiltrosBitacora(filtro)).toContain("Código de usuario: US-104871 · Evento: EV-06 · Compra");
    expect(parametrosFiltroBitacora(filtro)).toEqual([["usuario_codigo", "US-104871"], ["evento", "compra"]]);
    expect(textosFiltroBitacora(filtrosBitacora({}).filtro).eventos).toBe("Evento: Todos");
    expect(textoEvento("premio")).toBe("EV-08 · Premio");
  });
});

describe("A-14 · interruptor general de ventas (A11)", () => {
  const props = { ahora: "2026-12-04T11:00:00-05:00", hrefSuspender: "/configuracion?accion=suspender", hrefReanudar: "/configuracion?accion=proponer&objeto=ventas" };

  it("activas: muestra el estado y «Suspender ventas» a quien puede", () => {
    render(<SeccionVentas ventas={{ suspendidas: false, texto: "Ventas activas" }} suspender reanudar {...props} />);
    expect(screen.getByText("Ventas activas")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Suspender ventas" }).getAttribute("href")).toBe(props.hrefSuspender);
    expect(screen.queryByRole("link", { name: "Pedir que se reanuden" })).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("suspendidas: aviso, último cambio con motivo y «Pedir que se reanuden»", () => {
    render(
      <SeccionVentas
        ventas={{
          suspendidas: true,
          texto: "Ventas suspendidas",
          referencia: "Coljuegos 2025 §4",
          cambio: { quien: "vortiz", cuando: "2026-12-04T10:50:00-05:00", motivo: { codigo: "falla_pasarela", detalle: "La pasarela no confirma pagos." } },
        }}
        suspender
        reanudar
        quien="Valentina Ortiz"
        {...props}
      />,
    );
    const aviso = screen.getByRole("status").textContent;
    expect(aviso).toContain("Nadie puede reservar ni pagar boletos en ninguna rifa.");
    expect(aviso).toContain("Las suspendió Valentina Ortiz hoy a las 10:50. Falla de la pasarela de pagos: la pasarela no confirma pagos.");
    expect(aviso).toContain("Coljuegos 2025 §4");
    expect(screen.getByRole("link", { name: "Pedir que se reanuden" }).getAttribute("href")).toBe(props.hrefReanudar);
    expect(screen.queryByRole("link", { name: "Suspender ventas" })).toBeNull();
  });

  it("con la reanudación pendiente o sin permiso no ofrece botones", () => {
    render(<SeccionVentas ventas={{ suspendidas: true, pendiente: "CF-0008" }} reanudar {...props} />);
    expect(screen.getByText("La reanudación espera la segunda aprobación.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    cleanup();
    render(<SeccionVentas ventas={{ suspendidas: false }} suspender={{ razon: "sin_permiso" }} {...props} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("A-10 y A-05 · ficha fiscal (A12)", () => {
  const numeros = { autorizado: 0, disponible: 360, reservado: 0, vendido: 640, no_vendido: 0, ganador: 0 };

  it("el resumen de números solo lleva los estados que no están en cero", () => {
    expect(resumenNumeros(numeros)).toBe("D 360 · V 640");
    expect(tituloNumeros(numeros)).toBe("Disponible: 360 · Vendida: 640");
  });

  it("«Números por estado» muestra los seis estados, aunque estén en 0", () => {
    render(<NumerosPorEstado numeros={{ ...numeros, vendido: 1000, disponible: 0 }} />);
    for (const t of ["Autorizada", "Disponible", "Reservada", "Vendida", "No vendida", "Ganadora"]) expect(screen.getByText(new RegExp(`^${t} \\(`))).toBeTruthy();
    expect(screen.getByText("1.000")).toBeTruthy();
  });

  it("la sección «Ganador» separa nombres y apellidos y nunca muestra la dirección", () => {
    render(
      <SeccionGanador
        usuario={{ id: "US-105038", alias: "mario.p" }}
        datos={{
          primerNombre: "Mario", segundoNombre: "Andrés", primerApellido: "Pérez", segundoApellido: "Gil", genero: "masculino",
          fechaNacimiento: "1990-04-12", lugarNacimiento: "Medellín", tipoDocumento: "cc", documento: "•••• 5530",
          fechaExpedicion: "2008-05-02", lugarExpedicion: "Medellín", municipio: "Envigado", departamento: "Antioquia", direccionRegistrada: true,
        }}
      />,
    );
    expect(screen.getByText("Mario Andrés")).toBeTruthy();
    expect(screen.getByText("Pérez Gil")).toBeTruthy();
    expect(screen.getByText("Cédula de ciudadanía")).toBeTruthy();
    expect(screen.getByText("•••• 5530")).toBeTruthy();
    expect(screen.getByText("Envigado, Antioquia")).toBeTruthy();
    expect(screen.getByText("Registrada")).toBeTruthy();
  });
});
