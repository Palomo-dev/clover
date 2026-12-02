/**
 * Cambios de Coljuegos (bloque a de docs/coljuegos/PLAN.md) en los datos de ejemplo del
 * grupo «Operación»: cierre un día hábil antes (A-01), inicio automático de la venta
 * (A-15), días mínimos desde la solicitud (A-16), estados de los números (A-10), ganador
 * no vendido (A-20) y reporte de boletería al cierre (A-22).
 *
 * Decisiones propias (los datos de la rifa todavía no traen estas fechas):
 * - `fecha_inicio_venta` pedida por el rifador = 14 días después de creada, a las 08:00.
 * - Cargue del acto de las rifas ya autorizadas en la semilla = 5 días hábiles después de
 *   la aprobación en A4, a las 10:00. Las que se autorizan en A5 usan la hora del registro.
 */
import type { Fecha, FechaHora, Parametros, Rifa } from "../../tipos/comun";
import type { CalendarioVenta, ConteoNumeros, PlazoMinimoSorteo, ReporteBoleteria } from "../../tipos/operacion";
import { cierreDeVentas, diaDe, sumarDiasHabiles } from "../../../reglas/dias-habiles";
import { boleto } from "../../../locales/formato";
import { FESTIVOS_EJEMPLO } from "../parametros";
import { alas, diasEntre, ms, sumarHoras } from "./utiles";

export const cierreVentasDe = (rifa: Rifa): FechaHora => cierreDeVentas(rifa.sorteo, FESTIVOS_EJEMPLO);

/** `fecha_inicio_venta` que pidió el rifador (decisión propia: creada + 14 días, 08:00). */
export function inicioPedidoDe(rifa: Rifa): FechaHora {
  const creada = rifa.creada ?? sumarHoras(rifa.sorteo, -24 * 45);
  const pedido = alas(diaDe(sumarHoras(creada, 24 * 14)), "08:00");
  const cierre = cierreVentasDe(rifa);
  return ms(pedido) < ms(cierre) ? pedido : sumarHoras(cierre, -24);
}

/** Cargue del acto de una rifa autorizada en la semilla: aprobación + 5 días hábiles, 10:00. */
export function actoDeSemilla(aprobada: FechaHora): FechaHora {
  return alas(sumarDiasHabiles(diaDe(aprobada), 5, FESTIVOS_EJEMPLO), "10:00");
}

export function calendarioVenta(rifa: Rifa, acto?: FechaHora): CalendarioVenta {
  const inicioPedido = inicioPedidoDe(rifa);
  return {
    inicioPedido,
    ...(acto ? { acto, inicio: ms(acto) > ms(inicioPedido) ? acto : inicioPedido } : {}),
    cierre: cierreVentasDe(rifa),
  };
}

/** ¿Se puede vender en este instante? Desde el inicio y hasta el cierre; nunca el día del sorteo. */
export function seVendeAhora(v: CalendarioVenta, ahora: FechaHora): boolean {
  return !!v.inicio && ms(ahora) >= ms(v.inicio) && ms(ahora) < ms(v.cierre);
}

export const diasMinimos = (p: Parametros): number => {
  const v = p.dias_minimos_sorteo?.valor;
  return typeof v === "number" ? v : 30;
};

/** A-16: «sorteo ≥ solicitud + días mínimos», en días calendario. */
export function plazoMinimo(
  solicitud: FechaHora, sorteo: FechaHora, minimo: number, desde: PlazoMinimoSorteo["desde"],
): PlazoMinimoSorteo {
  const dias = diasEntre(solicitud, sorteo);
  return { solicitud, desde, sorteo, dias, minimo, cumple: dias >= minimo };
}

/**
 * Números de una rifa por estado (A-10). `vendidos` son las ventas firmes; `anulados`
 * vuelven a estar disponibles mientras la venta sigue abierta y quedan «no vendida» al cierre.
 */
export function conteoNumeros(
  rifa: Rifa,
  ahora: FechaHora,
  opciones: {
    autorizada: boolean; venta?: CalendarioVenta; reservados?: number; ganador?: string; ganadorVendido?: boolean;
    /** Cuántos quedan sin vender según la lista del sorteo (manda sobre `rifa.vendidos`). */
    sinVender?: number;
  },
): ConteoNumeros {
  if (!opciones.autorizada) return {};
  const v = opciones.venta;
  const empezo = !!v?.inicio && ms(ahora) >= ms(v.inicio);
  const cerro = !!v && ms(ahora) >= ms(v.cierre);
  const libres = opciones.sinVender ?? rifa.boletos - rifa.vendidos;
  const vendidos = rifa.boletos - libres;
  if (!empezo) return { autorizado: rifa.boletos };
  if (!cerro) {
    const reservados = Math.min(opciones.reservados ?? 0, libres);
    return { disponible: libres - reservados, reservado: reservados, vendido: vendidos };
  }
  const c: ConteoNumeros = { vendido: vendidos, no_vendido: libres };
  if (opciones.ganador !== undefined) {
    c.ganador = 1;
    if (opciones.ganadorVendido) c.vendido = vendidos - 1;
    else c.no_vendido = libres - 1;
  }
  return c;
}

/** Lista de números sin vender (los que no están en `vendidos`), con todas sus cifras. */
export function reporteBoleteria(
  rifa: Rifa, generado: FechaHora, noVendidos: number[], anulados: number[] = [],
): ReporteBoleteria {
  const fuera = new Set(noVendidos);
  const todos = Array.from({ length: rifa.boletos }, (_, i) => i);
  return {
    generado,
    vendidas: todos.filter((n) => !fuera.has(n)).map((n) => boleto(n, rifa.boletos)),
    noVendidas: [...fuera].sort((a, b) => a - b).map((n) => boleto(n, rifa.boletos)),
    anuladas: [...anulados].sort((a, b) => a - b).map((n) => boleto(n, rifa.boletos)),
  };
}

/** Primer sorteo de la misma lotería a partir de `desde` (mismo día de la semana y hora). */
export function siguienteSorteo(sorteo: FechaHora, desde: Fecha): FechaHora {
  let s = sorteo;
  while (diaDe(s) < desde) s = sumarHoras(s, 24 * 7);
  return s;
}
