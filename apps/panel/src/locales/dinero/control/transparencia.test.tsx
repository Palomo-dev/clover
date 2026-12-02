// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { Persona } from "@/datos/tipos/comun";
import type { DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision } from "@/datos/tipos/dinero";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }) }));

import { abreviar, DetalleSello, DetalleSorteo, DetalleTransmisionVista, RAZON_ENSAYO } from "./transparencia";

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
  contrato: "0xabe0000000000000000000000000000000ff87", auditoria: "[firma] · 10/2026 · sin críticas ni altas",
  acta: { firmadaPor: ["agomez", "vortiz"] },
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

/** Ningún control escribe: no hay formularios, y cada botón está deshabilitado o es una descarga. */
function soloLectura(c: HTMLElement) {
  expect(c.querySelector("form")).toBeNull();
  expect(c.querySelector(".cl-acciones")).toBeNull();
  for (const b of c.querySelectorAll("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
  for (const a of c.querySelectorAll("a")) expect(a.getAttribute("href") ?? "").toMatch(/^\/fiscalizacion\/(exportar|comprobante)\?/);
}

describe("TA4 · autoridad, solo lectura", () => {
  it("abrevia huellas y transacciones", () => {
    expect(abreviar("a3f9000000005e2b")).toBe("a3f9…5e2b");
    expect(abreviar(undefined)).toBe("—");
  });

  it("sorteo: comprobación, pruebas y enlaces de ensayo deshabilitados con su razón", () => {
    const { container } = render(<DetalleSorteo d={sorteo} equipo={equipo} puedeExportar />);
    expect(screen.getByText("Comprobado ahora contra la cadena de bloques")).toBeTruthy();
    expect(screen.getByText("Firmada por A. Gómez y V. Ortiz")).toBeTruthy();
    expect(screen.getByText("68.215 · f77d…bff5")).toBeTruthy();
    const explorador = screen.getByRole("button", { name: /Explorador de bloques/ }) as HTMLButtonElement;
    expect(explorador.disabled).toBe(true);
    expect(document.getElementById(explorador.getAttribute("aria-describedby") ?? "")?.textContent).toBe(RAZON_ENSAYO);
    expect(screen.getByRole("link", { name: /Acta e informe/ })).toBeTruthy();
    soloLectura(container);
  });

  it("sorteo sin permiso de exportar: no ofrece «Acta e informe»", () => {
    const { container } = render(<DetalleSorteo d={sorteo} equipo={equipo} puedeExportar={false} />);
    expect(screen.queryByRole("link", { name: /Acta e informe/ })).toBeNull();
    soloLectura(container);
  });

  it("sello: la huella coincide y la tabla trae los once campos de §15.2.11", () => {
    const { container } = render(<DetalleSello d={sello} />);
    expect(screen.getByRole("heading", { name: "Boleto 0427 · Laura R." })).toBeTruthy();
    expect(screen.getByText("La huella coincide")).toBeTruthy();
    for (const campo of ["id_blockchain", "fecha_firma_blockchain", "registro_anchor", "id_anchor", "estado_anchor", "ruta_pdf", "hash_pdf", "altura_block", "ruta_ots", "hash_ots", "firma"]) {
      expect(screen.getByRole("rowheader", { name: campo })).toBeTruthy();
    }
    expect(screen.getByText("Bitcoin (OpenTimestamps)")).toBeTruthy();
    soloLectura(container);
  });

  it("transmisión: reporte y descarga solo con permiso", () => {
    const { container, rerender } = render(<DetalleTransmisionVista d={transmision} hrefReporte="/fiscalizacion/exportar?reporte=transmisiones" />);
    expect(screen.getByText("Página pública, app, YouTube, Facebook")).toBeTruthy();
    expect(screen.getByText("1.902 (en nuestro reproductor)")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Descargar el reporte/ })).toBeTruthy();
    soloLectura(container);
    rerender(<DetalleTransmisionVista d={transmision} />);
    expect(screen.queryByRole("link", { name: /Descargar el reporte/ })).toBeNull();
  });
});
