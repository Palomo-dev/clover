/**
 * Los pasos de crear rifa. Un solo premio son 6; con garantía aparte (los combos y las rifas con cinco garantías), 7.
 * `guarda` es el número con el que queda en el borrador del servidor: «Dónde se vende» y «Sorteo» comparten el 3.
 */
import type { BorradorRifa } from "@clover/datos-rifadores";
import { guardarPreferencia, leerPreferencia } from "@/datos/preferencias";

export type ClavePaso = "premio" | "numeros" | "donde" | "sorteo" | "evidencias" | "garantia" | "resumen";

interface Paso {
  clave: ClavePaso;
  nombre: string;
  ruta: "/crear-rifa/premio" | "/crear-rifa/numeros" | "/crear-rifa/donde" | "/crear-rifa/sorteo" | "/crear-rifa/evidencias" | "/crear-rifa/poliza" | "/crear-rifa/resumen";
  guarda: number;
}

const PASOS: readonly Paso[] = [
  { clave: "premio", nombre: "Premio", ruta: "/crear-rifa/premio", guarda: 1 },
  { clave: "numeros", nombre: "Números y precio", ruta: "/crear-rifa/numeros", guarda: 2 },
  { clave: "donde", nombre: "Dónde se vende", ruta: "/crear-rifa/donde", guarda: 3 },
  { clave: "sorteo", nombre: "Sorteo", ruta: "/crear-rifa/sorteo", guarda: 3 },
  { clave: "evidencias", nombre: "Evidencias", ruta: "/crear-rifa/evidencias", guarda: 4 },
  { clave: "garantia", nombre: "Garantía", ruta: "/crear-rifa/poliza", guarda: 5 },
  { clave: "resumen", nombre: "Revisa y paga", ruta: "/crear-rifa/resumen", guarda: 6 },
];

export const pasosDe = ({ combo, sinPago }: { combo: boolean; sinPago: boolean }): Paso[] =>
  PASOS.filter((p) => p.clave !== "garantia" || combo || !sinPago).map((p) => (p.clave === "resumen" && sinPago ? { ...p, nombre: "Revisa y envía" } : p));

export const rutaPaso = (clave: ClavePaso) => PASOS.find((p) => p.clave === clave)?.ruta ?? "/crear-rifa/premio";

type Guardado = Pick<BorradorRifa, "paso" | "lugar" | "fechaSorteo" | "nivelGarantias" | "combo"> & Partial<Pick<BorradorRifa, "id">>;

/** Recuerda en este teléfono el paso que se está viendo: el servidor solo sabe qué está completo. */
export function recordarPaso(id: string, clave: ClavePaso): void {
  const valor = `${id}|${clave}`;
  if (leerPreferencia("pasoBorrador") !== valor) guardarPreferencia("pasoBorrador", valor);
}

function pasoVisto(id: string): string | null {
  const [de, clave] = (leerPreferencia("pasoBorrador") ?? "").split("|");
  return de === id && clave ? clave : null;
}

/** «Paso 4 de 6»: en qué va un borrador y a dónde se vuelve. */
export function avanceDeBorrador(b: Guardado): { numero: number; total: number; ruta: Paso["ruta"] } {
  const sinPago = b.nivelGarantias !== "cinco_garantias";
  const pasos = pasosDe({ combo: Boolean(b.combo), sinPago });
  const guardado = Math.min(Math.max(b.paso, 1), 6);
  const clave: ClavePaso =
    guardado === 3 ? (b.lugar || b.fechaSorteo ? "sorteo" : "donde") : guardado === 6 || (guardado === 5 && !pasos.some((p) => p.clave === "garantia")) ? "resumen" : (PASOS.find((p) => p.guarda === guardado)?.clave ?? "premio");
  const hasta = Math.max(0, pasos.findIndex((p) => p.clave === clave));
  // Se vuelve a donde se salió, sin pasar de lo que ya está hecho en el servidor.
  const visto = b.id ? pasos.findIndex((p) => p.clave === pasoVisto(b.id ?? "")) : -1;
  const i = visto >= 0 ? Math.min(visto, hasta) : hasta;
  return { numero: i + 1, total: pasos.length, ruta: pasos[i]?.ruta ?? "/crear-rifa/premio" };
}
