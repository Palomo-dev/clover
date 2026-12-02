/**
 * Días hábiles de Colombia (lunes a viernes que no son festivo). Los festivos llegan de
 * `repo.festivos()` (`GET /calendario/festivos`); nunca se escriben en las pantallas.
 */
import type { Fecha, FechaHora, Festivo } from "../datos/tipos/comun";

const BOGOTA_MS = -5 * 3600_000;

/** «2026-12-04» del instante dado, en hora de Bogotá. */
export function diaDe(iso: FechaHora): Fecha {
  return new Date(new Date(iso).getTime() + BOGOTA_MS).toISOString().slice(0, 10);
}

export function esHabil(dia: Fecha, festivos: Festivo[]): boolean {
  const semana = new Date(`${dia}T12:00:00-05:00`).getUTCDay();
  return semana !== 0 && semana !== 6 && !festivos.some((f) => f.fecha === dia);
}

function moverDia(dia: Fecha, n: number): Fecha {
  const d = new Date(`${dia}T12:00:00-05:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Suma (o resta, con n negativo) días hábiles a una fecha. */
export function sumarDiasHabiles(dia: Fecha, n: number, festivos: Festivo[]): Fecha {
  let actual = dia;
  let faltan = Math.abs(n);
  const paso = n < 0 ? -1 : 1;
  while (faltan > 0) {
    actual = moverDia(actual, paso);
    if (esHabil(actual, festivos)) faltan -= 1;
  }
  return actual;
}

/**
 * Cierre de ventas (A-01, regla `dia_habil_anterior`): el día hábil anterior al día del
 * sorteo, a la misma hora del sorteo. El día del sorteo no se vende.
 */
export function cierreDeVentas(sorteo: FechaHora, festivos: Festivo[]): FechaHora {
  const hora = new Date(new Date(sorteo).getTime() + BOGOTA_MS).toISOString().slice(11, 19);
  return `${sumarDiasHabiles(diaDe(sorteo), -1, festivos)}T${hora}-05:00`;
}
