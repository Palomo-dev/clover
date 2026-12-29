/**
 * Cuentas del simulador de R8 (y del resumen de R12) listas para pintar. Todo sale de
 * `simular()` del paquete con los porcentajes de `repo.obtenerReglas()`; aquí solo se arman
 * los textos con los formatos de Clover.
 */
import {
  avisoPremioMinimo,
  capitalizar,
  cifrasEnPalabras,
  formatearBoleto,
  formatearCantidad,
  formatearPesos,
  formatearPorcentaje,
  simular,
  type BorradorRifa,
  type Porcentajes,
  type ReglasRifa,
  type ResultadoSimulador,
  type TamanoRifa,
} from "@clover/datos-rifadores";

export interface EntradaCuentas {
  boletos: number;
  precio: number | undefined;
  valorPremio: number | undefined;
  polizaPropia?: boolean;
  /** Un combo: cuántos premios lleva y el impuesto de quien gane, si lo paga quien rifa. */
  combo?: { premios: number; impuesto: number };
  reglas: ReglasRifa;
}

/** Precio máximo para que el premio cumpla el mínimo: valor ÷ (mínimo % × cantidad), en múltiplos de $ 100. */
export function precioMaximo(valorPremio: number, boletos: number, porcentajes: Porcentajes): number {
  const puntos = Math.round(porcentajes.premioMinimo.valor * 100);
  if (boletos <= 0 || puntos <= 0) return 0;
  return Math.floor((valorPremio * 100) / (puntos * boletos)) * 100;
}

const corto = (n: number, cifras: number) => formatearBoleto(n, cifras).replace(/^N\.º\s*/, "");

/** «Del 0000 al 0999. Ganan las tres últimas cifras del premio mayor.» */
export function ayudaCantidad(t: TamanoRifa): string {
  const rango = `Del ${corto(0, t.cifras)} al ${corto(t.boletos - 1, t.cifras)}.`;
  const r = t.regla;
  if (r.tipo === "ultimas-cifras") {
    return r.cifras >= t.cifras ? `${rango} Gana el número completo del premio mayor.` : `${rango} Ganan las ${cifrasEnPalabras(r.cifras)} últimas cifras del premio mayor.`;
  }
  const serie = r.cifrasSerie === 1 ? "la última cifra de la serie" : `las ${cifrasEnPalabras(r.cifrasSerie)} últimas cifras de la serie`;
  return `${rango} Gana ${serie} con las ${cifrasEnPalabras(r.cifrasNumero)} del premio mayor.`;
}

export function ayudaPrecio(valorPremio: number | undefined, boletos: number, porcentajes: Porcentajes, que: "premio" | "combo" = "premio"): string {
  if (!valorPremio) return "En pesos, sin centavos.";
  return `Con ${formatearCantidad(boletos)} boletos, el máximo para tu ${que} es ${formatearPesos(precioMaximo(valorPremio, boletos, porcentajes))}.`;
}

/** El mismo límite, dicho como error cuando lo que se cambió fue la cantidad. */
export function errorCantidad(valorPremio: number, boletos: number, porcentajes: Porcentajes, que: "premio" | "combo" = "premio"): string {
  return `Con ${formatearCantidad(boletos)} boletos, el precio máximo para tu ${que} es ${formatearPesos(precioMaximo(valorPremio, boletos, porcentajes))}.`;
}

export interface FilaCuenta {
  concepto: string;
  base?: string;
  valor: string;
  origen?: "ley" | "supuesto";
  /** Fila de total con separador encima. */
  total?: boolean;
  /** Dónde va en «Las cuentas». Sin grupo, solo sale en «Cómo se calcula». */
  grupo?: "entra" | "sale" | "cierre";
}

