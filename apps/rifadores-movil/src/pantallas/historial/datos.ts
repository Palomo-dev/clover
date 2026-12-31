/** Lo que comparten las secciones de Historial (R18): la carga, los textos y lo que se hizo en esta sesión. */
import {
  buscarTamano,
  diasEntre,
  formatearBoleto,
  formatearFecha,
  type CasoSoporte,
  type Documento,
  type ReglasRifa,
  type RepositorioRifadores,
  type Rifa,
  type Rifador,
  type RifaPasada,
} from "@clover/datos-rifadores";
import { router } from "expo-router";
import type { NombreIcono } from "@/locales";
import { ANTERIORES, DOCUMENTOS_EMPRESA } from "@/flujos/f6/complementos";

export interface DatosHistorial {
  api: boolean;
  rifador: Rifador;
  rifas: Rifa[];
  anteriores: RifaPasada[];
  documentos: Documento[];
  casos: CasoSoporte[];
  reglas: ReglasRifa;
}

const iso = (d: string) => d.split("/").reverse().join("-");
/** Los documentos y las rifas anteriores de los tableros (solo con datos de ejemplo). */
const DEL_TABLERO = {
  anteriores: ANTERIORES.map((r, i): RifaPasada => ({ ...r, id: `RF-A${i}`, estado: "Liquidada" })),
  documentos: DOCUMENTOS_EMPRESA.map((d, i): Documento => {
    const vence = /Vence (\S+)/.exec(d.detalle)?.[1];
    const fecha = /\d{2}\/\d{2}\/\d{4}/.exec(d.detalle)?.[0];
    return { id: `DC-${i}`, nombre: d.nombre.replace("cámara de comercio", "existencia"), fecha: fecha ? iso(fecha) : "", grupo: "empresa", estado: d.estado, detalle: d.detalle, ...(vence ? { vence: iso(vence) } : {}) };
  }),
};

export async function leerHistorial(r: RepositorioRifadores): Promise<DatosHistorial> {
  const api = r.origen === "api";
  const [rifador, rifas, anteriores, documentos, casos, reglas] = await Promise.all([
    r.obtenerRifador(),
    r.listarRifas(),
    api ? r.listarHistorial() : DEL_TABLERO.anteriores,
    api ? r.listarDocumentos() : DEL_TABLERO.documentos,
    r.listarCasosSoporte(),
    r.obtenerReglas(),
  ]);
  return { api, rifador, rifas, anteriores, documentos, casos: [...casos].sort((a, b) => b.fecha.localeCompare(a.fecha)), reglas };
}

/** Documentos mandados a revisión en esta sesión (solo con datos de ejemplo: el servidor todavía no los recibe). */
export const sesion: { enRevision: string[] } = { enRevision: [] };
export const seRevisa = (d: Documento) => d.renovacion?.estado === "en revisión" || sesion.enRevision.includes(d.id);

// ---------------------------------------------------------------- Direcciones

export const SEGMENTOS = ["rifas", "documentos", "soporte"] as const;
export type Segmento = (typeof SEGMENTOS)[number];
export type Vista = "todas" | "carpeta" | "visor" | "subir" | "revision" | "escribir" | "enviado" | "caso";
export const abrir = (vista: Vista, params: Record<string, string> = {}) => router.push({ pathname: "/cuenta/historial", params: { vista, ...params } });
export const cambiar = (vista: Vista, params: Record<string, string> = {}) => router.replace({ pathname: "/cuenta/historial", params: { vista, ...params } });
export const volverA = (segmento: Segmento) => (router.canGoBack() ? router.back() : router.replace({ pathname: "/cuenta/historial", params: { segmento } }));

// ---------------------------------------------------------------- Rifas

export const estadoPasada = (r: RifaPasada): string => (r.entregado ? "Entregado" : r.estado);

export function textoGanador(r: RifaPasada, reglas: ReglasRifa): string {
  if (r.boletoGanador < 0) return r.ganadorTexto || "No hubo ganador en este intento";
  return formatearBoleto(r.boletoGanador, r.cifras ?? buscarTamano(r.boletos, reglas.tamanos)?.cifras);
}

/** Los años que hay, del más reciente al más viejo, con cuántas rifas tiene cada uno. */
export function porAnio(rifas: readonly RifaPasada[]): { anio: string; cuantas: number }[] {
  const cuenta = new Map<string, number>();
  for (const r of rifas) {
    const anio = r.fechaSorteo.slice(0, 4);
    if (anio) cuenta.set(anio, (cuenta.get(anio) ?? 0) + 1);
  }
  return [...cuenta].sort(([a], [b]) => b.localeCompare(a)).map(([anio, cuantas]) => ({ anio, cuantas }));
}

// ---------------------------------------------------------------- Documentos

const NOMBRE_CERTIFICADO = /^certificado de (existencia|c[aá]mara)/i;
export const esCertificado = (d: Documento) => d.tipo === "certificado_camara" || NOMBRE_CERTIFICADO.test(d.nombre);
export const nombreDocumento = (d: Documento) => (esCertificado(d) ? "Certificado de existencia" : d.nombre);
/** La API los trae con `grupo`; sin él, los que nombran una rifa, una resolución o un pago van con las rifas. */
export const esDeRifas = (d: Documento) => d.grupo === "rifas" || (!d.grupo && (Boolean(d.rifaId) || /^(Res\.|Comprobante|P[oó]liza)/.test(d.nombre)));

