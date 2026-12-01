/**
 * Simulador de costos de una rifa (R8, R12) y liquidación al cierre (R17).
 *
 * Reglas (diseno/rifa/COMUN.md, «Simulador y liquidación»):
 * - Derechos: % del total emitido, por adelantado; al cerrar se ajustan a lo vendido.
 * - Comisión: % de lo vendido, adelantada sobre el total emitido; se ajusta al cerrar.
 * - Póliza: % del valor del premio, por adelantado si se cotiza con la aseguradora aliada; no se devuelve.
 * - Pasarela: % de lo vendido, se descuenta de cada venta.
 * - Premio mínimo: % del total emitido.
 *
 * Los porcentajes SIEMPRE llegan como parámetro. Las cuentas se hacen en centésimas de
 * punto porcentual (2,9 % → 290) para no arrastrar errores de coma flotante.
 */
import type { Pesos, Porcentajes } from './tipos';

/** Aplica un porcentaje a un monto, redondeando al peso. */
export function aplicarPorcentaje(monto: Pesos, porcentaje: number): Pesos {
  const puntosBase = Math.round(porcentaje * 100);
  return Math.round((monto * puntosBase) / 10_000);
}

export interface EntradaSimulador {
  boletos: number;
  precio: Pesos;
  valorPremio: Pesos;
  /** true si el rifador sube su propia póliza (no paga la de la aliada). */
  polizaPropia?: boolean;
  porcentajes: Porcentajes;
  /** Porcentaje vendido del escenario parcial (por defecto 60, `ReglasRifa.escenarioParcial`). */
  escenarioParcial?: number;
}

export interface Adelanto {
  derechos: Pesos;
  comision: Pesos;
  poliza: Pesos;
  total: Pesos;
}

export interface Escenario {
  /** Boletos vendidos en el escenario. */
  vendidos: number;
  /** Porcentaje vendido, 0 a 100. */
  porcentajeVendido: number;
  ventas: Pesos;
  pasarela: Pesos;
  derechosAjustados: Pesos;
  devolucionDerechos: Pesos;
  comisionAjustada: Pesos;
  devolucionComision: Pesos;
  /** Lo que Clover le transfiere al cerrar. */
  desembolso: Pesos;
  /** Desembolso menos lo pagado por adelantado. */
  teQuedan: Pesos;
  /** Lo que le queda menos el valor del premio. */
  ganancia: Pesos;
}

export interface ResultadoSimulador {
  totalEmitido: Pesos;
  premioMinimo: Pesos;
  cumplePremioMinimo: boolean;
  /** Cuánto le falta al premio para llegar al mínimo (0 si cumple). */
  faltaAlPremio: Pesos;
  adelanto: Adelanto;
  siVendeTodo: Escenario;
  /** Escenario parcial (60 % por defecto). */
  siVende60: Escenario;
}

export function totalEmitido(boletos: number, precio: Pesos): Pesos {
  return boletos * precio;
}

export function premioMinimo(boletos: number, precio: Pesos, porcentajes: Porcentajes): Pesos {
  return aplicarPorcentaje(totalEmitido(boletos, precio), porcentajes.premioMinimo.valor);
}

export function calcularAdelanto(entrada: EntradaSimulador): Adelanto {
  const total = totalEmitido(entrada.boletos, entrada.precio);
  const { porcentajes } = entrada;
  const derechos = aplicarPorcentaje(total, porcentajes.derechos.valor);
  const comision = aplicarPorcentaje(total, porcentajes.comision.valor);
  const poliza = entrada.polizaPropia ? 0 : aplicarPorcentaje(entrada.valorPremio, porcentajes.poliza.valor);
  return { derechos, comision, poliza, total: derechos + comision + poliza };
}

/** Escenario de cierre con `vendidos` boletos, dado lo pagado por adelantado. */
export function calcularEscenario(entrada: EntradaSimulador, vendidos: number, adelanto = calcularAdelanto(entrada)): Escenario {
  const { porcentajes } = entrada;
  const ventas = vendidos * entrada.precio;
  const pasarela = aplicarPorcentaje(ventas, porcentajes.pasarela.valor);
  const derechosAjustados = aplicarPorcentaje(ventas, porcentajes.derechos.valor);
  const comisionAjustada = aplicarPorcentaje(ventas, porcentajes.comision.valor);
  const devolucionDerechos = adelanto.derechos - derechosAjustados;
  const devolucionComision = adelanto.comision - comisionAjustada;
  const desembolso = ventas - pasarela + devolucionDerechos + devolucionComision;
  const teQuedan = desembolso - adelanto.total;
  return {
    vendidos,
    porcentajeVendido: entrada.boletos > 0 ? Math.round((vendidos * 1000) / entrada.boletos) / 10 : 0,
    ventas,
    pasarela,
    derechosAjustados,
    devolucionDerechos,
    comisionAjustada,
    devolucionComision,
    desembolso,
    teQuedan,
    ganancia: teQuedan - entrada.valorPremio,
  };
}

/** Simulador completo de R8: adelanto, premio mínimo y los escenarios de vender todo o el 60 %. */
export function simular(entrada: EntradaSimulador): ResultadoSimulador {
  const total = totalEmitido(entrada.boletos, entrada.precio);
  const minimo = aplicarPorcentaje(total, entrada.porcentajes.premioMinimo.valor);
  const adelanto = calcularAdelanto(entrada);
  return {
    totalEmitido: total,
    premioMinimo: minimo,
    cumplePremioMinimo: entrada.valorPremio >= minimo,
    faltaAlPremio: Math.max(0, minimo - entrada.valorPremio),
    adelanto,
    siVendeTodo: calcularEscenario(entrada, entrada.boletos, adelanto),
    siVende60: calcularEscenario(entrada, Math.floor((entrada.boletos * (entrada.escenarioParcial ?? 60)) / 100), adelanto),
  };
}

/**
 * Mensaje del aviso del 40 % (R8, variante de error). `null` si cumple.
 * Texto de `diseno/rifa/COMUN.md`.
 */
export function avisoPremioMinimo(r: ResultadoSimulador, valorPremio: Pesos, formatear: (p: Pesos) => string): string | null {
  if (r.cumplePremioMinimo) return null;
  return `Con este precio, el premio debe valer al menos ${formatear(r.premioMinimo)}. El tuyo vale ${formatear(valorPremio)}. Baja el precio o la cantidad de boletos.`;
}
