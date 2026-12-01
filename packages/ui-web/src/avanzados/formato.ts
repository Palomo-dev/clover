/**
 * Formato de datos de Clover: punto de miles, coma decimal, «$ » con espacio y signo menos tipográfico (−).
 * No depende de los datos de región del motor (Node y navegadores dan resultados distintos con es-CO).
 */

const MENOS = "−";

/** 80000 → «80.000»; 38.33 con 1 decimal → «38,3»; -1500 → «−1.500». Nunca abrevia («80 mil», «1,2 M»). */
export function formatoNumero(n: number, decimales = 0): string {
  const [entero = "0", fraccion] = Math.abs(n).toFixed(decimales).split(".");
  const conPuntos = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const texto = fraccion ? `${conPuntos},${fraccion}` : conPuntos;
  const esCero = /^[0.,]+$/.test(texto);
  return (n < 0 && !esCero ? MENOS : "") + texto;
}

/** 80000 → «$ 80.000»; -1200000 → «−$ 1.200.000». */
export function formatoPesos(n: number): string {
  const redondo = Math.round(n);
  return (redondo < 0 ? MENOS : "") + "$ " + formatoNumero(Math.abs(redondo));
}

/** 0.4 → «40 %»; 0.3833 con 1 decimal → «38,3 %». */
export function formatoPorcentaje(fraccion: number, decimales = 0): string {
  return `${formatoNumero(fraccion * 100, decimales)} %`;
}

/** Número de boleto con cuatro cifras como mínimo: 7 → «0007»; 1000 → «1000». */
export function formatoBoleto(n: number, cifras = 4): string {
  return String(n).padStart(cifras, "0");
}
