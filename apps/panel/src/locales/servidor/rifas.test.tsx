// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { rifaServidorDe } from "@/datos/api/rifas";
import { FotosDelPremio, PremiosServidor, VideoDelPremio } from "./rifas";

afterEach(cleanup);

const lectura = { numero: "FE-1234", fecha: "2026-11-20", vendedor: "Motos del Valle S.A.S.", vendedor_nit: "900123456-1", total: 32_000_000, serial: null, motor: null, enlace_dian: "https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=abc", revisiones: [], motivo: null };
const regla = { papel: "factura", aceptada: false, aceptable: false, cumple: true };
const detalle = (cambios: object, enlace?: string) => ({
  plan_premios: {
    es_combo: false,
    premios: [
      {
        id: "P1", orden: 1, nombre: "Moto", valor: 32_000_000, estado: "por_revisar", estado_texto: "Por revisar", cumple: true,
        papeles: [{ tipo: "factura", nombre: "Factura", listo: true, archivo_ref: "ARC-1", lectura: { ...lectura, ...cambios, ...(enlace ? { enlace_dian: enlace } : {}) } }],
        chequeo: [
          { ...regla, clave: "factura", regla: "Factura a nombre del rifador", dato: "Sin leer: confirma a nombre de quién está", por_confirmar: true },
          { ...regla, clave: "factura_valor", regla: "El valor es el de la factura", dato: "$ 32.000.000" },
        ],
      },
    ],
  },
});
const pintar = (d: object) => render(<PremiosServidor s={rifaServidorDe(d)} con={() => "#"} puede={false} />);

describe("la factura leída en A4", () => {
  it("muestra lo que dice y lo que falta confirmar", () => {
    pintar(detalle({}));
    expect(screen.getByText("Por confirmar")).toBeTruthy();
    expect(screen.getByText("1 regla cumple")).toBeTruthy();
    expect(screen.getByText("Motos del Valle S.A.S.")).toBeTruthy();
    expect(screen.getByText("Comprobarla en la DIAN").getAttribute("href")).toBe(lectura.enlace_dian);
  });

  it("sin lectura no dice nada de la factura", () => {
    pintar(detalle({ motivo: "No se pudo leer" }));
    expect(screen.queryByText("Lo que dice la factura")).toBeNull();
  });

  it("solo enlaza una dirección segura", () => {
    pintar(detalle({}, "javascript:alert(1)"));
    expect(screen.queryByText("Comprobarla en la DIAN")).toBeNull();
  });
});

describe("las fotos del premio en A4", () => {
  const con = (fotos: string[]) => ({ plan_premios: { premios: [{ ...detalle({}).plan_premios.premios[0], fotos }] } });

  it("se ven con el premio y cada una se abre completa", () => {
    pintar(con(["ARC-f1", "ARC-f2"]));
    const fotos = screen.getAllByRole("img");
    expect(fotos.map((f) => f.getAttribute("src"))).toEqual(["/rifas/archivo?ref=ARC-f1", "/rifas/archivo?ref=ARC-f2"]);
    expect(screen.getByRole("link", { name: "Abrir la foto 2 de Moto" }).getAttribute("href")).toBe("/rifas/archivo?ref=ARC-f2");
  });

  it("si el archivo no existe lo dice, sin cuadros rotos", () => {
    pintar(con(["foto-1.jpg"]));
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("Las fotos de este premio no se pueden abrir.")).toBeTruthy();
  });

  it("si no subió ninguna, lo dice antes de confirmar", () => {
    render(<FotosDelPremio premios={rifaServidorDe(con([])).premios} />);
    expect(screen.getByText("No subió fotos de este premio.")).toBeTruthy();
  });
});

describe("el video del premio en A4", () => {
  const ver = (video_revision: object | null) => render(<VideoDelPremio s={rifaServidorDe({ premio: { video_revision } })} />).container;

  it("en una rifa sin enviar dice que ya lo subió", () => {
    render(<VideoDelPremio s={rifaServidorDe({ premio: { video: "ARC-9", video_revision: null } })} />);
    expect(screen.getByText(/Ya subió un video/)).toBeTruthy();
  });

  it("listo, se ve ahí mismo", () => {
    const c = ver({ estado: "listo", archivo: "ARC-ab12", portada: "ARC-cd34", duracion_segundos: 32 });
    expect(c.querySelector("video")?.getAttribute("src")).toBe("/rifas/video?ref=ARC-ab12");
    expect(screen.getByText("Así lo verán los compradores · 32 s")).toBeTruthy();
  });

  it("mientras se prepara o si no se pudo, lo dice", () => {
    expect(ver({ estado: "preparando", archivo: null, portada: null, duracion_segundos: null }).querySelector("video")).toBeNull();
    expect(screen.getByText(/Estamos preparando el video/)).toBeTruthy();
    cleanup();
    ver({ estado: "no_se_pudo", archivo: null, portada: null, duracion_segundos: null });
    expect(screen.getByText(/los compradores no lo verán/)).toBeTruthy();
  });

  it("sin video no aparece la sección", () => {
    expect(ver(null).innerHTML).toBe("");
  });
});
