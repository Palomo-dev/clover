// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Persona } from "@/datos/tipos/comun";
import type { DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }) }));

import { abreviar, DetalleSello, DetalleSorteo, DetalleTransmisionVista, RAZON_SIN_RED } from "./transparencia";

afterEach(cleanup);

const equipo: Persona[] = [
  { clave: "agomez", nombre: "Andrea Gómez", iniciales: "AG", rol: "operaciones", rolTexto: "Operaciones" },
  { clave: "vortiz", nombre: "Valentina Ortiz", iniciales: "VO", rol: "cumplimiento", rolTexto: "Cumplimiento" },
];

const rifa = { id: "RF-00155" as const, nombre: "Moto Honda CB 190R", rifador: "Motos del Valle S.A.S.", boletos: 100_000, autorizacion: "Res. 0000 de 2026" };

const sorteo: DetalleSorteoFiscal = {
  rifa, tipo: "aleatorio", fecha: "2026-11-24T18:00:00-05:00", numero: "04471", transaccion: "0xca4c11112222333344445555666677778888999900001111222233334444552bd",
  resultado: "ganador_vendido", reprogramado: false,
  comprobacion: { cuando: "2026-12-04T10:42:00-05:00", coincide: true, texto: "El número, la hora y el contrato coinciden con lo publicado." },
  fechaHora: "2026-11-24T18:01:12-05:00", numeroCompleto: "…13904471", horaAutorizada: "2026-11-24T18:00:00-05:00", solicitud: "2026-11-24T18:00:00-05:00",
  vendidos: { cantidad: 68_215, huella: "f77d00000000000000000000000000000000000000000000000000000000bff5" },
  contrato: "0xabe0000000000000000000000000000000ff87", auditoria: "10/2026 · sin fallas graves",
  acta: { firmadaPor: ["agomez", "vortiz"] }, listaCerrada: "2026-11-24T17:45:00-05:00", ganadorVendido: "2026-11-19",
  enlaces: [
    { texto: "Explorador de bloques", ruta: "" },
    { texto: "Grabación", ruta: "" },
    { texto: "Acta e informe", ruta: "/fiscalizacion/exportar?reporte=sorteos&formato=pdf&desde=2026-11-24&hasta=2026-11-24" },
  ],
};

const sello: DetalleSelloFiscal = {
  boleto: 427, rifa: { id: "RF-00142", nombre: "Moto Yamaha MT-03 2027", boletos: 1000 }, huella: "a3f9".padEnd(60, "0") + "5e2b",
  bloque: 978_416, sellado: "2026-11-30T23:58:00-05:00", estado: "confirmado", lote: "L-0938", titular: "Laura R.", coincide: true,
  comprobado: "2026-12-04T10:42:00-05:00",
  registro: {
    idBlockchain: "Bitcoin (OpenTimestamps)", fechaFirmaBlockchain: "2026-11-30T23:58:00-05:00", registroAnchor: "L-0938", estadoAnchor: "confirmado",
    hashPdf: "91c2".padEnd(60, "0") + "07de", alturaBlock: 978416, hashOts: "d40e".padEnd(60, "0") + "6a13", firma: "a3f9".padEnd(60, "0") + "5e2b",
  },
};

const transmision: DetalleTransmision = {
  rifa, horaAutorizada: "2026-11-24T18:00:00-05:00", alAire: { desde: "2026-11-24T17:55:00-05:00", hasta: "2026-11-24T18:11:00-05:00" },
  unicos: 2341, fallas: { cantidad: 0 }, grabacion: { duracion: "00:16:20", huella: "6e87".padEnd(60, "0") + "2905" },
  destinos: ["Página pública", "app", "YouTube", "Facebook"], pico: 1902,
  dispositivos: [{ nombre: "Android", porcentaje: 61 }], ubicaciones: [{ nombre: "Valle", porcentaje: 44 }], fallasLista: [],
  nota: "Las cifras de YouTube y Facebook son las que cada red entrega.",
};

const ahora = "2026-12-04T10:43:00-05:00";

