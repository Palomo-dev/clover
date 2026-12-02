/**
 * TR1 · Tipo de sorteo al crear la rifa (amplía R9, `diseno/sorteo/p/TR1a…c.html`). Lógica pura: qué tipos se
 * ofrecen según el tamaño (`tiposPermitidos` del paquete) y la disponibilidad del número aleatorio
 * (`reglas.sorteoAleatorio`), los textos que dependen del catálogo de tamaños (ningún tamaño va escrito a mano)
 * y la validación del día y la hora del sorteo con número aleatorio.
 */
import {
  cifrasGanadoras,
  diasEntre,
  formatearCantidad,
  tamanosDisponibles,
  tiposPermitidos,
  type CantidadBoletos,
  type FechaISO,
  type ReglasRifa,
  type TipoSorteo,
} from "@clover/datos-rifadores";

export interface OpcionesTipoSorteo {
  /** Tipos que el tamaño permite (lotería solo hasta el tope del premio mayor). */
  permitidos: TipoSorteo[];
  loteria: boolean;
  /** El tamaño lo permite y el operador lo ofrece (`sorteoAleatorio.disponible`). */
  aleatorio: boolean;
  /** El número aleatorio todavía no está disponible (TR1c): la opción se ve apagada con «Pronto». */
  aleatorioPronto: boolean;
}

export function opcionesTipoSorteo(boletos: CantidadBoletos, reglas: ReglasRifa, forzarNoDisponible = false): OpcionesTipoSorteo {
  const permitidos = tiposPermitidos(boletos);
  const disponible = !forzarNoDisponible && reglas.sorteoAleatorio?.disponible === true;
  return {
    permitidos,
    loteria: permitidos.includes("loteria"),
    aleatorio: permitidos.includes("aleatorio") && disponible,
    aleatorioPronto: !disponible,
  };
}

/** El tipo que rige: el elegido si se puede; si no, la lotería y luego el aleatorio; `null` si ninguno se puede. */
export function tipoVigente(elegido: TipoSorteo | undefined, o: OpcionesTipoSorteo): TipoSorteo | null {
  const puede = (t: TipoSorteo) => (t === "loteria" ? o.loteria : o.aleatorio);
  if (elegido && puede(elegido)) return elegido;
  if (o.loteria) return "loteria";
  if (o.aleatorio) return "aleatorio";
  return null;
}

/** Tamaños del catálogo (los que se pueden usar en este entorno) que admiten lotería. */
export function tamanosConLoteria(reglas: ReglasRifa, ensayo: boolean): CantidadBoletos[] {
  return tamanosDisponibles(reglas.tamanos, ensayo)
    .map((t) => t.boletos)
    .filter((b) => tiposPermitidos(b).includes("loteria"));
}

/** Tamaños del catálogo que solo se pueden sortear con número aleatorio. */
export function tamanosSoloAleatorio(reglas: ReglasRifa, ensayo: boolean): CantidadBoletos[] {
  return tamanosDisponibles(reglas.tamanos, ensayo)
    .map((t) => t.boletos)
    .filter((b) => !tiposPermitidos(b).includes("loteria"));
}

/** «100, 1.000 o 10.000». */
export function listaCantidades(ns: CantidadBoletos[]): string {
  const t = ns.map(formatearCantidad);
  if (t.length <= 1) return t[0] ?? "";
  return `${t.slice(0, -1).join(", ")} o ${t[t.length - 1]}`;
}

/** Cifras del premio mayor de la lotería: las del tamaño más grande que todavía se sortea con lotería. */
export function cifrasPremioMayor(reglas: ReglasRifa): number {
  const conLoteria = reglas.tamanos.filter((t) => tiposPermitidos(t.boletos).includes("loteria"));
  return Math.max(0, ...conLoteria.map(cifrasGanadoras));
}

// ---------------------------------------------------------------- Día y hora (número aleatorio)

/** «05/02/2027» → «2027-02-05»; `null` si no es una fecha real. */
export function leerFechaTexto(texto: string): FechaISO | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** «20:00» o «8:30» → «20:00» / «08:30»; `null` si no es una hora. */
export function leerHoraTexto(texto: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(texto);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export interface ErroresDiaHora {
  fecha?: string;
  hora?: string;
}

/**
 * Valida el día y la hora del sorteo con número aleatorio: la fecha a más de `dias` días de hoy (los mismos que la
 * lotería: mínimos de ley más la revisión esperada, A-16) y la hora dentro de la ventana de `sorteoAleatorio`.
 */
export function validarDiaHora(
  { fecha, hora }: { fecha: string; hora: string },
  { hoy, dias, minimos, desde, hasta }: { hoy: FechaISO; dias: number; minimos: number; desde?: string; hasta?: string },
): ErroresDiaHora {
  const e: ErroresDiaHora = {};
  const f = leerFechaTexto(fecha);
  if (!fecha.trim()) e.fecha = "Escribe la fecha del sorteo.";
  else if (!f) e.fecha = "Escribe la fecha así: dd/mm/aaaa.";
  else if (diasEntre(hoy, f) <= dias) e.fecha = `Elige una fecha a más de ${minimos} días. Se cuentan desde la solicitud de autorización.`;
  const h = leerHoraTexto(hora);
  if (!hora.trim()) e.hora = "Escribe la hora.";
  else if (!h) e.hora = "Escribe la hora así: hh:mm.";
  else if ((desde && h < desde) || (hasta && h > hasta)) e.hora = `Entre las ${desde ?? "00:00"} y las ${hasta ?? "23:59"}.`;
  return e;
}

/** El sorteo con número aleatorio del borrador está completo y es válido. */
export function diaHoraValidos(
  b: { fechaSorteo?: FechaISO; horaSorteo?: string },
  limites: { hoy: FechaISO; dias: number; minimos: number; desde?: string; hasta?: string },
): boolean {
  if (!b.fechaSorteo || !b.horaSorteo) return false;
  const [a, m, d] = b.fechaSorteo.split("-");
  const e = validarDiaHora({ fecha: `${d}/${m}/${a}`, hora: b.horaSorteo }, limites);
  return !e.fecha && !e.hora;
}
