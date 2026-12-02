import { describe, expect, it } from "vitest";
import {
  aDia, aIso, cambiosSinGuardar, codificarObjeto, filtrosBitacora, filtrosExportacionBitacora, filtrosFiscal, leerObjeto,
  parametrosFiltroBitacora, parametrosSinGuardar, primeroDelMesSiguiente, resumenCambio, resumenFiltrosBitacora, textosFiltroBitacora,
  todos, urlLista,
} from "./filtros";

describe("fechas", () => {
  it("acepta DD/MM/AAAA y AAAA-MM-DD y rechaza fechas que no existen", () => {
    expect(aIso("04/12/2026")).toBe("2026-12-04");
    expect(aIso("4/1/2027")).toBe("2027-01-04");
    expect(aIso("2026-12-01")).toBe("2026-12-01");
    expect(aIso("31/02/2026")).toBeUndefined();
    expect(aIso("mañana")).toBeUndefined();
    expect(aDia("2026-12-04")).toBe("04/12/2026");
  });

  it("la vigencia por omisión es el primer día del mes siguiente", () => {
    expect(primeroDelMesSiguiente("2026-12-04")).toBe("2027-01-01");
    expect(primeroDelMesSiguiente("2026-03-15")).toBe("2026-04-01");
  });
});

describe("URL con listas", () => {
  it("lee repetidos y con coma, y reemplaza o borra claves", () => {
    expect(todos({ tipo: ["desembolso", "ingreso,exportacion"] }, "tipo")).toEqual(["desembolso", "ingreso", "exportacion"]);
    expect(urlLista("/bitacora", { tipo: ["a", "b"], id: "BT-1", pagina: "2" }, { id: undefined, pagina: 3 })).toBe("/bitacora?tipo=a&tipo=b&pagina=3");
    expect(urlLista("/configuracion", { cat: "x:true" }, { cat: [] })).toBe("/configuracion");
  });
});

describe("filtros de la bitácora (A10)", () => {
  it("por omisión toma 01/12/2026 – 04/12/2026 y no marca filtros activos", () => {
    const f = filtrosBitacora({});
    expect(f.filtro).toEqual({ desde: "2026-12-01", hasta: "2026-12-04" });
    expect(f.pagina).toBe(1);
    expect(f.activos).toBe(false);
    expect(resumenFiltrosBitacora(f.filtro)).toBe("Rifa: Todas · Usuario: Todos · Tipo de acción: Todas · Origen: Todos");
  });

  it("lee rifa, usuario, tipos y orígenes, y descarta valores que no existen", () => {
    const f = filtrosBitacora({ rifa: "rf-00144", quien: "dcardenas", tipo: ["desembolso", "inventado"], origen: "persona,regla", desde: "02/12/2026", pagina: "3" });
    expect(f.filtro).toEqual({ desde: "2026-12-02", hasta: "2026-12-04", rifa: "RF-00144", quien: "dcardenas", tipos: ["desembolso"], origenes: ["persona", "regla"] });
    expect(f.pagina).toBe(3);
    expect(f.activos).toBe(true);
    expect(textosFiltroBitacora(f.filtro)).toEqual({
      rifa: "Rifa: RF-00144", usuario: "Usuario: dcardenas", tipos: "Tipo de acción: Desembolso", origenes: "Origen: 2",
      codigo: "Código de usuario: Todos", eventos: "Evento: Todos",
    });
    expect(parametrosFiltroBitacora(f.filtro)).toEqual([["rifa", "RF-00144"], ["quien", "dcardenas"], ["tipo", "desembolso"], ["origen", "persona"], ["origen", "regla"]]);
  });

  it("la exportación lee los mismos filtros sin el rango", () => {
    const sp = new URLSearchParams("formato=csv&desde=01/12/2026&hasta=04/12/2026&aplicar=si&tipo=exportacion&quien=laura.r");
    expect(filtrosExportacionBitacora(sp)).toEqual({ quien: "laura.r", tipos: ["exportacion"] });
  });
});

describe("filtros de fiscalización (A12)", () => {
  it("va de 01/10/2026 a hoy y solo acepta loterías conocidas", () => {
    const f = filtrosFiscal({ loteria: "cali", q: "RF-00144" }, "2026-12-04");
    expect(f.filtro).toEqual({ desde: "2026-10-01", hasta: "2026-12-04", busqueda: "RF-00144" });
    expect(f.activos).toBe(true);
    expect(filtrosFiscal({ loteria: "medellin" }, "2026-12-04").filtro.loteria).toBe("medellin");
  });
});

describe("configuración (A11)", () => {
  it("codifica y lee el objeto de un cambio", () => {
    for (const o of [
      { tipo: "ajuste", clave: "pasarela" },
      { tipo: "loteria", loteria: "boyaca", campo: "habilitada" },
      { tipo: "tamano", boletos: 100_000 },
    ] as const) {
      expect(leerObjeto(codificarObjeto(o))).toEqual(o);
    }
    expect(leerObjeto("ajuste:inventado")).toBeUndefined();
    expect(leerObjeto("loteria:medellin")).toEqual({ tipo: "loteria", loteria: "medellin", campo: "dia" });
  });

  const categorias = [
    { codigo: "deportes", nombre: "Deportes", habilitada: false },
    { codigo: "motos", nombre: "Motos y vehículos eléctricos nuevos", habilitada: true },
  ];
  const equipo = [{ clave: "jtorres" as const, nombre: "Julián Torres", rol: "operaciones" as const }];
  const rol = (r: string) => ({ operaciones: "Operaciones", cumplimiento: "Cumplimiento" })[r] ?? r;

  it("solo cuenta como sin guardar lo que difiere de lo guardado", () => {
    const c = cambiosSinGuardar({ cat: ["deportes:true", "motos:true", "deportes:false"], rol: "jtorres:cumplimiento" }, categorias, equipo);
    expect(c).toHaveLength(2);
    expect(resumenCambio(c[0]!, rol)).toBe("Categorías de premio · Deportes: Deshabilitada → Habilitada");
    expect(resumenCambio(c[1]!, rol)).toBe("Personas del equipo · Julián Torres: Operaciones → Cumplimiento");
    expect(parametrosSinGuardar(c)).toEqual({ cat: ["deportes:true"], rol: ["jtorres:cumplimiento"] });
  });

  it("ignora categorías o personas que no existen", () => {
    expect(cambiosSinGuardar({ cat: "armas:true", rol: "nadie:finanzas" }, categorias, equipo)).toEqual([]);
  });
});
