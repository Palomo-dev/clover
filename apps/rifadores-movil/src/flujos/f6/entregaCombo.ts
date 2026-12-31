/** La entrega de un combo: qué dice cada premio, en qué orden salen, qué sigue y los pasos de una vivienda. */
import { conArticulo, deEse, enMayuscula, formatearFecha, nombreCorto, type EntregaPremio, type PasoVivienda, type PremioCombo, type Rifa, type TramiteVivienda } from "@clover/datos-rifadores";
import type { ComponentProps } from "react";
import type { Etiqueta, NombreIcono } from "@/locales";

type TipoEtiqueta = NonNullable<ComponentProps<typeof Etiqueta>["tipo"]>;
export interface EtiquetaPremio {
  tipo: TipoEtiqueta;
  icono?: NombreIcono;
  texto: string;
}

const dia = (iso: string | undefined) => (iso ? formatearFecha(iso.slice(0, 10)) : "");
/** «09:00» → «9:00» y «09:00-12:00» → «9:00 a 12:00». */
export const horaCorta = (h: string | undefined) =>
  (h ?? "")
    .split("-")
    .map((x) => x.trim().replace(/^0(?=\d:)/, ""))
    .filter(Boolean)
    .join(" a ");
/** El último lugar de la dirección: «Sede…, Medellín» → «Medellín». */
export const ciudadDe = (lugar: string | undefined) =>
  (lugar ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .pop() ?? "";
/** Para las piezas que dibujan un premio del combo. */
export const dibujoDe = (p: EntregaPremio, rifa: Pick<Rifa, "combo">): Pick<PremioCombo, "nombre" | "categoria" | "tipo"> & { fotosRef?: readonly string[] } => {
  const fotosRef = rifa.combo?.premios.find((x) => x.id === p.id)?.fotosRef;
  return { nombre: p.nombre, categoria: p.categoria, tipo: p.tipo, ...(fotosRef ? { fotosRef } : {}) };
};
const esFemenino = (p: EntregaPremio) => conArticulo(p).startsWith("la ");

export function detallePremio(p: EntregaPremio): string {
  switch (p.estado) {
    case "validada": {
      const entregado = dia(p.acta ?? p.validada);
      return p.tipo === "vivienda" ? `Llaves entregadas el ${entregado}` : `${esFemenino(p) ? "Entregada" : "Entregado"} el ${entregado}`;
    }
    case "acta_en_revision":
      return p.acta ? `Acta del ${dia(p.acta)}` : "Clover la está revisando";
    case "por_corregir":
      return "Clover pide un cambio";
    case "cita_acordada": {
      if (!p.cita) return `Máximo el ${dia(p.vence)}`;
      const ciudad = ciudadDe(p.cita.lugar);
      return [dia(p.cita.fecha), horaCorta(p.cita.franja)].filter(Boolean).join(" · ") + (ciudad ? ` en ${ciudad}` : "");
    }
    case "en_escritura":
      return p.citaNotaria ? `Notaría el ${dia(p.citaNotaria.fecha)} · ${horaCorta(p.citaNotaria.hora)}` : "Falta la cita en la notaría";
    case "en_registro":
      return "Falta el certificado nuevo";
    case "atrasado":
      return `Venció el ${dia(p.vence)}`;
    case "prescrito":
      return "Pasó el plazo para reclamarlo";
    default:
      return p.vence ? `Máximo el ${dia(p.vence)}` : "Sin fecha";
  }
}

export function etiquetaPremio(p: EntregaPremio): EtiquetaPremio {
  switch (p.estado) {
    case "validada":
      return { tipo: "exito", icono: "check", texto: p.estadoTexto };
    case "por_corregir":
      return { tipo: "alerta", texto: p.estadoTexto };
    case "acta_en_revision":
    case "en_escritura":
    case "en_registro":
    case "espera_identidad":
    case "prescrito":
      return { tipo: "neutra", icono: "reloj", texto: p.estadoTexto };
    case "atrasado":
      return { tipo: "activa", icono: "reloj", texto: p.estadoTexto };
    case "por_coordinar":
      return { tipo: "activa", icono: "fecha", texto: p.tipo !== "vivienda" ? p.estadoTexto : p.citaNotaria ? "Coordinar las llaves" : "Pedir cita en notaría" };
    default:
      return { tipo: "activa", icono: "fecha", texto: p.estadoTexto };
  }
}

const listo = (p: EntregaPremio) => p.estado === "validada";
/** Primero lo entregado y después lo que vence antes; con el mismo plazo, lo más sencillo. */
export const enOrden = (premios: readonly EntregaPremio[]) => [...premios].sort((a, b) => Number(listo(b)) - Number(listo(a)) || (a.vence ?? "").localeCompare(b.vence ?? "") || a.valor - b.valor);

const URGENCIA: Partial<Record<EntregaPremio["estado"], number>> = { atrasado: 0, por_corregir: 1, cita_acordada: 2, por_coordinar: 3, en_escritura: 4, en_registro: 4 };

/** El botón de la lista: el premio que más apura y lo que toca hacer con él. */
export function loQueSigue(premios: readonly EntregaPremio[]): { premio: EntregaPremio; texto: string; urgente: boolean } | null {
  const peso = (p: EntregaPremio) => (URGENCIA[p.estado] ?? 9) + (p.tipo === "vivienda" ? 0.5 : 0);
  const p = enOrden(premios)
    .filter((x) => x.estado in URGENCIA)
    .sort((a, b) => peso(a) - peso(b))[0];
  if (!p) return null;
  const texto =
    p.estado === "atrasado"
      ? `Entregar ${conArticulo(p)} ahora`
      : p.estado === "por_corregir"
        ? `Corregir el acta ${deEse(p)}`
        : p.estado === "cita_acordada"
          ? `Hacer el acta ${deEse(p)}`
          : p.tipo === "vivienda" && !(p.estado === "por_coordinar" && p.citaNotaria)
            ? `Seguir con ${conArticulo(p)}`
            : `Coordinar ${conArticulo(p)}`;
  return { premio: p, texto, urgente: p.estado === "atrasado" };
}

export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta.slice(0, 10)}T12:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T12:00:00Z`)) / 86_400_000);

/** Lo que queda del plazo, contado desde hoy: el plazo corre desde que se verifica a quien ganó, no desde el sorteo. */
export const quedan = (hoy: string, vence: string) => {
  const d = diasEntre(hoy, vence);
  return d < 0 ? "venció" : d === 0 ? "vence hoy" : d === 1 ? "queda 1 día" : `quedan ${d} días`;
};

/** «Moto y carro: quedan 30 días»: los plazos, juntando los premios que vencen el mismo día. */
export function plazosPorDia(premios: readonly EntregaPremio[], hoy: string): { titulo: string; detalle: string }[] {
  const porDia = new Map<string, EntregaPremio[]>();
  // Lo que ya tiene acta no corre contra ningún plazo.
  const pendientes = premios.filter((p) => p.estado !== "validada" && p.estado !== "acta_en_revision" && p.estado !== "prescrito");
  for (const p of pendientes.sort((a, b) => (a.vence ?? "").localeCompare(b.vence ?? "") || a.valor - b.valor)) {
    const d = p.vence?.slice(0, 10);
    if (d) porDia.set(d, [...(porDia.get(d) ?? []), p]);
  }
  const enumerar = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(", ")} y ${x[x.length - 1]}` : (x[0] ?? ""));
  return [...porDia].map(([d, l]) => ({ titulo: `${enMayuscula(enumerar(l.map(nombreCorto)))}: ${quedan(hoy, d)}`, detalle: `Hasta el ${formatearFecha(d)}` }));
}

