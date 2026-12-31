/** Regalos: cómo se dice cada estado. Sin React, para probarlo aparte. */
import { capitalizar, formatearCantidad, formatearFecha, formatearPesos, nombreDia, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type RondaRegalo, type TipoRegalo } from "@clover/datos-rifadores";
import type { NombreIcono, PasoVisual, TipoEtiqueta } from "@/locales";

const dia = (i: InstanteISO) => i.slice(0, 10);
const hora = (i: InstanteISO) => i.slice(11, 16);

/** «25/12/2026». */
export const soloDia = (i: InstanteISO) => formatearFecha(dia(i));
/** «25/12/2026 · 18:00». */
export const fechaYHora = (i: InstanteISO) => `${soloDia(i)} · ${hora(i)}`;
/** «Viernes 25/12/2026 · 18:00». */
export const diaYHora = (i: InstanteISO) => `${capitalizar(nombreDia(dia(i)))} ${fechaYHora(i)}`;
/** «hoy, 18:24» o «25/12/2026, 18:24». */
export const cuando = (i: InstanteISO, ahora: InstanteISO) => `${dia(i) === dia(ahora) ? "hoy" : soloDia(i)}, ${hora(i)}`;

const unidad = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
/** «2 días 8 horas», «5 horas 12 minutos», «Menos de 1 minuto». */
export function falta(hasta: InstanteISO, ahora: InstanteISO): string {
  const min = Math.floor((Date.parse(hasta) - Date.parse(ahora)) / 60_000);
  if (min < 1) return "Menos de 1 minuto";
  const [d, h, m] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60), min % 60];
  const dias = d ? unidad(d, "día", "días") : "";
  const horas = h ? unidad(h, "hora", "horas") : "";
  return [dias, horas, d || !m ? "" : unidad(m, "minuto", "minutos")].filter(Boolean).join(" ");
}

/** «2 bonos de $ 100.000», «3 × Casco integral»; mientras falte el valor, «2 bonos de compra». */
export function tituloRegalo(tipo: TipoRegalo, cantidad: number, valor: number, descripcion: string): string {
  if (tipo === "producto") {
    const que = descripcion.trim();
    if (!que) return cantidad === 1 ? "Un producto" : `${cantidad} productos`;
    return cantidad === 1 ? capitalizar(que) : `${cantidad} × ${que}`;
  }
  if (tipo === "dinero") return !valor ? "Dinero" : cantidad === 1 ? formatearPesos(valor) : `${cantidad} regalos de ${formatearPesos(valor)}`;
  return `${cantidad} ${cantidad === 1 ? "bono" : "bonos"} de ${valor ? formatearPesos(valor) : "compra"}`;
}

export const personas = (n: number) => `${formatearCantidad(n)} ${n === 1 ? "persona" : "personas"}`;

/** «Laura», «Laura y Kike», «Laura, Kike y 3 más». */
export function enLista(alias: readonly string[]): string {
  if (alias.length <= 2) return alias.join(" y ");
  return alias.length === 3 ? `${alias[0]}, ${alias[1]} y ${alias[2]}` : `${alias[0]}, ${alias[1]} y ${alias.length - 2} más`;
}

export type VistaRegalo = "programado" | "eligiendo" | "ganadores" | "espera" | "vencido" | "reclamo" | "sin-datos" | "completo" | "cancelado";

const con = (r: DetalleRegalo, e: GanadorRegalo["estado"]) => r.ganadores.filter((g) => g.estado === e);
/** Quien dejó pasar el plazo ya no cuenta: el sistema eligió a otra persona. */
export const vigentes = (r: DetalleRegalo) => r.ganadores.filter((g) => g.estado !== "vencido");
const entregado = (g: GanadorRegalo) => g.estado === "enviado" || g.estado === "cumplido";

/** Lo más urgente manda: primero lo atrasado, luego lo que no llegó, luego quien no responde. */
export function vistaDe(r: DetalleRegalo): VistaRegalo {
  if (r.estado === "cancelado") return "cancelado";
  if (r.estado === "programado") return "programado";
  if (r.estado === "cumplido") return "completo";
  if (!r.ganadores.length) return "eligiendo";
  if (con(r, "atrasado").length) return "vencido";
  if (con(r, "en_revision").length) return "reclamo";
  if (con(r, "por_datos").some((g) => g.avisos >= 3)) return "sin-datos";
  return vigentes(r).some(entregado) ? "espera" : "ganadores";
}

