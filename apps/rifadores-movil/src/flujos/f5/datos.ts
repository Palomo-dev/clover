/**
 * Flujo 5 · Crear rifa. Textos fijos de las listas (categorías, lo que no se puede rifar,
 * medios de pago), el borrador de ejemplo de `diseno/rifa/COMUN.md` y ayudas de formato.
 * Las cifras de ejemplo salen de las reglas del repositorio, nunca de porcentajes fijos.
 */
import {
  aplicarPorcentaje,
  diaSemana,
  type BorradorRifa,
  type CategoriaPremio,
  type FechaISO,
  type IdLoteria,
  type ReglasRifa,
} from "@clover/datos-rifadores";

/** Categorías del diseño (hoja «Categoría del premio») y su equivalente en el tipo del paquete. */
export const CATEGORIAS: readonly { texto: string; valor: CategoriaPremio }[] = [
  { texto: "Motos", valor: "Motos" },
  { texto: "Carros", valor: "Carros" },
  { texto: "Celulares", valor: "Celulares" },
  { texto: "Computadores y tecnología", valor: "Tecnología" },
  { texto: "Electrodomésticos", valor: "Electrodomésticos" },
  { texto: "Hogar y muebles", valor: "Hogar" },
  { texto: "Bicicletas y deporte", valor: "Otros" },
  { texto: "Instrumentos musicales", valor: "Otros" },
];

export const NO_SE_PUEDE_RIFAR = [
  "Dinero en efectivo, bonos, tarjetas de regalo ni criptomonedas",
  "Bienes usados, reacondicionados o de exhibición",
  "Armas, municiones y explosivos",
  "Bebidas alcohólicas",
  "Tabaco, vapeadores y sus accesorios",
  "Medicamentos",
  "Animales",
  "Inmuebles",
  "Boletos de otras rifas o loterías",
] as const;

export type MedioPago = "PSE" | "Tarjeta débito o crédito" | "Nequi" | "Daviplata";

export const MEDIOS_PAGO: readonly { valor: MedioPago; detalle: string }[] = [
  { valor: "PSE", detalle: "Débito desde tu cuenta bancaria" },
  { valor: "Tarjeta débito o crédito", detalle: "A nombre de la empresa" },
  { valor: "Nequi", detalle: "Apruebas el pago en tu app de Nequi" },
  { valor: "Daviplata", detalle: "Apruebas el pago en tu app de Daviplata" },
];

/** Vigencia mínima de la póliza después del sorteo (supuesto de f5.md; no está en las reglas). */
export const MESES_VIGENCIA_POLIZA = 4;

/** Límites técnicos de archivos (f5.md, «Supuestos nuevos»). */
export const LIMITES = {
  fotoMB: 10,
  fotosMin: 3,
  fotosMax: 8,
  videoSegundos: 60,
  documentoMB: 10,
  nombreMax: 60,
  descripcionMax: 600,
  vin: 17,
} as const;

/** Días en plural para «Juega los viernes». */
const DIAS_PLURAL = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"] as const;
export const diaPlural = (dia: number) => DIAS_PLURAL[dia] ?? "";
const DIAS_SINGULAR = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;
export const diaSingular = (dia: number) => DIAS_SINGULAR[dia] ?? "";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;
export const nombreMesF5 = (mes: number) => MESES[mes - 1] ?? "";

/** «15 de enero de 2027» para etiquetas accesibles. */
export function fechaEnPalabras(fecha: FechaISO): string {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return `${d} de ${nombreMesF5(m)} de ${a}`;
}

/** Suma meses a una fecha ISO (mismo día). */
export function sumarMeses(fecha: FechaISO, meses: number): FechaISO {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(a, m - 1 + meses, d));
  return t.toISOString().slice(0, 10);
}

/** `1,2 MB` o `860 KB`. */
export function formatearTamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(Math.round((bytes / (1024 * 1024)) * 10) / 10).toFixed(1).replace(".", ",")} MB`;
}

export const MB = 1024 * 1024;

/** `0:42` a partir de segundos. */
export function formatearDuracion(segundos: number): string {
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Hora local `HH:MM` de un instante (para «Guardado 10:42»). */
export function horaLocal(instante: Date | string = new Date()): string {
  const d = typeof instante === "string" ? new Date(instante) : instante;
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** «Juega los viernes» de una lotería a partir de su día de sorteo. */
export const juegaLos = (dia: number) => `Juega los ${diaPlural(dia)}`;

/** Fecha del siguiente sorteo de la misma lotería (una semana después). */
export function siguienteSorteo(fecha: FechaISO): FechaISO {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + 7)).toISOString().slice(0, 10);
}

export const esMismoDia = (fecha: FechaISO, dia: number) => diaSemana(fecha) === dia;

export const DESCRIPCION_EJEMPLO =
  "Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul. Nueva, con factura a nombre de Motos del Valle S.A.S. y garantía de fábrica. La entregamos en nuestra sede de Cali.";

/** Borrador completo del ejemplo (Motos del Valle, 10/11/2026). La póliza sale de las reglas. */
export function borradorEjemplo(reglas: ReglasRifa, base: Pick<BorradorRifa, "id" | "actualizado">): BorradorRifa {
  const valor = 32_000_000;
  return {
    ...base,
    paso: 1,
    premio: { nombre: "Moto Yamaha MT-03 2027", categoria: "Motos", descripcion: DESCRIPCION_EJEMPLO, valor, fotos: 5, tieneVideo: true },
    boletos: 1000,
    precio: 80_000,
    loteria: "medellin" satisfies IdLoteria,
    fechaSorteo: "2027-01-15",
    evidencias: [
      { id: "factura", nombre: "Factura de compra", archivo: "factura-moto.pdf", estado: "Cargada" },
      { id: "serial", nombre: "Serial o número de motor", archivo: "chasis.jpg", estado: "Cargada" },
      { id: "propiedad", nombre: "Prueba de propiedad", archivo: "certificado-inventario.pdf", estado: "Cargada" },
    ],
    poliza: { modo: "aliada", valorAsegurado: valor, costo: aplicarPorcentaje(valor, reglas.porcentajes.poliza.valor), vigente: true },
  };
}

/**
 * Lectura de la factura del Asistente de Clover (simulada, guionizada). Los datos son
 * marcadores de `f5.md`; comprador y valor se comparan con la cuenta y el premio.
 */
export const LECTURA_FACTURA = {
  vendedor: "Distribuidora de motos (marcador) · NIT 800.000.000-0",
  numero: "FE-0000",
  fecha: "2026-11-03",
  producto: "Motocicleta Yamaha MT-03 modelo 2027",
  vin: "00000000000000000",
  motor: "0000000000",
} as const;

/** Comprobante de derechos y póliza (marcadores de COMUN.md). */
export const COMPROBANTE = "Comprobante N.º 000000";
export const POLIZA_NUMERO = "Póliza N.º 000000";
export const RESOLUCION = "Res. 0000 de 2026";

/** «N.º 000000» sin repetir la palabra que ya dice la etiqueta («Comprobante», «Póliza»). */
export function soloNumero(texto: string): string {
  const n = texto.replace(/^(Comprobante|Póliza)\s+/i, "");
  return n.startsWith("N.º") ? n : `N.º ${n}`;
}
