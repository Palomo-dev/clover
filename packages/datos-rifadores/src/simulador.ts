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
 * - Gastos de administración (Coljuegos 2025, A-21): % de los derechos, solo si el parámetro existe.
 * - Impuesto de timbre (A-21): % de los derechos cuando superan el umbral, solo si el parámetro existe.
 *   Los dos siguen a los derechos: se pagan por adelantado sobre los derechos del total emitido y se
 *   ajustan al cerrar sobre los derechos de lo vendido (supuesto hasta que la API publique su cálculo).
 *
 * - Nivel «Verificada por Clover» (`Porcentajes.sinPagoPrevio`): no se paga nada por adelantado; no hay derechos,
 *   póliza ni devoluciones, y la comisión de lo vendido se descuenta del desembolso.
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
  /** Solo si el parámetro existe (A-21). */
  gastosAdministracion?: Pesos;
  /** Solo si el parámetro existe y los derechos pasan el umbral (A-21). */
  timbre?: Pesos;
  total: Pesos;
}

/** Gastos de administración y timbre sobre unos derechos, según los parámetros que haya (A-21). */
export function cargosSobreDerechos(derechos: Pesos, porcentajes: Porcentajes): { gastosAdministracion?: Pesos; timbre?: Pesos } {
  const r: { gastosAdministracion?: Pesos; timbre?: Pesos } = {};
  if (porcentajes.gastosAdministracion) r.gastosAdministracion = aplicarPorcentaje(derechos, porcentajes.gastosAdministracion.valor);
  if (porcentajes.timbre) r.timbre = derechos > porcentajes.timbre.umbral ? aplicarPorcentaje(derechos, porcentajes.timbre.valor) : 0;
  return r;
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
  /** Gastos de administración y timbre ajustados a lo vendido, y lo que se devuelve (A-21; solo si hay parámetro). */
  cargosAjustados?: { gastosAdministracion?: Pesos; timbre?: Pesos };
  devolucionCargos?: Pesos;
  /** Sin pago previo: comisión que se descuenta de las ventas. */
  comisionDescontada?: Pesos;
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
  if (porcentajes.sinPagoPrevio) return { derechos: 0, comision: 0, poliza: 0, total: 0 };
  const derechos = aplicarPorcentaje(total, porcentajes.derechos.valor);
  const comision = aplicarPorcentaje(total, porcentajes.comision.valor);
  const poliza = entrada.polizaPropia ? 0 : aplicarPorcentaje(entrada.valorPremio, porcentajes.poliza.valor);
  const cargos = cargosSobreDerechos(derechos, porcentajes);
  const extra = (cargos.gastosAdministracion ?? 0) + (cargos.timbre ?? 0);
  return { derechos, comision, poliza, ...cargos, total: derechos + comision + poliza + extra };
}

/** Escenario de cierre con `vendidos` boletos, dado lo pagado por adelantado. */
export function calcularEscenario(entrada: EntradaSimulador, vendidos: number, adelanto = calcularAdelanto(entrada)): Escenario {
  const { porcentajes } = entrada;
  const ventas = vendidos * entrada.precio;
  const pasarela = aplicarPorcentaje(ventas, porcentajes.pasarela.valor);
  const comisionAjustada = aplicarPorcentaje(ventas, porcentajes.comision.valor);
  if (porcentajes.sinPagoPrevio) {
    const desembolso = ventas - pasarela - comisionAjustada;
    return {
      vendidos,
      porcentajeVendido: entrada.boletos > 0 ? Math.round((vendidos * 1000) / entrada.boletos) / 10 : 0,
      ventas,
      pasarela,
      derechosAjustados: 0,
      devolucionDerechos: 0,
      comisionAjustada,
      devolucionComision: 0,
      comisionDescontada: comisionAjustada,
      desembolso,
      teQuedan: desembolso,
      ganancia: desembolso - entrada.valorPremio,
    };
  }
  const derechosAjustados = aplicarPorcentaje(ventas, porcentajes.derechos.valor);
  const devolucionDerechos = adelanto.derechos - derechosAjustados;
  const devolucionComision = adelanto.comision - comisionAjustada;
  const conCargos = adelanto.gastosAdministracion !== undefined || adelanto.timbre !== undefined;
  const cargosAjustados = conCargos ? cargosSobreDerechos(derechosAjustados, porcentajes) : undefined;
  const devolucionCargos = conCargos
    ? (adelanto.gastosAdministracion ?? 0) + (adelanto.timbre ?? 0) - (cargosAjustados?.gastosAdministracion ?? 0) - (cargosAjustados?.timbre ?? 0)
    : 0;
  const desembolso = ventas - pasarela + devolucionDerechos + devolucionComision + devolucionCargos;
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
    ...(cargosAjustados ? { cargosAjustados, devolucionCargos } : {}),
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
 * Mensaje del aviso del premio mínimo (R8, variante de error). `null` si cumple.
 * Texto de `diseno/rifa/COMUN.md`.
 */
export function avisoPremioMinimo(r: ResultadoSimulador, valorPremio: Pesos, formatear: (p: Pesos) => string): string | null {
  if (r.cumplePremioMinimo) return null;
  return `Con este precio, el premio debe valer al menos ${formatear(r.premioMinimo)}. El tuyo vale ${formatear(valorPremio)}. Baja el precio o la cantidad de boletos.`;
}
