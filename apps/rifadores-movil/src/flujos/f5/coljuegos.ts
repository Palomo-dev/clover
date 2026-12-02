/**
 * Cambios de la norma de Coljuegos 2025 que tocan el flujo de crear rifa (docs/coljuegos/PLAN.md):
 * - A-01: el cierre de ventas lo da la API (`cierreVentas` del borrador o de la rifa); la app no lo calcula.
 * - A-16: los días mínimos del sorteo se cuentan desde la solicitud de autorización (radicación).
 * - A-13: los documentos (evidencias y póliza) van solo en los tipos de `LIMITES_ARCHIVO`.
 * Todo plazo y tipo de archivo sale de las reglas o del paquete; aquí no hay cifras escritas a mano.
 */
import { useEffect, useState } from "react";
import {
  LIMITES_ARCHIVO,
  capitalizar,
  cifrasEnPalabras,
  formatearFecha,
  formatearHora,
  horaCierreVentas,
  validarArchivo,
  type BorradorRifa,
  type FechaISO,
  type InstanteISO,
  type OrigenParametro,
  type PropositoArchivo,
  type ReglasRifa,
} from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import type { EstadoCarga } from "./almacen";

// ---------------------------------------------------------------- A-01 · Cierre de ventas

export interface TextoCierre {
  /** «14/01/2027 · 23:00», o `null` si aún no hay fecha de cierre. */
  valor: string | null;
  /** La regla en palabras. */
  detalle: string;
  /** Origen de la regla para el `ChipOrigen` («Regla legal» / «Supuesto»), si lo hay. */
  origen: OrigenParametro | null;
}

/** Relecturas del borrador mientras se guarda la fecha elegida (técnico, no es un plazo de la norma). */
const INTENTOS = 6;
const REINTENTO_MS = 800;

export const REGLA_DIA_HABIL ="Las ventas cierran el día hábil anterior al sorteo.";

/**
 * Texto del cierre de ventas según `reglas.cierreVentas.regla`. La fecha y hora salen de `cierre`
 * (lo que da la API). Solo con la regla anterior (`horas_antes`) y sin cierre de la API se calcula por horas.
 */
export function textoCierreVentas(
  reglas: ReglasRifa,
  { cierre, fechaSorteo, horaSorteo }: { cierre?: InstanteISO | null; fechaSorteo?: FechaISO | null; horaSorteo?: string | null },
): TextoCierre {
  const regla = reglas.cierreVentas?.regla;
  const origen = reglas.cierreVentas?.origen ?? null;
  const valor = cierre ? `${formatearFecha(cierre)} · ${formatearHora(cierre)}` : null;
  if (regla === "horas_antes") {
    // API anterior (`cierre_ventas_horas_antes`): se mantiene el cálculo por horas mientras la API no dé el cierre.
    const horas = reglas.horasCierreAntesDelSorteo;
    const calculado = fechaSorteo && horaSorteo ? `${formatearFecha(fechaSorteo)} · ${horaCierreVentas(horaSorteo, horas)}` : null;
    return { valor: valor ?? calculado, detalle: `${capitalizar(cifrasEnPalabras(horas))} horas antes del sorteo.`, origen: origen ?? "supuesto" };
  }
  if (regla === "dia_habil_anterior") return { valor, detalle: REGLA_DIA_HABIL, origen };
  return { valor, detalle: "La fecha y la hora del cierre las da Clover según la norma.", origen };
}

/**
 * Cierre de ventas del borrador tal como lo devuelve el repositorio para la lotería y la fecha elegidas.
 * `useBorrador()` solo adopta el código de la rifa al guardar, no el `cierreVentas` que da la API; por eso se
 * vuelve a leer el borrador guardado y solo se usa si es de la misma fecha y lotería. Mientras el cambio no se haya
 * guardado (el guardado espera un momento tras cada cambio), se vuelve a leer unas pocas veces.
 */
export function useCierreBorrador(borrador: BorradorRifa | null, guardando: boolean): InstanteISO | undefined {
  const repo = useRepositorio();
  const clave = borrador?.fechaSorteo && borrador.loteria ? `${borrador.loteria}|${borrador.fechaSorteo}` : null;
  const [leido, setLeido] = useState<{ clave: string; cierre?: InstanteISO } | null>(null);
  useEffect(() => {
    if (!clave || guardando) return;
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | null = null;
    const leer = (intentos: number) => {
      repo
        .obtenerBorrador()
        .then((b) => {
          if (!vivo) return;
          if (b?.fechaSorteo && `${b.loteria ?? ""}|${b.fechaSorteo}` === clave) setLeido({ clave, ...(b.cierreVentas ? { cierre: b.cierreVentas } : {}) });
          else if (intentos > 0) espera = setTimeout(() => leer(intentos - 1), REINTENTO_MS);
        })
        .catch(() => undefined);
    };
    leer(INTENTOS);
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
    };
  }, [repo, clave, guardando]);
  // El borrador ya trae el cierre cuando el guardado lo devolvió; la relectura queda como respaldo.
  if (borrador?.cierreVentas && clave) return borrador.cierreVentas;
  return clave && leido?.clave === clave ? leido.cierre : undefined;
}

// ---------------------------------------------------------------- A-16 · Días desde la solicitud

/** Días que el calendario deja entre hoy y el sorteo: los mínimos de ley más la revisión esperada, si viene. */
export function diasAntesDelSorteo(reglas: ReglasRifa): number {
  return reglas.diasMinimosSorteo + (reglas.diasRevisionEsperados ?? 0);
}

// ---------------------------------------------------------------- A-13 · Documentos solo en PDF

const MIME: Record<string, string> = { PDF: "application/pdf", JPG: "image/jpeg", PNG: "image/png", WEBP: "image/webp", MP4: "video/mp4", MOV: "video/quicktime" };

/** Tipos MIME que se le piden a `expo-document-picker` para un propósito. */
export function tiposSelector(proposito: PropositoArchivo): string[] {
  return LIMITES_ARCHIVO[proposito].tipos.map((t) => MIME[t]).filter((t): t is string => Boolean(t));
}

/** El propósito admite fotos (cámara y galería). Con «Solo PDF» solo se elige un archivo. */
export function admiteImagenes(proposito: PropositoArchivo): boolean {
  return LIMITES_ARCHIVO[proposito].tipos.some((t) => ["JPG", "PNG", "WEBP"].includes(t));
}

/** Revisión previa con `validarArchivo` del paquete: estado de la carga y el mensaje que se muestra. */
export function revisarArchivo(
  proposito: PropositoArchivo,
  archivo: { nombre: string; tipo?: string | null; bytes: number },
): { estado: Extract<EstadoCarga, "error-formato" | "error-tamano">; mensaje: string } | null {
  const r = validarArchivo(proposito, { nombre: archivo.nombre, tamano: archivo.bytes, ...(archivo.tipo ? { tipo: archivo.tipo } : {}) });
  if (!r) return null;
  return { estado: r.codigo === "TIPO_NO_PERMITIDO" ? "error-formato" : "error-tamano", mensaje: r.mensaje };
}