export interface CuentasR8 {
  listas: boolean;
  r: ResultadoSimulador | null;
  totalEmitido: string;
  baseTotal: string;
  premioMinimo: string;
  cumple: boolean;
  justo: boolean;
  falta: string;
  errorPrecio: string | null;
  adelanto: string;
  filasAdelanto: FilaCuenta[];
  /** «Derechos y comisión se ajustan…», con los cargos de A-21 si las reglas los traen. */
  notaAjuste: string;
  /** En un combo, lo que ya está descontado de «Te quedan». */
  despuesDe: string | null;
  todo: { titulo: string; base: string; teQuedan: string; ganancia: string; filas: FilaCuenta[] };
  parcial: { titulo: string; base: string; teQuedan: string; ganancia: string; filas: FilaCuenta[] };
  anuncio: string;
}

const pct = formatearPorcentaje;

/** Lo que se dice donde iría el pago previo en una rifa «Verificada por Clover». */
export const SIN_PAGO_PREVIO = "No pagas nada por adelantado. La comisión de Clover se descuenta de lo que vendas.";

/** «a, b y c» (o «e» delante de «i»). */
function enumerar(lista: readonly string[]): string {
  if (lista.length < 2) return lista[0] ?? "";
  const ultimo = lista[lista.length - 1] ?? "";
  return `${lista.slice(0, -1).join(", ")} ${/^h?i/i.test(ultimo) ? "e" : "y"} ${ultimo}`;
}

/** Lo que se ajusta a lo vendido al cerrar: derechos, comisión y, si las reglas los traen, los cargos de A-21. */
export function conceptosAjustables(p: Porcentajes): string[] {
  return ["derechos", "comisión", ...(p.gastosAdministracion ? ["gastos de administración"] : []), ...(p.timbre ? ["impuesto de timbre"] : [])];
}

/**
 * Filas de gastos de administración e impuesto de timbre (A-21), solo si las reglas traen el porcentaje.
 * `deTotal` es la base de los derechos en palabras («de los derechos» o «de $ 11.200.000 de derechos»).
 */
function filasCargos(p: Porcentajes, adelanto: ResultadoSimulador["adelanto"] | undefined, deDerechos: string, f: (n: number | undefined) => string): FilaCuenta[] {
  const filas: FilaCuenta[] = [];
  if (p.gastosAdministracion) {
    filas.push({
      concepto: "Gastos de administración",
      origen: p.gastosAdministracion.origen,
      base: `${pct(p.gastosAdministracion.valor)} ${deDerechos}`,
      valor: f(adelanto?.gastosAdministracion),
    });
  }
  if (p.timbre) {
    const aplica = Boolean(adelanto?.timbre);
    filas.push({
      concepto: "Impuesto de timbre",
      origen: p.timbre.origen,
      base:
        adelanto && !aplica
          ? `No aplica: los derechos no superan ${formatearPesos(p.timbre.umbral)}`
          : `${pct(p.timbre.valor)} ${deDerechos}, si superan ${formatearPesos(p.timbre.umbral)}`,
      valor: f(adelanto?.timbre),
    });
  }
  return filas;
}

/** Las cuentas de un borrador: en un combo manda la suma de los premios. */
export const cuentasDe = (b: BorradorRifa, boletos: number, reglas: ReglasRifa): CuentasR8 =>
  cuentasR8({
    boletos,
    precio: b.precio,
    valorPremio: b.premio.valor,
    polizaPropia: b.poliza?.modo === "propia",
    reglas,
    ...(b.combo ? { combo: { premios: b.combo.premios.length, impuesto: b.combo.gastos?.quienPaga === "rifador" ? b.combo.gastos.impuesto : 0 } } : {}),
  });