/** El bloque de arriba: qué pasa y qué sigue. */
export function bloqueDe(r: DetalleRegalo): { tono: "trebol" | "menta" | "aviso"; etiqueta: string; icono?: NombreIcono; titulo: string; texto: string } {
  const todos = vigentes(r);
  const plazos = todos.flatMap((g) => (g.entregarHasta ? [g.entregarHasta] : [])).sort();
  const hasta = plazos[plazos.length - 1];
  const loQue = r.tipo === "producto" ? `«${r.descripcion ?? r.nombre}»` : formatearPesos(r.valor);
  switch (vistaDe(r)) {
    case "completo":
      return {
        tono: "trebol",
        etiqueta: "Cumplido",
        icono: "check",
        titulo: todos.length === 1 ? "Ya lo recibió" : todos.length === 2 ? "Los dos lo recibieron" : `Los ${todos.length} lo recibieron`,
        texto: "Tus compradores ven este regalo cumplido en tu perfil.",
      };
    case "vencido": {
      const tarde = con(r, "atrasado");
      const plazo = tarde[0]?.entregarHasta;
      return {
        tono: "aviso",
        etiqueta: "Atrasado",
        icono: "reloj",
        titulo: `Te falta entregarle a ${enLista(tarde.map((g) => g.alias))}`,
        texto: `${plazo ? `El plazo era el ${soloDia(plazo)}. ` : ""}Mientras tanto no puedes crear regalos ni rifas nuevas.`,
      };
    }
    case "reclamo": {
      const g = con(r, "en_revision")[0] as GanadorRegalo;
      return g.reclamo
        ? {
            tono: "aviso",
            etiqueta: "Por aclarar",
            icono: "alerta",
            titulo: `${g.alias} dice que no le llegó`,
            texto: `Revisen juntos los datos. ${g.arreglarHasta ? `Si no lo arreglan antes del ${soloDia(g.arreglarHasta)}` : "Si no lo arreglan"}, entra una persona de Clover.`,
          }
        : {
            tono: "aviso",
            etiqueta: "En revisión",
            icono: "reloj",
            titulo: `Revisamos la prueba de ${g.alias}`,
            texto: `No coincide con el regalo. Si te equivocaste de archivo, sube otro. Si está bien, ${g.alias} confirma si le llegó completo.`,
          };
    }
    case "sin-datos": {
      const g = con(r, "por_datos").find((x) => x.avisos >= 3) as GanadorRegalo;
      return {
        tono: "menta",
        etiqueta: "Esperando",
        icono: "reloj",
        titulo: `${g.alias} no ha dejado sus datos`,
        texto: `Le avisamos ${g.avisos} veces. Si no responde${g.datosHasta ? ` antes del ${soloDia(g.datosHasta)}` : ""}, el sistema elige a otra persona de la misma lista.`,
      };
    }
    case "espera": {
      const van = todos.filter(entregado);
      const faltan = todos.filter((g) => !entregado(g));
      const porConfirmar = todos.filter((g) => g.estado === "enviado").map((g) => g.alias);
      return {
        tono: "menta",
        etiqueta: `${van.length} de ${todos.length} ${todos.length === 1 ? "enviado" : "enviados"}`,
        titulo: faltan.length ? `Falta ${enLista(faltan.map((g) => g.alias))}` : `Falta que ${enLista(porConfirmar)} ${porConfirmar.length === 1 ? "confirme" : "confirmen"}`,
        texto: porConfirmar.length ? `${enLista(porConfirmar)} ya ${porConfirmar.length === 1 ? "puede" : "pueden"} ver tu prueba y confirmar.` : "Lo demás ya se recibió.",
      };
    }
    default:
      return {
        tono: "trebol",
        etiqueta: "Por entregar",
        titulo: `${todos.length === 1 ? "Salió" : "Salieron"} ${enLista(todos.map((g) => g.alias))}`,
        texto: `${todos.length === 1 ? `Ya le avisamos. Entrégale ${loQue}` : `Ya les avisamos. Entrégales ${loQue} a cada persona`}${hasta ? ` antes del ${soloDia(hasta)}` : " en 3 días desde que dejen sus datos"}.`,
      };
  }
}

/** La etiqueta de una ronda en la lista, donde no vienen las personas. */
export function etiquetaRonda(r: RondaRegalo): { tipo: TipoEtiqueta; texto: string } {
  if (r.estado === "cumplido") return { tipo: "exito", texto: r.cantidad === 1 ? "Recibido" : "Recibidos" };
  if (r.estado === "programado") return { tipo: "exito", texto: r.estadoTexto };
  return { tipo: r.estado === "cancelado" ? "pendiente" : "activa", texto: r.estadoTexto };
}

export type AccionGanador = "entregar" | "ver-prueba" | "subir-otra" | "escribir";
export interface FilaGanador {
  apoyo: string;
  tipo: TipoEtiqueta;
  estado: string;
  accion?: AccionGanador;
}