export function iconoDocumento(d: Documento): NombreIcono {
  if (esCertificado(d)) return "empresa";
  if (d.tipo === "verificacion_identidad" || /c[eé]dula/i.test(d.nombre)) return "cedula";
  if (d.tipo === "certificacion_bancaria" || /bancaria/i.test(d.nombre)) return "banco";
  if (d.tipo === "poliza" || /^P[oó]liza/.test(d.nombre)) return "poliza";
  if (/^(RUT|Comprobante)/.test(d.nombre)) return "factura";
  return "documento";
}

/** Una línea: lo que dice el servidor, o la fecha si no dice nada. */
export function detalleDocumento(d: Documento): string {
  const base = d.detalle || (d.fecha ? `Actualizado ${formatearFecha(d.fecha)}` : "");
  return [base, d.vence && !/vence/i.test(base) ? `Vence ${formatearFecha(d.vence)}` : ""].filter(Boolean).join(" · ");
}

const DIAS_AVISO_VENCE = 30;
/** Hasta un mes antes de vencer (o si ya venció), la fecha en que vence. */
export const porVencer = (d: Documento | undefined, hoy: string): string | null => (d?.vence && diasEntre(hoy, d.vence) <= DIAS_AVISO_VENCE ? d.vence : null);

export interface Carpeta {
  titulo: string;
  icono: NombreIcono;
  detalle: string;
  /** Cómo se llama uno suelto. */
  suelto: string;
  rifas: { id: string; titulo: string; categoria: string; detalle: string }[];
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Actas y liquidaciones de lo ya entregado; pólizas y resoluciones, solo de las rifas que las tienen. */
export function carpetasDe(d: DatosHistorial): Carpeta[] {
  const entregadas = d.anteriores.filter((r) => r.entregado).map((r) => ({ id: r.id, titulo: r.titulo, categoria: r.titulo, detalle: `Entregado el ${formatearFecha(r.entregado)}` }));
  const de = (dato: (r: Rifa) => string | undefined) =>
    d.rifas.flatMap((r) => {
      const detalle = dato(r);
      return detalle ? [{ id: r.id, titulo: r.titulo, categoria: r.premio.categoria, detalle }] : [];
    });
  const polizas = de((r) => r.poliza?.numero);
  const resoluciones = de((r) => r.autorizacion);
  const todas: Carpeta[] = [
    { titulo: "Pólizas", icono: "poliza", suelto: "Póliza", detalle: cuantos(polizas.length, "póliza", "pólizas"), rifas: polizas },
    { titulo: "Resoluciones de autorización", icono: "autorizacion", suelto: "Resolución", detalle: cuantos(resoluciones.length, "resolución", "resoluciones"), rifas: resoluciones },
    { titulo: "Actas de entrega", icono: "firma", suelto: "Acta", detalle: cuantos(entregadas.length, "acta", "actas"), rifas: entregadas },
    { titulo: "Liquidaciones", icono: "finanzas", suelto: "Liquidación", detalle: cuantos(entregadas.length, "liquidación", "liquidaciones"), rifas: entregadas },
  ];
  return todas.filter((c) => c.rifas.length > 0);
}

// ---------------------------------------------------------------- Soporte

export const HORARIO = "de lunes a sábado, de 08:00 a 18:00";
export const TEMAS = ["Una rifa", "Mi plata", "Un comprador", "Mis documentos", "Otra cosa"] as const;
export const MAX_MENSAJE = 1000;

export interface Respuesta {
  pregunta: string;
  titulo: string;
  texto: string;
  nota: string;
  icono: NombreIcono;
}

export const RESPUESTAS: readonly Respuesta[] = [
  {
    pregunta: "Cuándo me desembolsan",
    titulo: "Cuándo te desembolsamos",
    texto: "Cuando Clover valida el acta de entrega, dos personas revisan la cuenta. La plata llega en 1 día hábil después de aprobarla.",
    nota: "No desembolsamos antes de que el ganador reciba el premio.",
    icono: "finanzas",
  },
  {
    pregunta: "Qué necesita una factura",
    titulo: "Qué necesita una factura",
    texto: "Súbela en PDF, completa y legible. Se deben ver quién vende, a nombre de quién está, el premio y su valor.",
    nota: "Si algo no se lee, te pedimos subirla de nuevo antes de publicar la rifa.",
    icono: "factura",
  },
  {
    pregunta: "Cambiar la fecha del sorteo",
    titulo: "Cambiar la fecha del sorteo",
    texto: "Con la rifa en venta, la fecha no se cambia desde la app. Si el número cae en un boleto sin vender, se sortea de nuevo entre los vendidos con el siguiente sorteo de la misma lotería. Con número al azar, se propone una nueva fecha y Clover la aprueba.",
    nota: "Si pasó algo distinto, escríbenos y lo revisamos contigo.",
    icono: "fecha",
  },
];

export const conCapturas = (n: number) => (n === 1 ? "Con 1 captura" : `Con ${n} capturas`);