/** Cuentas de R8 con los textos exactos de `f5.md`. `precio` o `valorPremio` vacíos dejan «—». */
export function cuentasR8({ boletos, precio, valorPremio, polizaPropia, combo, reglas }: EntradaCuentas): CuentasR8 {
  const p = reglas.porcentajes;
  const listas = Boolean(precio && precio > 0 && valorPremio && valorPremio > 0);
  const r = listas
    ? simular({ boletos, precio: precio ?? 0, valorPremio: valorPremio ?? 0, porcentajes: p, polizaPropia: Boolean(polizaPropia), escenarioParcial: reglas.escenarioParcial })
    : null;
  const raya = "—";
  const f = (n: number | undefined) => (r && n !== undefined ? formatearPesos(n) : raya);
  const precioTxt = precio ? formatearPesos(precio) : raya;
  const adelantoTotal = r?.adelanto.total ?? 0;

  /** Devolución de gastos de administración y timbre al cerrar (A-21): lo pagado menos lo de los derechos ajustados. */
  const devolucionesCargos = (e: NonNullable<ResultadoSimulador["siVendeTodo"]>): FilaCuenta[] => {
    const a = r?.adelanto;
    const aj = e.cargosAjustados;
    if (!a || !aj) return [];
    const filas: FilaCuenta[] = [];
    if (p.gastosAdministracion && a.gastosAdministracion !== undefined) {
      const ajustado = aj.gastosAdministracion ?? 0;
      filas.push({
        concepto: "Te devolvemos gastos de administración",
        grupo: "entra" as const,
        origen: p.gastosAdministracion.origen,
        base: `Pagaste ${formatearPesos(a.gastosAdministracion)}; el ${pct(p.gastosAdministracion.valor)} de los derechos ajustados es ${formatearPesos(ajustado)}`,
        valor: formatearPesos(a.gastosAdministracion - ajustado, { signo: true }),
      });
    }
    if (p.timbre && a.timbre) {
      const ajustado = aj.timbre ?? 0;
      filas.push({
        concepto: "Te devolvemos impuesto de timbre",
        grupo: "entra" as const,
        origen: p.timbre.origen,
        base: `Pagaste ${formatearPesos(a.timbre)}; sobre los derechos ajustados es ${formatearPesos(ajustado)}`,
        valor: formatearPesos(a.timbre - ajustado, { signo: true }),
      });
    }
    return filas;
  };

  const escenario = (cual: "todo" | "parcial") => {
    const e = cual === "todo" ? r?.siVendeTodo : r?.siVende60;
    const vendidos = e?.vendidos ?? Math.floor((boletos * (cual === "todo" ? 100 : reglas.escenarioParcial)) / 100);
    const titulo = cual === "todo" ? "Si vendes todo" : `Si vendes el ${formatearPorcentaje(reglas.escenarioParcial)}`;
    const filas: FilaCuenta[] = e && p.sinPagoPrevio
      ? [
          { concepto: "Ventas", grupo: "entra", base: `${formatearCantidad(vendidos)} boletos × ${precioTxt}`, valor: formatearPesos(e.ventas) },
          { concepto: "Pasarela de pagos", grupo: "sale", origen: p.pasarela.origen, base: `${pct(p.pasarela.valor)} de lo vendido`, valor: formatearPesos(-e.pasarela) },
          { concepto: "Comisión Clover", grupo: "sale", origen: p.comision.origen, base: `${pct(p.comision.valor)} de lo vendido`, valor: formatearPesos(-e.comisionAjustada) },
          { concepto: "Te quedan", grupo: "cierre", valor: formatearPesos(e.teQuedan), total: true },
          { concepto: "Valor del premio", valor: formatearPesos(-(valorPremio ?? 0)) },
          { concepto: "Ganancia estimada", valor: formatearPesos(e.ganancia), total: true },
        ]
      : e
      ? [
          { concepto: "Ventas", grupo: "entra", base: `${formatearCantidad(vendidos)} boletos × ${precioTxt}`, valor: formatearPesos(e.ventas) },
          { concepto: "Pasarela de pagos", grupo: "sale", origen: p.pasarela.origen, base: `${pct(p.pasarela.valor)} de lo vendido`, valor: formatearPesos(-e.pasarela) },
          ...(e.devolucionDerechos === 0 && e.devolucionComision === 0 && (e.devolucionCargos ?? 0) === 0
            ? [{ concepto: `Ajuste de ${enumerar(conceptosAjustables(p))}`, base: "Ya pagaste lo justo", valor: formatearPesos(0) }]
            : [
                {
                  concepto: "Te devolvemos derechos",
                  grupo: "entra" as const,
                  origen: p.derechos.origen,
                  base: `Pagaste ${formatearPesos(r?.adelanto.derechos ?? 0)}; el ${pct(p.derechos.valor)} de lo vendido es ${formatearPesos(e.derechosAjustados)}`,
                  valor: formatearPesos(e.devolucionDerechos, { signo: true }),
                },
                {
                  concepto: "Te devolvemos comisión",
                  grupo: "entra" as const,
                  origen: p.comision.origen,
                  base: `Pagaste ${formatearPesos(r?.adelanto.comision ?? 0)}; el ${pct(p.comision.valor)} de lo vendido es ${formatearPesos(e.comisionAjustada)}`,
                  valor: formatearPesos(e.devolucionComision, { signo: true }),
                },
                ...devolucionesCargos(e),
              ]),
          { concepto: "Te desembolsamos", grupo: "cierre", valor: formatearPesos(e.desembolso), total: true },
          { concepto: "Pagaste por adelantado", grupo: "cierre", valor: formatearPesos(-adelantoTotal) },
          { concepto: "Te quedan", grupo: "cierre", valor: formatearPesos(e.teQuedan), total: true },
          { concepto: "Valor del premio", valor: formatearPesos(-(valorPremio ?? 0)) },
          { concepto: "Ganancia estimada", valor: formatearPesos(e.ganancia), total: true },
        ]
      : [];
    // En un combo, «Te quedan» ya va sin los premios ni el impuesto que paga quien rifa.
    if (combo && e) {
      const quedan = e.ganancia - combo.impuesto;
      return {
        titulo,
        base: `${formatearCantidad(vendidos)} boletos · ${f(e.ventas)}`,
        teQuedan: formatearPesos(quedan),
        ganancia: formatearPesos(quedan),
        filas: [
          ...filas.filter((x) => x.grupo === "entra" || x.grupo === "sale"),
          { concepto: combo.premios === 1 ? "El premio" : `Los ${combo.premios} premios`, grupo: "sale" as const, valor: formatearPesos(-(valorPremio ?? 0)) },
          ...(combo.impuesto ? [{ concepto: "Impuesto de quien gane", grupo: "sale" as const, base: `${Math.round((combo.impuesto * 100) / (valorPremio || 1))} % · porcentaje por confirmar`, valor: formatearPesos(-combo.impuesto) }] : []),
          ...(adelantoTotal && !p.sinPagoPrevio ? [{ concepto: "Lo que pagaste ahora", grupo: "sale" as const, valor: formatearPesos(-adelantoTotal) }] : []),
          { concepto: "Te quedan", grupo: "cierre" as const, valor: formatearPesos(quedan), total: true },
        ],
      };
    }
    return {
      titulo,
      base: `${formatearCantidad(vendidos)} boletos · ${f(e?.ventas)}`,
      teQuedan: f(e?.teQuedan),
      ganancia: f(e?.ganancia),
      filas,
    };
  };

  const todo = escenario("todo");
  const parcial = escenario("parcial");
  const cumple = r?.cumplePremioMinimo ?? true;
  return {
    listas,
    r,
    totalEmitido: r ? formatearPesos(r.totalEmitido) : precio ? formatearPesos(boletos * precio) : raya,
    baseTotal: `${formatearCantidad(boletos)} boletos × ${precioTxt}`,
    premioMinimo: r ? formatearPesos(r.premioMinimo) : raya,
    cumple,
    justo: Boolean(r && r.cumplePremioMinimo && r.premioMinimo === valorPremio),
    falta: r ? formatearPesos(r.faltaAlPremio) : raya,
    errorPrecio: r && valorPremio && combo && !r.cumplePremioMinimo ? `Con este precio, los premios deben sumar al menos ${formatearPesos(r.premioMinimo)}.` : r && valorPremio ? avisoPremioMinimo(r, valorPremio, (n) => formatearPesos(n)) : null,
    adelanto: f(r?.adelanto.total),
    // «Verificada por Clover»: no hay nada que pagar antes, así que el bloque «Pagas ahora» no sale.
    filasAdelanto: p.sinPagoPrevio ? [] : [
      { concepto: "Derechos de explotación", origen: p.derechos.origen, base: `${pct(p.derechos.valor)} del total emitido`, valor: f(r?.adelanto.derechos) },
      ...filasCargos(p, r?.adelanto, "de los derechos", f),
      { concepto: "Comisión Clover", origen: p.comision.origen, base: `${pct(p.comision.valor)} del total emitido`, valor: f(r?.adelanto.comision) },
      polizaPropia
        ? { concepto: "Póliza propia", base: "No la pagas en Clover", valor: formatearPesos(0) }
        : { concepto: "Póliza", origen: p.poliza.origen, base: `${pct(p.poliza.valor)} del valor del premio, con la aseguradora aliada`, valor: f(r?.adelanto.poliza) },
    ],
    notaAjuste: p.sinPagoPrevio ? SIN_PAGO_PREVIO : `${capitalizar(enumerar(conceptosAjustables(p)))} se ajustan a lo que vendas al cerrar. La póliza no se devuelve.`,
    despuesDe: combo
      ? `Después de ${enumerar(["premios", ...(p.sinPagoPrevio ? ["comisión"] : ["derechos", "comisión", ...(polizaPropia ? [] : ["póliza"])]), ...(combo.impuesto ? ["impuesto del ganador"] : [])])}`
      : null,
    todo,
    parcial,
    anuncio: r
      ? `${p.sinPagoPrevio ? "No pagas nada por adelantado" : `Pagas por adelantado ${formatearPesos(r.adelanto.total)}`}. Si vendes todo, te quedan ${formatearPesos(r.siVendeTodo.teQuedan)}. ${parcial.titulo}, te quedan ${formatearPesos(r.siVende60.teQuedan)}.`
      : "",
  };
}