export function filaDe(g: GanadorRegalo, ahora: InstanteISO): FilaGanador {
  const conPrueba = g.pruebas.length ? { accion: "ver-prueba" as const } : {};
  switch (g.estado) {
    case "por_datos":
      return { apoyo: g.avisos >= 3 ? `Le avisamos ${g.avisos} veces` : `Se los pedimos ${cuando(g.elegido, ahora)}`, tipo: "pendiente", estado: "Sin datos", accion: "escribir" };
    case "por_entregar":
      return { apoyo: "Ya dejó sus datos", tipo: "exito", estado: "Por entregar", accion: "entregar" };
    case "atrasado":
      return { apoyo: "Ya dejó sus datos", tipo: "alerta", estado: "Atrasado", accion: "entregar" };
    case "enviado":
      return { apoyo: g.enviado ? `Subiste la prueba ${cuando(g.enviado, ahora)}` : "Subiste la prueba", tipo: "pendiente", estado: "Por confirmar", ...conPrueba };
    case "cumplido":
      return { apoyo: g.agradecimiento ? `«${g.agradecimiento}»` : g.cerrado ? `Confirmó el ${soloDia(g.cerrado)}` : "Confirmó que lo recibió", tipo: "exito", estado: "Recibido" };
    case "en_revision":
      return g.reclamo
        ? { apoyo: `Avisó ${cuando(g.reclamo.cuando, ahora)}`, tipo: "pendiente", estado: "No le llegó", ...conPrueba }
        : { apoyo: "La prueba no coincide", tipo: "pendiente", estado: "En revisión", accion: "subir-otra" };
    case "vencido":
      return { apoyo: "No dejó sus datos a tiempo", tipo: "neutra", estado: "Pasó a otra persona" };
  }
}

/** Los cinco pasos de «Cómo va». */
export function pasosDe(r: DetalleRegalo): PasoVisual[] {
  const vista = vistaDe(r);
  const todos = vigentes(r);
  const plazos = todos.flatMap((g) => (g.entregarHasta ? [g.entregarHasta] : [])).sort();
  const hasta = plazos[plazos.length - 1];
  // La lista se cierra un minuto antes de elegir.
  const cierre = r.listaCerrada ?? new Date(Date.parse(r.elegirEn) - 60_000 - 5 * 3_600_000).toISOString();
  const enviados = todos.length > 0 && todos.every((g) => entregado(g) || (g.estado === "en_revision" && g.pruebas.length > 0));
  const hechos = vista === "completo" ? 5 : vista === "programado" || vista === "cancelado" ? 1 : vista === "eligiendo" ? 2 : enviados ? 4 : 3;
  const pasos: [string, string][] = [
    ["Lo programaste", r.programado ? fechaYHora(r.programado) : ""],
    ["Se cierra la lista", fechaYHora(cierre)],
    ["El sistema elige", fechaYHora(r.elegidos ?? r.elegirEn)],
    ["Entregas y subes la prueba", hechos >= 4 ? "" : hasta ? `Hasta el ${soloDia(hasta)}` : "3 días desde que dejen sus datos"],
    [r.cantidad === 1 ? "Confirma que le llegó" : "Confirman que les llegó", ""],
  ];
  return pasos.map(([titulo, fecha], i) => ({ titulo, ...(fecha ? { fecha } : {}), estado: i < hechos ? "hecho" : i === hechos && vista !== "cancelado" ? "actual" : "pendiente" }));
}

/** Lo que se publica en el canal cuando ya lo recibieron. Sin comprobantes ni nombres completos. */
export function textoCanal(r: DetalleRegalo): string {
  const uno = r.cantidad === 1;
  const que = r.tipo === "producto" ? `su regalo: ${r.descripcion ?? r.nombre}` : `su ${r.tipo === "dinero" ? "regalo" : "bono"} de ${formatearPesos(r.valor)}`;
  return `${enLista(vigentes(r).map((g) => g.alias))} ya ${uno ? "recibió" : "recibieron"} ${que}. Gracias por hacer parte de esta rifa.`;
}

/** El primero que viene (programado o eligiéndose), los que le siguen, y los de antes, del más nuevo al más viejo. */
export function separarRondas(rondas: readonly RondaRegalo[]): [RondaRegalo | null, RondaRegalo[], RondaRegalo[]] {
  const vivas = rondas.filter((r) => r.estado === "programado" || r.estado === "cerrado" || r.estado === "solicitado").sort((a, b) => Date.parse(a.elegirEn) - Date.parse(b.elegirEn));
  return [vivas[0] ?? null, vivas.slice(1), rondas.filter((r) => !vivas.includes(r))];
}
