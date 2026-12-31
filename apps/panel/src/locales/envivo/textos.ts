/** Las frases de En vivo: cuántos miran, cuándo y en qué quedó cada uno. */
import type { DetalleEnVivo, FilaEnVivo } from "@/datos/tipos/servidor";
import { fecha, hora12, numero } from "@/locales/formato";

export const alAire = (x: Pick<FilaEnVivo, "estado">) => x.estado === "en_vivo" || x.estado === "reconectando";

const cuantos = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;

/** «3 al aire ahora · 1.373 personas viendo». */
export function resumenAhora(total: number, filas: FilaEnVivo[]): string {
  if (total === 0) return "Nadie al aire ahora";
  const viendo = filas.reduce((s, f) => s + f.conectados, 0);
  return `${numero(total)} al aire ahora · ${cuantos(viendo, "persona", "personas")} viendo`;
}

/** Cuánto lleva: «12 minutos», «1 hora y 5 minutos». */
export function lleva(desde: string, ahora: string): string {
  const min = Math.max(0, Math.floor((Date.parse(ahora) - Date.parse(desde)) / 60_000));
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "Acaba de salir";
  const [h, m] = [Math.floor(min / 60), min % 60];
  const minutos = m > 0 ? cuantos(m, "minuto", "minutos") : "";
  return [h > 0 ? cuantos(h, "hora", "horas") : "", minutos].filter(Boolean).join(" y ");
}

/** «6:30 p. m.»; de otro día, con la fecha. */
export const momento = (iso: string, ahora: string) => (fecha(iso) === fecha(ahora) ? hora12(iso) : `${hora12(iso)} del ${fecha(iso)}`);

/** «2 reportes: pide que le paguen por fuera de Clover». */
export function textoReportes(f: Pick<FilaEnVivo, "reportes" | "reporte">): string {
  if (f.reportes === 0) return "Sin reportes";
  const cual = f.reporte ? `: ${f.reporte.charAt(0).toLowerCase()}${f.reporte.slice(1)}` : "";
  return `${cuantos(f.reportes, "reporte", "reportes")}${cual}`;
}

export function cuandoSale(f: FilaEnVivo, ahora: string): string {
  if (f.estado === "programado") return f.programado ? momento(f.programado, ahora) : "—";
  if (!f.fin) return f.inicio ? `Salió a las ${momento(f.inicio, ahora)}` : "—";
  return `${f.estado === "cortado" ? "Cortado" : "Terminó"} a las ${momento(f.fin, ahora)}`;
}

export const GRABACION: Record<NonNullable<FilaEnVivo["grabacion"]>, string> = {
  lista: "Grabación guardada",
  procesando: "Grabación procesándose",
  sin_grabacion: "Sin grabación",
  borrada: "Grabación borrada",
};

export function comoVa(f: FilaEnVivo): string {
  if (f.estado === "programado") return f.recordatorios > 0 ? `Programado, ${cuantos(f.recordatorios, "recordatorio", "recordatorios")}` : "Programado";
  return f.grabacion ? GRABACION[f.grabacion] : "Sin grabación";
}

/** Bajo el título de la sala: «Al aire desde las 7:55 p. m.». */
export function desdeCuando(d: DetalleEnVivo, ahora: string): string {
  if (alAire(d)) return d.inicio ? `Al aire desde las ${momento(d.inicio, ahora)}` : "Al aire";
  if (d.estado === "programado") return d.programado ? `Sale a las ${momento(d.programado, ahora)}` : "Programado";
  return cuandoSale(d, ahora);
}

const FIN: Record<string, string> = {
  rifador: "Lo terminó el rifador",
  sin_senal: "Se fue la señal y no volvió",
  tiempo: "Llegó al tiempo máximo",
  rifa: "La rifa dejó de estar en venta",
  clover: "Lo cortó Clover",
};
export const porQueTermino = (motivo: string | undefined) => (motivo ? FIN[motivo] : undefined);

/** Qué pasa al cortar: nombra a las personas que lo están viendo. */
export function quePasaAlCortar(rifador: string, viendo: number): string {
  const ven = viendo === 0 ? "" : viendo === 1 ? " y la persona que lo mira ve que Clover lo cerró" : ` y las ${numero(viendo)} personas ven que Clover lo cerró`;
  return `${rifador} deja de transmitir${ven}. La grabación queda guardada para revisarla.`;
}