/** Ningún control escribe: no hay formularios, cada botón está deshabilitado y cada enlace consulta o descarga. */
function soloLectura(c: HTMLElement) {
  expect(c.querySelector("form")).toBeNull();
  expect(c.querySelector(".cl-acciones")?.textContent).toContain("Tu consulta queda en la bitácora.");
  for (const b of c.querySelectorAll("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
  for (const a of c.querySelectorAll("a")) expect(a.getAttribute("href") ?? "").toMatch(/^\/fiscalizacion\/(exportar|comprobante|sorteos|transmisiones)\?/);
}

describe("TA4 · autoridad, solo lectura", () => {
  it("abrevia huellas y transacciones", () => {
    expect(abreviar("a3f9000000005e2b")).toBe("a3f9…5e2b");
    expect(abreviar(undefined)).toBe("—");
  });

  it("sorteo: comprobación, pruebas y enlaces de ensayo deshabilitados con su razón", () => {
    const { container } = render(<DetalleSorteo d={sorteo} equipo={equipo} ahora={ahora} hrefTransmision="/fiscalizacion/transmisiones?id=RF-00155" puedeExportar />);
    expect(screen.getByText("La prueba coincide")).toBeTruthy();
    expect(screen.getByText("Revisada hoy a las 10:42")).toBeTruthy();
    for (const t of ["04471", "18:01:12", "A. Gómez y V. Ortiz", "68.215", "f77d…bff5", "24/11/2026 17:45 · con su huella publicada", "04471, vendido el 19/11/2026"]) {
      expect(screen.getByText(t)).toBeTruthy();
    }
    expect(screen.getByRole("link", { name: "Ver la transmisión" })).toBeTruthy();
    const explorador = screen.getByRole("button", { name: /Explorador de bloques/ }) as HTMLButtonElement;
    expect(explorador.disabled).toBe(true);
    expect(document.getElementById(explorador.getAttribute("aria-describedby") ?? "")?.textContent).toBe(RAZON_SIN_RED);
    expect(screen.getByRole("link", { name: /Acta e informe/ })).toBeTruthy();
    soloLectura(container);
  });

  it("sorteo sin permiso de exportar: no ofrece «Acta e informe»", () => {
    const { container } = render(<DetalleSorteo d={sorteo} equipo={equipo} ahora={ahora} puedeExportar={false} />);
    expect(screen.queryByRole("link", { name: /Acta e informe/ })).toBeNull();
    soloLectura(container);
  });

  it("sorteo sin resultado: dice que todavía no se puede comprobar", () => {
    const { numero: _n, fechaHora: _f, transaccion: _t, numeroCompleto: _c, ...resto } = sorteo;
    const { container } = render(
      <DetalleSorteo
        d={{ ...resto, resultado: "por_confirmar", comprobacion: { ...sorteo.comprobacion, coincide: false, texto: "El sorteo todavía no está confirmado." }, enlaces: [] }}
        equipo={equipo}
        ahora={ahora}
        puedeExportar
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("Todavía no se puede comprobar. El sorteo todavía no está confirmado.");
    expect(screen.queryByText("La prueba coincide")).toBeNull();
    soloLectura(container);
  });

  it("sorteo reprogramado: explica qué pasó y muestra la nueva fecha", () => {
    render(<DetalleSorteo d={{ ...sorteo, resultado: "sin_vender", reprogramado: true, nuevaFecha: "2026-12-10T19:00:00-05:00" }} equipo={equipo} ahora={ahora} puedeExportar />);
    expect(screen.getByText(/ese boleto no se había vendido/)).toBeTruthy();
    expect(screen.getAllByText("10/12/2026 19:00").length).toBe(2);
    expect(screen.getByRole("link", { name: /Descargar el informe/ })).toBeTruthy();
  });

  it("sello: la huella coincide y la tabla trae los once campos de §15.2.11", () => {
    const { container } = render(<DetalleSello d={sello} ahora={ahora} hrefTodos="/fiscalizacion/exportar?reporte=sellos" />);
    expect(screen.getByRole("heading", { name: "Boleto 0427" })).toBeTruthy();
    expect(screen.getByText("Moto Yamaha MT-03 2027 · RF-00142 · Laura R.")).toBeTruthy();
    expect(screen.getByText("La huella coincide")).toBeTruthy();
    for (const campo of ["id_blockchain", "fecha_firma_blockchain", "registro_anchor", "id_anchor", "estado_anchor", "ruta_pdf", "hash_pdf", "altura_block", "ruta_ots", "hash_ots", "firma"]) {
      expect(screen.getByRole("rowheader", { name: campo })).toBeTruthy();
    }
    expect(screen.getByText("Bitcoin (OpenTimestamps)")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Exportar todos/ })).toBeTruthy();
    soloLectura(container);
    cleanup();
    render(<DetalleSello d={{ ...sello, coincide: false }} ahora={ahora} />);
    expect(screen.getByText("La huella no coincide")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Exportar todos/ })).toBeNull();
  });

  it("transmisión: reporte y descarga solo con permiso", () => {
    const { container, rerender } = render(<DetalleTransmisionVista d={transmision} hrefReporte="/fiscalizacion/exportar?reporte=transmisiones" />);
    expect(screen.getByText("Página pública, la app, YouTube y Facebook")).toBeTruthy();
    expect(screen.getByText("Hasta 1.902 al mismo tiempo en nuestro reproductor")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Descargar el reporte/ })).toBeTruthy();
    soloLectura(container);
    rerender(<DetalleTransmisionVista d={transmision} />);
    expect(screen.queryByRole("link", { name: /Descargar el reporte/ })).toBeNull();
  });
});
