/** De qué rifa o video se está hablando con el asistente, y las cuentas que hace la app sin preguntarle al servidor. */
import {
  formatearPesos,
  maximoMinimo,
  MINIMO_SUGERIDO,
  pendientesDeBorrador,
  precioTopeMinima,
  simular,
  type BloqueAsistente,
  type BorradorRifa,
  type PasoAsistente,
  type RepositorioRifadores,
  type Rifa,
  type Video,
} from "@clover/datos-rifadores";
import { avanceDeBorrador, pasosDe, type ClavePaso } from "@/flujos/f5/pasos";

export type Pendientes = BloqueAsistente & { tipo: "pendientes" };
export type Topes = { topeBoletos: number; topePesos: number };

const CLAVE: Record<PasoAsistente, ClavePaso> = { premio: "premio", numeros: "numeros", sorteo: "sorteo", evidencias: "evidencias", poliza: "garantia", resumen: "resumen" };
const DEL_SERVIDOR: Record<ClavePaso, PasoAsistente> = { premio: "premio", numeros: "numeros", donde: "sorteo", sorteo: "sorteo", evidencias: "evidencias", garantia: "poliza", resumen: "resumen" };

export interface Escena {
  borrador: BorradorRifa | null;
  /** La que se está vendiendo, o la primera. */
  rifa: Rifa | null;
  video: Video | null;
  titulo: string;
  categoria: string | undefined;
  porcentajeMinimo: number;
  /** Del boleto de la rifa que se arma. */
  precio: number | undefined;
  topes: Topes;
  pendientes: Pendientes;
  pasos: ReturnType<typeof pasosDe>;
  avance: ReturnType<typeof avanceDeBorrador> | null;
}

/** Un video es de una rifa que se está vendiendo: ahí no cuenta la que se está armando. */
export async function leerEscena(r: RepositorioRifadores, { video, rifaId }: { video: boolean; rifaId?: string }): Promise<Escena> {
  const [rifas, reglas, enCurso, videos] = await Promise.all([r.listarRifas(), r.obtenerReglas(), r.obtenerBorrador(), r.listarVideos().catch((): Video[] => [])]);
  const borrador = video ? null : enCurso;
  const rifa = rifas.find((x) => x.id === rifaId) ?? rifas.find((x) => x.estado === "En venta") ?? rifas[0] ?? null;
  const sinPago = Boolean(reglas.porcentajes.sinPagoPrevio);
  const { boletos, precio } = borrador ?? {};
  const adelanto = !sinPago && boletos && precio ? simular({ boletos, precio, valorPremio: borrador?.premio.valor ?? 0, porcentajes: reglas.porcentajes }).adelanto.total : 0;
  return {
    borrador,
    rifa,
    video: videos.find((v) => v.estado === "En revisión" && (!rifaId || v.rifaId === rifaId)) ?? null,
    titulo: borrador ? borrador.premio.nombre || "Tu rifa" : (rifa?.titulo ?? "Tu rifa"),
    categoria: borrador?.premio.categoria ?? rifa?.premio.categoria,
    porcentajeMinimo: reglas.porcentajes.premioMinimo.valor,
    precio,
    topes: reglas.compraMinima ?? { topeBoletos: 100, topePesos: 100_000 },
    pendientes: pendientesDeBorrador(borrador, adelanto),
    pasos: pasosDe({ combo: Boolean(borrador?.combo), sinPago: borrador ? borrador.nivelGarantias !== "cinco_garantias" : sinPago }),
    avance: borrador ? avanceDeBorrador(borrador) : null,
  };
}

/** El paso de la app donde se completa algo: «Paso 5 · Evidencias». */
export function pasoDe(e: Pick<Escena, "pasos">, paso: PasoAsistente): { ruta: (typeof e.pasos)[number]["ruta"]; nombre: string } {
  const i = Math.max(0, e.pasos.findIndex((p) => p.clave === CLAVE[paso]));
  const p = e.pasos[i];
  return { ruta: p?.ruta ?? "/crear-rifa/premio", nombre: `Paso ${i + 1} · ${p?.nombre ?? "Premio"}` };
}

/** En qué paso va el borrador, como lo llama el servidor. */
export function pasoParaServidor(e: Pick<Escena, "pasos" | "avance">): PasoAsistente | undefined {
  const p = e.avance ? e.pasos[e.avance.numero - 1] : undefined;
  return p ? DEL_SERVIDOR[p.clave] : undefined;
}

// ---------------------------------------------------------------- Compra mínima

const RE_MINIMO = /(?:poner|pongo|conviene|compra|boletos?).*m[ií]nim[oa]|m[ií]nim[oa].*(?:compra|boletos?|persona)/i;
/** Habla de la compra mínima y no del valor mínimo del premio. */
export const preguntaPorMinimo = (texto: string) => RE_MINIMO.test(texto) && !/premio|valer|valor/i.test(texto);

/** El mínimo que se propone con ese precio, o 0 si no se puede poner. */
export function minimoSugerido(precio: number, topes: Topes): number {
  const n = Math.min(MINIMO_SUGERIDO, maximoMinimo(precio, topes));
  return n < 2 ? 0 : n;
}

export function textoMinimo(precio: number | undefined, topes: Topes): string {
  const tope = formatearPesos(precioTopeMinima(topes));
  if (!precio) return `Depende del precio del boleto. Sirve con boletos baratos: se puede poner en los de hasta ${tope}.`;
  const n = minimoSugerido(precio, topes);
  const con = `Con boletos de ${formatearPesos(precio)}`;
  if (!n) return `${con} no lo necesitas, y no se puede: nadie puede quedar obligado a pagar más de ${formatearPesos(topes.topePesos)}. El mínimo sirve con boletos de hasta ${tope}.`;
  const total = formatearPesos(n * precio);
  return n * precio <= 20_000 ? `${con}, sí te puede servir. Con ${n} por compra son ${total}, un monto que casi cualquiera puede pagar.` : `${con} quizá no lo necesitas. Con ${n} por compra son ${total}, y eso puede dejar gente por fuera.`;
}