/** Desglose de «Pagas ahora» de R12. */
export function filasPagoR12(entrada: { boletos: number; precio: number; valorPremio: number; polizaPropia: boolean; reglas: ReglasRifa }) {
  const p = entrada.reglas.porcentajes;
  const r = simular({ ...entrada, porcentajes: p });
  const total = formatearPesos(r.totalEmitido);
  const filas: FilaCuenta[] = [
    { concepto: "Derechos de explotación", origen: p.derechos.origen, base: `${pct(p.derechos.valor)} de ${total}`, valor: formatearPesos(r.adelanto.derechos) },
    ...filasCargos(p, r.adelanto, `de ${formatearPesos(r.adelanto.derechos)} de derechos`, (n) => formatearPesos(n ?? 0)),
    { concepto: "Comisión Clover", origen: p.comision.origen, base: `${pct(p.comision.valor)} de ${total}`, valor: formatearPesos(r.adelanto.comision) },
    entrada.polizaPropia
      ? { concepto: "Póliza", base: "Póliza propia · No la pagas en Clover", valor: formatearPesos(0) }
      : {
          concepto: "Póliza",
          origen: p.poliza.origen,
          base: `${pct(p.poliza.valor)} de ${formatearPesos(entrada.valorPremio)}, aseguradora aliada`,
          valor: formatearPesos(r.adelanto.poliza),
        },
  ];
  const ajustables = enumerar(conceptosAjustables(p));
  return { r, filas, total: formatearPesos(r.adelanto.total), notaAjuste: `Al cerrar las ventas, ajustamos ${ajustables} a lo que vendas y te devolvemos la diferencia. La póliza no se devuelve.` };
}
