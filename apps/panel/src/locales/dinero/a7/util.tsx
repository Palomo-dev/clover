/**
 * A7 Finanzas · lógica de presentación sin estado: qué hacer con cada acción del
 * detalle (botón, botón bloqueado con su razón, o nada), textos de las razones,
 * línea 2 de las filas y textos por pestaña. Sirve en servidor y en cliente.
 */
import type { ClavePersona, Persona } from "@/datos/tipos/comun";
import type { Bloqueo, PestanaFinanzas, Retencion, SegmentoDesembolsos } from "@/datos/tipos/dinero";
import { fecha, fechaHora, pesos } from "@/locales/formato";
import { nombrePersona } from "../piezas";

export const RUTA = "/finanzas";

export const PESTANAS: { codigo: PestanaFinanzas; texto: string }[] = [
  { codigo: "conciliacion", texto: "Conciliación" },
  { codigo: "derechos", texto: "Derechos" },
  { codigo: "comisiones", texto: "Comisiones" },
  { codigo: "desembolsos", texto: "Desembolsos" },
  { codigo: "devoluciones", texto: "Devoluciones" },
  { codigo: "contracargos", texto: "Contracargos" },
];

export const SEGMENTOS: { codigo: SegmentoDesembolsos; texto: string; conConteo: boolean }[] = [
  { codigo: "abiertos", texto: "Abiertos", conConteo: true },
  { codigo: "por_aprobar", texto: "Por aprobar", conConteo: true },
  { codigo: "retenidos", texto: "Retenidos", conConteo: true },
  { codigo: "pagados", texto: "Pagados", conConteo: false },
];

export function leerPestana(v: string | undefined): PestanaFinanzas {
  return PESTANAS.some((p) => p.codigo === v) ? (v as PestanaFinanzas) : "desembolsos";
}

export function leerSegmento(v: string | undefined): SegmentoDesembolsos {
  return SEGMENTOS.some((s) => s.codigo === v) ? (v as SegmentoDesembolsos) : "abiertos";
}

/** Ayuda gris bajo cada cola (g2 §3). */
export const AYUDA: Record<Exclude<PestanaFinanzas, "comisiones">, string> = {
  desembolsos: "Un desembolso se puede pedir cuando la entrega está cerrada. Quien lo pide no lo aprueba.",
  conciliacion: "Una rifa se concilia cuando cada pago de la pasarela tiene su boleto y cada diferencia tiene explicación.",
  derechos: "Los derechos de explotación son el 14 % del total emitido. El rifador los paga antes de radicar la rifa.",
  devoluciones: "Toda devolución pide dos aprobaciones. Quien la pide no la aprueba.",
  contracargos: "Un contracargo se responde con evidencia antes de la fecha límite del banco.",
};

/** Cola vacía (g2 §6). */
export const VACIO: Record<Exclude<PestanaFinanzas, "comisiones">, string> = {
  desembolsos: "No hay desembolsos por aprobar.",
  conciliacion: "No hay partidas abiertas en la conciliación.",
  derechos: "No hay derechos por verificar.",
  devoluciones: "No hay devoluciones por aprobar.",
  contracargos: "No hay contracargos por responder.",
};

/** «No pudimos cargar los desembolsos.» */
export const QUE_SE_CARGA: Record<PestanaFinanzas, string> = {
  desembolsos: "los desembolsos",
  conciliacion: "la conciliación",
  derechos: "los derechos",
  comisiones: "las comisiones",
  devoluciones: "las devoluciones",
  contracargos: "los contracargos",
};

/** Qué hacer con una acción del detalle. */
export type Presentacion = { tipo: "boton" } | { tipo: "bloqueado"; razon: string } | { tipo: "nada" };

/**
 * Lo que el rol no puede hacer no se muestra (`sin_permiso`, `solo_lectura`) y lo que el
 * estado ya no permite tampoco (`estado`). Las demás razones se muestran con el botón bloqueado.
 */
export function presentar(accion: true | Bloqueo, yo: ClavePersona, equipo: Persona[]): Presentacion {
  if (accion === true) return { tipo: "boton" };
  if (accion.razon === "sin_permiso" || accion.razon === "solo_lectura" || accion.razon === "estado") return { tipo: "nada" };
  return { tipo: "bloqueado", razon: textoBloqueo(accion, yo, equipo) };
}

export function textoBloqueo(b: Bloqueo, yo: ClavePersona, equipo: Persona[]): string {
  const quien = nombrePersona(b.quien, equipo);
  const cuando = b.cuando ? fechaHora(b.cuando) : "";
  switch (b.razon) {
    case "pidio_el_desembolso":
      return !b.quien || b.quien === yo
        ? "No puedes aprobarlo: tú lo pediste. Quien pide un desembolso no lo aprueba."
        : `Lo pidió ${quien}${cuando ? ` el ${cuando}` : ""}. Quien pide un desembolso no lo aprueba.`;
    case "pidio_la_devolucion":
      return !b.quien || b.quien === yo
        ? "No puedes aprobarla: tú la pediste. Quien pide una devolución no la aprueba."
        : `La pidió ${quien}${cuando ? ` el ${cuando}` : ""}. Quien pide una devolución no la aprueba.`;
    case "ya_aprobaste":
      return "Ya diste la primera aprobación.";
    case "propusiste_el_cambio":
      return "Lo propusiste tú. Lo aprueba otra persona con permiso.";
    case "entrega_abierta":
      return "La entrega no está cerrada. Los pagos al rifador solo salen con la entrega cerrada.";
    case "partidas_abiertas": {
      const n = b.cantidad ?? 0;
      return n === 1 ? "Falta 1 partida por resolver." : `Faltan ${n} partidas por resolver.`;
    }
    case "pago_incompleto":
      return `Falta ${pesos(b.cantidad ?? 0)}`;
    case "sin_permiso":
      return "Tu rol no tiene permiso para esto.";
    case "solo_lectura":
      return "Acceso de solo lectura.";
    case "estado":
      return "Ya no se puede hacer en este estado.";
  }
}

/** Línea 2 del valor de un desembolso retenido: «Entrega vencida 29/11/2026», «Sorteo por confirmar». */
export function textoRetencion(r: Retencion): string {
  switch (r.causa) {
    case "entrega":
      return `${r.vencida ? "Entrega vencida" : "Entrega vence"} ${fecha(`${r.venceEntrega}T12:00:00-05:00`)}`;
    case "sorteo":
      return "Sorteo por confirmar";
    case "manual":
      return `Retenido el ${fecha(r.cuando)}`;
  }
}

/** Fecha sin hora («2026-12-07») a «07/12/2026». */
export function dia(f: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(f) ? fecha(`${f}T12:00:00-05:00`) : fecha(f);
}

/** «2026-11» → «Sorteos de noviembre de 2026». */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function textoPeriodo(periodo: string): string {
  const [anio, mes] = periodo.split("-");
  const m = MESES[Number(mes) - 1];
  return m ? `Sorteos de ${m} de ${anio}` : periodo;
}

/** Plural sencillo: «1 partida», «3 partidas», «1 abierta», «2 abiertas». */
export function plural(n: number, uno: string, varios: string): string {
  return `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
}

/** Fechas, horas e ids dentro de un texto del repositorio, en Mono. */
const DATO = /(MV-\d{6}|RF-\d{5}|CS-\d{4}|\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?|\b\d{2}:\d{2}\b|\$ [\d.]+)/g;

export function ConDatos({ texto }: { texto: string }) {
  const partes = texto.split(DATO);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="cl-dato">
            {p}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}
