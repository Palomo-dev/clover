/** Lo que dice una conversación, sin nada de pantalla: los mensajes como líneas del hilo, los días y las compras. */
import { formatearBoleto, formatearCantidad, formatearFecha, type AvisoOcultado, type FichaComprador, type Mensaje } from "@clover/datos-rifadores";
import type { TipoBurbuja } from "@/flujos/f7/chat";
import { avisosDe, partesDeMensaje, textoDeParte, type Parte } from "@/flujos/f7/ocultos";

export interface Linea {
  id: string;
  tipo: TipoBurbuja | "nota";
  partes: Parte[];
  /** Vacío mientras sale. */
  instante: string;
  autor?: string;
  fotos?: Mensaje["fotos"];
  /** La foto recién enviada, desde este celular. */
  fotoLocal?: string;
  rifaId?: string;
  leido?: boolean;
  estado?: "enviando" | "enviado" | "error";
}

/** En los grupos, el ejemplo guarda «alias: texto»; el servidor manda el alias aparte. */
export function lineaDe(m: Mensaje, grupo = false): Linea {
  const partido = grupo && m.autor === "comprador" && !m.alias ? /^([\w.]{3,20}): ([\s\S]*)$/.exec(m.texto) : null;
  const autor = grupo && m.autor === "comprador" ? (m.alias ?? partido?.[1]) : undefined;
  return {
    id: m.id,
    tipo: m.autor === "rifador" ? "propia" : m.autor === "automatica" ? "automatica" : m.autor === "sistema" ? "nota" : "ajena",
    partes: partesDeMensaje(partido?.[2] ?? m.texto, m.avisos),
    instante: m.instante,
    ...(autor ? { autor } : {}),
    ...(m.fotos?.length ? { fotos: m.fotos } : {}),
    ...(m.rifaId ? { rifaId: m.rifaId } : {}),
    ...(m.leido ? { leido: true } : {}),
  };
}

/** Lo del servidor y, encima, lo que todavía va saliendo: el mismo mensaje no sale dos veces. */
export function juntar(servidor: readonly Linea[], locales: readonly Linea[]): Linea[] {
  const mios = new Map(locales.map((l) => [l.id, l]));
  return [
    ...servidor.map((m) => {
      const l = mios.get(m.id);
      return l ? { ...m, ...(l.fotoLocal ? { fotoLocal: l.fotoLocal } : {}), ...(l.estado ? { estado: l.estado } : {}) } : m;
    }),
    ...locales.filter((l) => !servidor.some((m) => m.id === l.id)),
  ];
}

/** «Hoy», «Ayer» o la fecha. */
export function diaDe(dia: string, hoy: string): string {
  if (dia === hoy) return "Hoy";
  const ayer = new Date(Date.parse(`${hoy}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return dia === ayer ? "Ayer" : formatearFecha(dia);
}

/** Debajo de lo tuyo, cuando salió con algo oculto. */
export function yaOculto(partes: readonly Parte[], aviso: AvisoOcultado, alias: string): string {
  const cual = partes.find((p) => p.tipo === "oculto" && p.aviso === aviso);
  const que = cual ? textoDeParte(cual).toLowerCase().replace(/ ocult[oa]$/, "") : "dato";
  return `Ocultamos el ${que}. ${alias} no lo ve.`;
}
export { avisosDe };

export const plural = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;
export const cuantosMiembros = (n: number) => plural(n, "miembro", "miembros");
export const unir = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

const NUMEROS_A_LA_VISTA = 12;
/** «0427, 0428 y 0491», «0423 al 0428» si van seguidos y, con muchos, los primeros «y 1.488 más». */
export function numerosDe(boletos: readonly number[], cifras?: number, total = boletos.length): string {
  const n = [...boletos].sort((a, b) => a - b);
  const texto = (b: number) => formatearBoleto(b, cifras).replace("N.º ", "");
  const primero = n[0];
  const ultimo = n[n.length - 1];
  if (primero === undefined || ultimo === undefined) return "";
  if (n.length > 2 && n.length === total && ultimo - primero === n.length - 1) return `${texto(primero)} al ${texto(ultimo)}`;
  const t = n.slice(0, total > NUMEROS_A_LA_VISTA + 1 ? NUMEROS_A_LA_VISTA : undefined).map(texto);
  return t.length < total ? `${t.join(", ")} y ${formatearCantidad(total - t.length)} más` : unir(t);
}

/** Debajo del nombre, en el chat. Sin ficha no se dice nada. */
export function relacion(ficha: FichaComprador | null, rifaId?: string): string | undefined {
  if (!ficha) return undefined;
  const aqui = ficha.compras.find((c) => c.rifaId === rifaId);
  if (aqui) return `Compró ${plural(aqui.boletos, "boleto", "boletos")}`;
  if (ficha.compras.length) return `Compró en ${plural(ficha.compras.length, "rifa tuya", "rifas tuyas")}`;
  return ficha.teSigueDesde ? "Te sigue" : undefined;
}

/** El asistente no supo y le pasó la pregunta a quien rifa. */
export const teToca = (l: Linea | undefined): boolean => l?.tipo === "automatica" && /^Le pasé tu pregunta/.test(l.partes[0]?.tipo === "texto" ? l.partes[0].texto : "");