/** Quién responde si no se entrega: la aseguradora con póliza; Clover con su respaldo. */
export const quienResponde = (rifa: Pick<Rifa, "nivelGarantias">) => (rifa.nivelGarantias === "verificada" ? "Clover" : "la aseguradora");

/** El paso que falta antes de entregar las llaves; `null` si ya se puede coordinar. */
export function pasoVivienda(v: TramiteVivienda): PasoVivienda | null {
  const hecho = (c: PasoVivienda) => v.pasos.some((p) => p.codigo === c && p.estado === "hecho") || v.documentos.some((d) => d.tipo === c && !d.falta);
  if (!hecho("tradicion")) return "tradicion";
  if (!hecho("escritura")) return v.cita ? "escritura" : "cita";
  if (!hecho("registro")) return "registro";
  return hecho("certificado") ? null : "certificado";
}

/** Los textos de cada paso, con el nombre de quien ganó. Un paso que no se conoce queda como lo dice el servidor. */
export function textoPaso(p: TramiteVivienda["pasos"][number], corto: string): string {
  const textos: Record<string, string> = {
    identidad: `Identidad de ${corto} verificada`,
    escritura: p.estado === "hecho" ? "Firmaron la escritura" : "Firman la escritura",
    registro: p.estado === "hecho" ? "En registro" : `La registras a nombre de ${corto}`,
    certificado: `Certificado nuevo a nombre de ${corto}`,
    llaves: "Entregas las llaves",
  };
  return textos[p.codigo] ?? p.texto;
}

export interface CamposVivienda {
  fecha: string;
  hora: string;
  notaria: string;
  numero: string;
}

/** Lo que falta o está mal en un paso de la vivienda. `fecha` y `hoy` van en `AAAA-MM-DD`; sin `hoy` no se compara. */
export function revisarPasoVivienda(
  paso: PasoVivienda,
  f: { fecha: string | null; hora: string; notaria: string; numero: string; archivo: boolean; aNombre: boolean },
  { hoy, limite, corto }: { hoy?: string; limite?: string; corto: string },
): Partial<Record<keyof CamposVivienda | "archivo" | "nombre", string>> {
  const e: Partial<Record<keyof CamposVivienda | "archivo" | "nombre", string>> = {};
  const cita = paso === "cita";
  if (!f.fecha) e.fecha = "Escribe la fecha así: DD/MM/AAAA.";
  else if (cita && hoy && f.fecha < hoy) e.fecha = "Elige una fecha a partir de hoy.";
  else if (cita && limite && f.fecha > limite) e.fecha = `Debe ser a más tardar el ${formatearFecha(limite)}.`;
  else if (!cita && hoy && f.fecha > hoy) e.fecha = "La fecha del documento no puede ser futura.";
  if (cita && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora)) e.hora = "Escribe la hora así: HH:MM.";
  if ((cita || paso === "escritura") && f.notaria.trim().length < 5) e.notaria = "Escribe la notaría, con su ciudad.";
  if (paso === "registro" && !f.numero.trim()) e.numero = "Escribe el número que trae el recibo.";
  if (!cita && !f.archivo) e.archivo = "Sube el documento en PDF.";
  if (paso === "certificado" && !f.aNombre) e.nombre = `Debe estar a nombre de ${corto}.`;
  return e;
}
