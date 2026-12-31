/**
 * Textos de R4 y R6 que salen de datos (fecha del saludo, plazo y cupo del mes), aparte para probarlos.
 */
import { capitalizar, formatearFecha, formatearHora, nombreDia, nombreMes, type EstadoRifa, type FaltaEntrega, type InstanteISO, type Rifa, type TipoPersona } from "@clover/datos-rifadores";

/** «Lunes 30/11/2026». */
export function fechaSaludo(hoy: string): string {
  return `${capitalizar(nombreDia(hoy))} ${formatearFecha(hoy)}`;
}

/** «5 mar, 18:00»: el plazo de una respuesta, en grande. */
export function plazoCorto(instante: InstanteISO): string {
  const [dia, mes] = formatearFecha(instante).split("/");
  return `${Number(dia)} ${nombreMes(Number(mes)).slice(0, 3)}, ${formatearHora(instante)}`;
}

/** Cuántas rifas quedan este mes, y qué hacer si ya no quedan (f4.md · R6). */
export function textoCupo(usadas: number, maximo: number, mes: string, proxima?: string): { titulo: string; detalle: string } {
  const quedan = Math.max(0, maximo - usadas);
  if (quedan === 0) return { titulo: `Ya creaste ${maximo} rifas en ${mes}`, detalle: proxima ? `Podrás crear otra desde el ${formatearFecha(proxima)}.` : "Podrás crear otra el mes que viene." };
  const detalle = "Cuentan por el mes en que las envías a revisión.";
  if (usadas === 0) return { titulo: `Puedes crear ${maximo} ${maximo === 1 ? "rifa" : "rifas"} en ${mes}`, detalle };
  return { titulo: quedan === 1 ? `Te queda 1 rifa en ${mes}` : `Te quedan ${quedan} rifas en ${mes}`, detalle };
}

export interface PasoRifa {
  icono: "alerta" | "check" | "premio";
  titulo: string;
  detalle: string;
  boton: string;
  /** Lo que frena la rifa o la plata va en Trébol. */
  avanza?: boolean;
  rifa: Pick<Rifa, "id" | "estado">;
}

/** Siguen en marcha y ya no (o todavía no) venden: van en una lista debajo de las que venden. */
export const EN_CURSO: readonly EstadoRifa[] = ["Con observaciones", "Autorizada", "Aprobada", "Ventas cerradas", "Sorteada", "Ganador no vendido", "En revisión", "Radicada", "Premio entregado"];

/** Lo que cada rifa en marcha le pide a quien rifa. Con el acta en revisión no hay nada que hacer. */
export function pasosDeRifas(enCurso: Pick<Rifa, "id" | "estado" | "titulo">[], entregas: ReadonlyMap<string, FaltaEntrega>): PasoRifa[] {
  return enCurso.flatMap((rifa): PasoRifa[] => {
    const detalle = rifa.titulo;
    if (rifa.estado === "Con observaciones") return [{ icono: "alerta", titulo: "Corrige tu rifa", detalle, boton: "Corregir", avanza: true, rifa }];
    if (rifa.estado === "Autorizada" || rifa.estado === "Aprobada") return [{ icono: "check", titulo: "Publica tu rifa", detalle: `Ya aprobamos ${rifa.titulo}`, boton: "Publicar", avanza: true, rifa }];
    if (rifa.estado !== "Sorteada") return [];
    switch (entregas.get(rifa.id) ?? "coordinar") {
      case "corregir":
        return [{ icono: "alerta", titulo: "Corrige el acta", detalle, boton: "Corregir", avanza: true, rifa }];
      case "atrasada":
        return [{ icono: "alerta", titulo: "Tu entrega está atrasada", detalle, boton: "Entregar", avanza: true, rifa }];
      case "acta":
        return [{ icono: "premio", titulo: "Haz el acta de entrega", detalle, boton: "Ver la entrega", rifa }];
      case "coordinar":
        return [{ icono: "premio", titulo: "Coordina la entrega", detalle, boton: "Coordinar", rifa }];
      default:
        return [];
    }
  });
}

/** «Hola, Motos del Valle» o, si rifas a tu nombre, «Hola, Marcela». */
export function nombreSaludo(rifador: { nombre: string; tipoPersona?: TipoPersona }): string {
  const corto = rifador.nombre.replace(/\s*(S\.?\s?A\.?\s?S\.?|S\.A\.?|Ltda\.?)$/i, "").trim();
  return rifador.tipoPersona === "natural" ? (corto.split(/\s+/)[0] ?? corto) : corto;
}
