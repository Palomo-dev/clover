/** Lógica del respaldo de entrega. Nunca se le dice seguro ni póliza, salvo para negarlo o hablar de la de una aseguradora. */
import { formatearFecha, formatearPesos, pasosDelCaso, type CasoRespaldoRifa, type Respaldo, type RespaldoDeRifa, type Rifador } from "@clover/datos-rifadores";
import { leerFecha } from "../f6/logica";
import type { Paso } from "../f6/partes";

export const NO_ES_SEGURO = "No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.";

/** Con qué se puede publicar: `firma` (falta), `poliza` (la revisa el equipo), `tope` (el premio lo pasa) o nada pendiente. */
export function pendienteDe(r: Respaldo | null): "firma" | "poliza" | "tope" | null {
  if (!r || r.cumple) return null;
  if (r.poliza && r.poliza.estado !== "Rechazada") return "poliza";
  return r.topeSuperado ? "tope" : "firma";
}

/** Lo que va bajo «Respaldo de entrega» en una fila. */
export function detalleRespaldo(r: Respaldo): string {
  const p = pendienteDe(r);
  if (r.poliza?.estado === "Rechazada") return "No pudimos aceptar tu póliza";
  if (p === "poliza") return "Estamos revisando tu póliza";
  if (p === "tope") return r.topePedido ? "Te escribirá una persona de Clover" : "Tu premio pasa el tope";
  if (r.cumple === "poliza") return `Póliza ${r.poliza?.numero ?? "aceptada"}`;
  return `${r.codigo} · ${r.estado === "activo" ? "activo" : r.cumple ? "firmado, se activa al publicar" : "falta tu firma"}`;
}

/** Quién firma y en calidad de qué. */
export function firmanteDe(r: Respaldo, rifador?: Rifador | null): { nombre: string; calidad?: string } | null {
  const representante = rifador?.tipoPersona === "juridica" ? rifador.representante?.nombre : undefined;
  const nombre = r.compromiso.firmante ?? representante ?? rifador?.nombre;
  if (!nombre) return null;
  return { nombre, ...(representante && nombre === representante ? { calidad: "Representante legal" } : {}) };
}

const dia = (i: string) => formatearFecha(i.slice(0, 10));

/** «Se venció el plazo» … «Cuenta final», con lo que el servidor diga del caso. */
export function pasosCaso(r: RespaldoDeRifa, caso: CasoRespaldoRifa): Paso[] {
  const hechos = pasosDelCaso(caso);
  const debes = caso.cuenta?.debes ?? 0;
  const pasos: { titulo: string; texto?: string }[] = [
    { titulo: "Se venció el plazo", texto: dia(r.entregarHasta ?? caso.pedido) },
    { titulo: hechos > 1 ? "Clover te llamó" : "Clover te llama", ...(hechos > 1 ? {} : { texto: "Ten a la mano los datos de la entrega" }) },
    { titulo: hechos > 2 ? "Clover compró el premio" : "Clover compra el premio", ...(caso.estado === "espera_ganador" ? { texto: "Quien ganó decide si acepta uno equivalente" } : {}) },
    { titulo: "Se entrega a quien ganó", texto: "Con acta y fotos" },
    { titulo: "Cuenta final", texto: debes > 0 ? `Debes ${formatearPesos(debes)}` : "Te devolvemos lo que sobre" },
  ];
  return pasos.map((p, i) => ({ ...p, estado: i < hechos ? "hecho" : i === hechos ? "actual" : "pendiente" }));
}

export interface FormularioPoliza {
  aseguradora: string;
  numero: string;
  /** Solo cifras. */
  valor: string;
  vigencia: string;
}
export type CampoPoliza = "archivo" | keyof FormularioPoliza;

/** Lo que falta o no cuadra en la póliza de una aseguradora, con el mínimo que debe cubrir y hasta cuándo. */
export function revisarPoliza(f: FormularioPoliza, archivo: "falta" | "subiendo" | "lista", premio: number, minima: string): Partial<Record<CampoPoliza, string>> {
  const e: Partial<Record<CampoPoliza, string>> = {};
  const cubre = Number(f.valor) || 0;
  const hasta = leerFecha(f.vigencia);
  if (archivo === "falta") e.archivo = "Sube la póliza en PDF.";
  else if (archivo === "subiendo") e.archivo = "Espera a que termine de subir la póliza.";
  if (!f.aseguradora.trim()) e.aseguradora = "Escribe el nombre de la aseguradora.";
  if (!f.numero.trim()) e.numero = "Escribe el número de póliza.";
  if (!cubre) e.valor = "Escribe cuánto cubre la póliza.";
  else if (cubre < premio) e.valor = `Cubre ${formatearPesos(cubre)}. Debe cubrir al menos ${formatearPesos(premio)}.`;
  if (!hasta) e.vigencia = "Escribe hasta cuándo está vigente: DD/MM/AAAA.";
  else if (hasta < minima) e.vigencia = `Debe estar vigente al menos hasta el ${formatearFecha(minima)}.`;
  return e;
}
