/**
 * Lista de pantallas y estados del panel, por grupo de módulos. La usan `capturar.mts` y las láminas.
 * Los diálogos (`accion=`) que faltan salen solos de `inventario.json` (ver descubrir.mjs).
 */
import { existsSync, readFileSync } from "node:fs";
import { MARCO } from "./estados/marco.mts";
import { OPERACION } from "./estados/operacion.mts";
import { SORTEOS } from "./estados/sorteos.mts";
import { DINERO } from "./estados/dinero.mts";
import { CASOS } from "./estados/casos.mts";
import { CONTROL } from "./estados/control.mts";
import { MODERACION } from "./estados/moderacion.mts";
import { VIDEOS } from "./estados/videos.mts";
import { REPORTES } from "./estados/reportes.mts";
import { ASISTENTE } from "./estados/asistente.mts";
import { A, C, D, F, S, V, type Estado } from "./estados/tipos.mts";

export type { Estado };

const FIJOS: Estado[] = [...MARCO, ...OPERACION, ...SORTEOS, ...DINERO, ...CASOS, ...CONTROL, ...MODERACION, ...VIDEOS, ...REPORTES, ...ASISTENTE];

const CODIGO: Record<string, string> = {
  "/tablero": "A02", "/perfiles": "A03", "/rifas": "A04", "/autorizaciones": "A05", "/sorteos": "A06", "/sorteos/transmision": "TA2",
  "/sellado": "TA3", "/finanzas": "A07", "/entregas": "A08", "/reclamos": "A09", "/bitacora": "A10", "/configuracion": "A11",
  "/videos": "A13", "/reportes": "A14", "/sanciones": "A15", "/asistente": "A16",
};

const DUENO: Record<string, string> = { A02: A, A03: A, A04: A, A05: A, A06: A, TA3: V, A07: C, A08: A, A09: A, A10: A, A11: D, A12: F, A13: S, A14: S, A15: S, A16: S };

/** Carga y error de cada ruta, pintados dentro del marco real. */
const CARGA_Y_ERROR: Estado[] = Object.entries({ ...CODIGO, "/fiscalizacion/rifas": "A12" })
  .filter(([ruta]) => ruta !== "/sorteos/transmision")
  .flatMap(([ruta, codigo]) =>
    (["loading", "error"] as const).map((t) => ({
      nombre: `${codigo}-z-${t === "loading" ? "cargando" : "error"}`,
      persona: DUENO[codigo] ?? A,
      ruta,
      inyectar: `${ruta}|${t}`,
      completa: false,
    })),
  );

/** Diálogos y pestañas que descubrió el rastreador y no están en la lista fija. */
function descubiertos(): Estado[] {
  const archivo = new URL("./inventario.json", import.meta.url);
  if (!existsSync(archivo)) return [];
  const porPersona = JSON.parse(readFileSync(archivo, "utf8")) as Record<string, { firma: string; ruta: string }[]>;
  const firma = (ruta: string) => {
    const u = new URL(ruta, "http://x");
    const q = u.searchParams;
    return [u.pathname, q.get("pestana") ?? "", q.get("segmento") ?? "", q.get("accion") ?? ""].join("|");
  };
  const hay = new Set(FIJOS.map((f) => firma(f.ruta)));
  const nombres = new Set(FIJOS.map((f) => f.nombre));
  const salida: Estado[] = [];
  for (const [persona, lista] of Object.entries(porPersona)) {
    for (const { ruta } of lista) {
      const f = firma(ruta);
      if (hay.has(f)) continue;
      hay.add(f);
      const [camino = "", pestana, segmento, accion] = f.split("|");
      const codigo = CODIGO[camino] ?? (camino.startsWith("/fiscalizacion") ? `A12-${camino.split("/")[2]}` : "X");
      let nombre = [codigo, accion ? "dlg" : "tab", accion || pestana, accion ? pestana : segmento].filter(Boolean).join("-");
      if (nombres.has(nombre)) nombre += `-${persona.slice(0, 3)}`;
      nombres.add(nombre);
      salida.push({ nombre, persona, ruta, completa: !accion });
    }
  }
  return salida;
}

export const ESTADOS: Estado[] = [...FIJOS, ...descubiertos(), ...CARGA_Y_ERROR];
