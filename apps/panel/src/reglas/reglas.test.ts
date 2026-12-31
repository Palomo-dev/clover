import { describe, expect, it } from "vitest";
import type { DobleAprobacion } from "../datos/tipos/comun";
import { bloqueoDesembolso, bloqueoSorteo, estadoDobleAprobacion, puedeSegundaAprobacion } from "./aprobacion";
import { MINIMO_DETALLE, validarMotivo } from "./motivo";
import { PERMISOS_POR_ROL, esSoloLectura, tienePermiso } from "./permisos";

describe("motivo", () => {
  const opciones = [{ codigo: "selfie", texto: "La selfie no se tomó en vivo" }];
  it("pide una opción de la lista", () => {
    expect(validarMotivo(undefined)).toBe("sin_opcion");
    expect(validarMotivo({ codigo: "otro", detalle: "x".repeat(20) }, opciones)).toBe("opcion_desconocida");
  });
  it("pide texto libre con el mínimo", () => {
    expect(validarMotivo({ codigo: "selfie", detalle: "corto" }, opciones)).toBe("detalle_corto");
    expect(validarMotivo({ codigo: "selfie", detalle: "x".repeat(MINIMO_DETALLE) }, opciones)).toBeNull();
    expect(validarMotivo({ codigo: "selfie", detalle: "x".repeat(15) }, opciones, { minimo: 20 })).toBe("detalle_corto");
  });
  it("acepta detalle vacío solo donde es opcional", () => {
    expect(validarMotivo({ codigo: "selfie", detalle: "" }, opciones, { detalleOpcional: true })).toBeNull();
    expect(validarMotivo({ codigo: "selfie", detalle: "" }, opciones)).toBe("detalle_corto");
  });
});

describe("doble aprobación", () => {
  const doble: DobleAprobacion = {
    accion: "reabrir_rifa",
    motivo: { codigo: "error", detalle: "Se rechazó por un documento que sí era válido." },
    primera: { quien: "vortiz", cuando: "2026-12-04T09:30:00-05:00" },
  };
  it("nunca la misma persona", () => {
    expect(estadoDobleAprobacion(doble)).toBe("falta_segunda");
    expect(puedeSegundaAprobacion(doble, "vortiz")).toBe(false);
    expect(puedeSegundaAprobacion(doble, "dcardenas")).toBe(true);
  });
  it("una vez completa no se aprueba otra vez", () => {
    const completa = { ...doble, segunda: { quien: "dcardenas" as const, cuando: "2026-12-04T10:00:00-05:00" } };
    expect(estadoDobleAprobacion(completa)).toBe("completa");
    expect(puedeSegundaAprobacion(completa, "agomez")).toBe(false);
  });
});

describe("separación de funciones", () => {
  it("quien aprobó la rifa no toca su sorteo", () => {
    const p = { rifa: "RF-00139" as const, aprobo: "agomez" as const };
    expect(bloqueoSorteo(p, "agomez", "confirmar")).toBe("aprobo_la_rifa");
    expect(bloqueoSorteo(p, "agomez", "fuente1")).toBe("aprobo_la_rifa");
    expect(bloqueoSorteo(p, "dcardenas", "confirmar")).toBeNull();
  });
  it("tres personas distintas por sorteo", () => {
    const p = { rifa: "RF-00139" as const, aprobo: "agomez" as const, fuente1: "jtorres" as const, fuente2: "vortiz" as const };
    expect(bloqueoSorteo(p, "jtorres", "confirmar")).toBe("capturo_una_fuente");
    expect(bloqueoSorteo(p, "jtorres", "fuente2")).toBe("capturo_una_fuente");
    expect(bloqueoSorteo(p, "dcardenas", "confirmar")).toBeNull();
  });
  it("quien pide un desembolso no lo aprueba", () => {
    expect(bloqueoDesembolso("crios", "crios")).toBe("pidio_el_desembolso");
    expect(bloqueoDesembolso("crios", "vortiz")).toBeNull();
  });
});

describe("permisos", () => {
  it("fiscalización solo lee y exporta", () => {
    expect(PERMISOS_POR_ROL.fiscalizacion).toEqual(["fiscalizacion.ver", "fiscalizacion.exportar"]);
    const persona = { clave: "fiscal.01" as const, nombre: "fiscal.01", iniciales: "F1", rol: "fiscalizacion" as const, rolTexto: "" };
    expect(esSoloLectura({ persona })).toBe(true);
    expect(tienePermiso({ permisos: PERMISOS_POR_ROL.fiscalizacion }, "perfiles.decidir")).toBe(false);
  });
  it("ningún rol del equipo exporta como la autoridad", () => {
    for (const rol of ["operaciones", "finanzas", "moderacion", "cumplimiento", "superadministrador"] as const) {
      expect(PERMISOS_POR_ROL[rol]).not.toContain("fiscalizacion.exportar");
    }
  });
  it("En vivo lo reparte el servidor: con los datos de ejemplo nadie lo tiene", () => {
    for (const permisos of Object.values(PERMISOS_POR_ROL)) {
      expect(permisos).not.toContain("en_vivo.ver");
      expect(permisos).not.toContain("en_vivo.cortar");
    }
  });
  it("coincide con la matriz de A11", () => {
    const tiene = (rol: keyof typeof PERMISOS_POR_ROL, p: Parameters<typeof tienePermiso>[1]) => tienePermiso({ permisos: PERMISOS_POR_ROL[rol] }, p);
    // Pedir desembolsos: Operaciones, Finanzas y superadministrador.
    expect(["operaciones", "finanzas", "superadministrador"].every((r) => tiene(r as "finanzas", "finanzas.pedir"))).toBe(true);
    expect(tiene("cumplimiento", "finanzas.pedir")).toBe(false);
    // Aprobar desembolsos: solo Finanzas y superadministrador.
    expect(tiene("finanzas", "finanzas.aprobar") && tiene("superadministrador", "finanzas.aprobar")).toBe(true);
    expect(tiene("operaciones", "finanzas.aprobar") || tiene("cumplimiento", "finanzas.aprobar")).toBe(false);
    // Pedir y aprobar devoluciones: Finanzas, Cumplimiento y superadministrador.
    expect(tiene("cumplimiento", "finanzas.devolver") && !tiene("operaciones", "finanzas.devolver")).toBe(true);
    // Cerrar entregas y confirmar sorteos: Operaciones y superadministrador.
    expect(tiene("operaciones", "entregas.cerrar") && !tiene("cumplimiento", "entregas.cerrar")).toBe(true);
    expect(tiene("operaciones", "sorteos.confirmar") && !tiene("cumplimiento", "sorteos.confirmar")).toBe(true);
    // Exportar: Finanzas, Cumplimiento y superadministrador; Operaciones no.
    expect(tiene("operaciones", "bitacora.exportar")).toBe(false);
    expect(tiene("cumplimiento", "bitacora.exportar") && tiene("finanzas", "bitacora.exportar")).toBe(true);
    // Porcentajes y loterías: Finanzas y Cumplimiento proponen; el superadministrador guarda y aprueba.
    expect(tiene("finanzas", "configuracion.proponer") && !tiene("finanzas", "configuracion.editar")).toBe(true);
    expect(tiene("superadministrador", "configuracion.aprobar") && !tiene("cumplimiento", "configuracion.aprobar")).toBe(true);
    // Consultar la fiscalización: Cumplimiento (ver) y superadministrador.
    expect(tiene("cumplimiento", "fiscalizacion.ver") && tiene("superadministrador", "fiscalizacion.ver")).toBe(true);
    expect(tiene("operaciones", "fiscalizacion.ver") || tiene("finanzas", "fiscalizacion.ver")).toBe(false);
    // Sancionar: Moderación, Cumplimiento y superadministrador (y Operaciones, ver A14 y A15).
    expect(tiene("cumplimiento", "sanciones.decidir") && tiene("operaciones", "sanciones.decidir")).toBe(true);
    expect(tiene("finanzas", "sanciones.decidir")).toBe(false);
  });
});

import { cifrasDe, cifrasVisibles, numeroGanador, tamanoPorValidar } from "./tamano";
import { boleto } from "../locales/formato";

describe("tamaños de rifa", () => {
  const premio = { numero: "4058", serie: "117" };
  it("el ganador sale de las últimas cifras según el tamaño", () => {
    expect(numeroGanador(100, premio)).toEqual({ ok: true, numero: "58" });
    expect(numeroGanador(1_000, premio)).toEqual({ ok: true, numero: "058" });
    expect(numeroGanador(10_000, premio)).toEqual({ ok: true, numero: "4058" });
    expect(numeroGanador(100_000, premio)).toEqual({ ok: true, numero: "74058" });
  });
  it("pide número de cuatro cifras y serie de tres", () => {
    expect(numeroGanador(1_000, { numero: "458", serie: "117" })).toEqual({ ok: false, error: "numero_invalido" });
    expect(numeroGanador(1_000, { numero: "4058", serie: "17" })).toEqual({ ok: false, error: "serie_invalida" });
  });
  it("tamaños más grandes no tienen regla todavía", () => {
    expect(numeroGanador(1_000_000, premio)).toEqual({ ok: false, error: "tamano_sin_regla" });
  });
  it("los boletos se muestran con todas sus cifras", () => {
    expect(cifrasDe(100)).toBe(2);
    expect(cifrasVisibles(100)).toBe(4);
    expect(cifrasVisibles(100_000)).toBe(5);
    expect(boleto(58, 100)).toBe("0058");
    expect(boleto(7431, 100_000)).toBe("07431");
  });
  it("100.000 está por validar", () => {
    expect(tamanoPorValidar(1_000)).toBe(false);
    expect(tamanoPorValidar(100_000)).toBe(true);
  });
});

import { cierreDeVentas, sumarDiasHabiles } from "./dias-habiles";
import { FESTIVOS_EJEMPLO } from "../datos/ejemplo/parametros";

describe("días hábiles (A-01)", () => {
  it("el cierre es el día hábil anterior al sorteo, a las 23:00", () => {
    // Viernes 15/01/2027 23:00 → jueves 14/01/2027 23:00.
    expect(cierreDeVentas("2027-01-15T23:00:00-05:00", FESTIVOS_EJEMPLO)).toBe("2027-01-14T23:00:00-05:00");
    // Sábado 05/12/2026 → viernes 04/12/2026.
    expect(cierreDeVentas("2026-12-05T22:40:00-05:00", FESTIVOS_EJEMPLO)).toBe("2026-12-04T23:00:00-05:00");
    // Martes 12/01/2027, después del lunes festivo 11/01 → viernes 08/01/2027.
    expect(cierreDeVentas("2027-01-12T23:00:00-05:00", FESTIVOS_EJEMPLO)).toBe("2027-01-08T23:00:00-05:00");
  });
  it("5 días hábiles saltan fines de semana y festivos", () => {
    // Jueves 03/12/2026 + 5 hábiles (04, 07, 09, 10 y 11; el 08/12 es festivo) → viernes 11/12/2026.
    expect(sumarDiasHabiles("2026-12-03", 5, FESTIVOS_EJEMPLO)).toBe("2026-12-11");
  });
});
