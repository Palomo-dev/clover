/** Textos y reglas puras de regalos, gustos y comunidad. Son los mismos de la web (`cuenta2026`). */
import {
  ErrorDatos,
  celularLegible,
  etapaRegalo,
  fecha,
  hora,
  miles,
  nombreMedioRegalo,
  pesos,
  type DatosRegalo,
  type EtapaRegalo,
  type MiRegalo,
  type MotivoNoInteresa,
  type MotivoNoLlego,
  type PedidoNoInteresa,
  type PorQueVideo,
  type Regalo,
} from "@clover/datos-compradores";
import type { NombreIcono } from "@clover/tokens/iconos";

/** «Motos del Valle S.A.S.» → «Motos del Valle», para las frases. */
export const nombreCorto = (rifador: string): string => rifador.replace(/\s+S\.?\s?A\.?(\s?S\.?)?$/i, "");
/** «1 bono de $ 100.000» → «Bono de $ 100.000». */
export function tituloMio(que: string): string {
  const t = que.replace(/^1 /, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** En medio de una frase: «tu bono de $ 100.000». */
export const enFrase = (que: string): string => que.replace(/^1 /, "");
/** El signo y la cifra nunca quedan en líneas distintas. */
export const pegarPesos = (t: string): string => t.replace(/(\$|\b[A-Z]{3}) (?=\d)/g, "$1\u00a0");

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
/** «viernes», en hora de Colombia. */
export const diaSemana = (iso: string): string => DIAS[new Date(Date.parse(iso) - 5 * 3_600_000).getUTCDay()] ?? "";
/** «hoy a las 18:24» o «el 25/12/2026 a las 18:24». */
export const cuando = (iso: string, ahora: Date): string => (fecha(iso) === fecha(ahora.toISOString()) ? `hoy a las ${hora(iso)}` : `el ${fecha(iso)} a las ${hora(iso)}`);
export const diaHora = (iso: string): string => `${fecha(iso)} · ${hora(iso)}`;
/** Lo que dijo el servidor; si no hubo conexión o no dijo nada, `siNo`. */
export const mensajeError = (e: unknown, siNo: string): string => (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message ? e.message : siNo);

/* ---------- Regalos ---------- */

/** Dónde tiene que mirar la persona antes de responder. */
export function dondeMirar(r: Regalo): string {
  if (r.tipo === "bono") return "Mira tu correo antes de responder.";
  if (r.tipo === "producto") return "Revisa que esté completo antes de responder.";
  const m = r.mio?.datos?.medio;
  return m === "nequi" || m === "daviplata" ? `Mira tu ${nombreMedioRegalo(m)} antes de responder.` : "Mira tu cuenta antes de responder.";
}

/** «*** 3333», «lau***@ejemplo.com» o la ciudad: nunca el dato completo. */
export function destinoTapado(m: MiRegalo | undefined): string {
  const d = m?.datos;
  if (!d) return "";
  if (d.correo) return d.correo.replace(/^(.{1,3})[^@]*/, "$1***");
  if (d.numero) return `*** ${d.numero.slice(-4)}`;
  if (d.llave) return `*** ${d.llave.slice(-4)}`;
  return d.ciudad ?? "";
}

/** Qué pudo pasar, según el tipo de regalo. */
export function motivosNoLlego(r: Regalo): { id: MotivoNoLlego; texto: string; apoyo?: string }[] {
  const m = r.mio?.datos?.medio;
  const donde = r.tipo === "bono" ? "tu correo" : m === "nequi" || m === "daviplata" ? nombreMedioRegalo(m) : "tu cuenta";
  return [
    r.tipo === "producto"
      ? { id: "no_veo", texto: "No me ha llegado", apoyo: "Nadie lo entregó en mi dirección" }
      : { id: "no_veo", texto: r.tipo === "bono" ? "No veo el bono" : "No veo la plata", apoyo: `Revisé ${donde} y no aparece` },
    { id: "llego_menos", texto: "Llegó menos de lo prometido" },
    { id: "datos_mal", texto: "Mis datos estaban mal" },
    { id: "otra", texto: "Otra cosa" },
  ];
}

/** Lo que se revisa antes de enviar, en pares. */
export function resumenDatos(r: Regalo, d: DatosRegalo): { rotulo: string; valor: string }[] {
  const valor = { rotulo: "Valor", valor: pesos(r.valor) };
  if (r.tipo === "bono") return [{ rotulo: "Correo", valor: d.correo ?? "" }, valor];
  if (r.tipo === "producto")
    return [
      { rotulo: "Dirección", valor: d.direccion ?? "" },
      { rotulo: "Ciudad", valor: d.ciudad ?? "" },
      ...(d.talla ? [{ rotulo: "Talla", valor: d.talla }] : []),
      { rotulo: "Regalo", valor: tituloMio(r.mio?.que ?? r.que) },
    ];
  const medio = d.medio ?? "nequi";
  return [
    { rotulo: "Lo recibes en", valor: medio === "cuenta" ? (d.banco ?? "") : nombreMedioRegalo(medio) },
    medio === "llave" ? { rotulo: "Llave", valor: d.llave ?? "" } : { rotulo: "Número", valor: medio === "cuenta" ? (d.numero ?? "") : celularLegible(d.numero ?? "") },
    ...(medio === "cuenta" && d.tipoCuenta ? [{ rotulo: "Tipo de cuenta", valor: d.tipoCuenta === "ahorros" ? "Ahorros" : "Corriente" }] : []),
    { rotulo: "A nombre de", valor: d.titular ?? "" },
    ...(medio === "cuenta" ? [{ rotulo: "Documento", valor: d.documento ?? "" }] : []),
    valor,
  ];
}

/** Qué se le pide o se le cuenta en el bloque de arriba de «Tus regalos». */
export function llamado(r: Regalo, etapa: EtapaRegalo): { etiqueta: string; titulo: string } {
  const que = enFrase(r.mio?.que ?? r.que);
  switch (etapa) {
    case "llego":
      return { etiqueta: "Falta que confirmes", titulo: `¿Ya te llegó tu ${que}?` };
    case "falta":
      return { etiqueta: "Último aviso", titulo: `Deja tus datos antes del ${fecha(r.mio?.datosHasta ?? r.eligeEn)}` };
    case "ganaste":
      return { etiqueta: "Te salió un regalo", titulo: tituloMio(r.mio?.que ?? r.que) };
    case "tarde":
      return { etiqueta: "Atrasado", titulo: `Tu ${que} se pasó del plazo` };
    case "revision":
      return { etiqueta: "En revisión", titulo: `Estamos pendientes de tu ${que}` };
    case "persona":
      return { etiqueta: "Con Clover", titulo: `Revisamos tu ${que}` };
    default:
      return { etiqueta: "En camino", titulo: `Tu ${que} va en camino` };
  }
}

/** La etiqueta de los que ya pasaron. */
export const FIN_REGALO: Partial<Record<EtapaRegalo, string>> = { recibido: "Recibido", no_saliste: "No saliste", vencio: "Se venció", cancelado: "Cancelado" };

/** El regalo que le salió, que espera sus datos y del que todavía no se le ha avisado. */
export const regaloPorAvisar = (lista: Regalo[], vistos: readonly string[], ahora: Date): Regalo | null =>
  lista.find((g) => ["ganaste", "falta"].includes(etapaRegalo(g, ahora)) && !vistos.includes(g.id)) ?? null;

/** Los que se eligen más adelante en una rifa. */
export const regalosPorVenir = (lista: Regalo[], ahora: Date): Regalo[] => lista.filter((g) => g.estado === "programado" && ["pronto", "sin_participar"].includes(etapaRegalo(g, ahora)));

/* ---------- Gustos ---------- */

/** «Los carros» desde «Carros», «La tecnología» desde «Tecnología». */
export function conArticulo(categoria: string): string {
  const n = categoria.trim();
  if (/^(las?|los|el)\s/i.test(n)) return n.charAt(0).toUpperCase() + n.slice(1);
  const bajo = n.toLowerCase();
  const plural = /s$/.test(bajo.split(" ")[0] ?? bajo);
  const femenino = /^(moto|tecnolog|herramienta|vivienda|casa|finca|bicicleta)/.test(bajo);
  return `${plural ? (femenino ? "Las" : "Los") : femenino ? "La" : "El"} ${bajo}`;
}

export interface MarcaNoInteresa {
  clave: string;
  texto: string;
  pedido: PedidoNoInteresa;
}

/** Las opciones que de verdad cambian algo: solo las que atiende quien guarda los datos. */
export function opcionesNoInteresa(p: PorQueVideo): MarcaNoInteresa[] {
  const una = (motivo: MotivoNoInteresa, texto: string): MarcaNoInteresa[] => (p.motivos.includes(motivo) ? [{ clave: motivo, texto, pedido: { motivo } }] : []);
  if (p.premios?.length) {
    const porCategoria = new Map<string, string[]>();
    for (const x of p.premios) porCategoria.set(x.categoria, [...(porCategoria.get(x.categoria) ?? []), x.id]);
    return [
      ...(p.motivos.includes("categoria") ? [...porCategoria].map(([c, premios]) => ({ clave: `categoria:${c}`, texto: conArticulo(c), pedido: { motivo: "categoria" as const, premios } })) : []),
      ...una("varios_premios", "Las rifas con varios premios"),
      ...una("precio", "El precio del boleto"),
    ];
  }
  // El servidor manda «electrodomésticos» sin artículo.
  const cual = p.categoria ? conArticulo(p.categoria).replace(/^./, (l) => l.toLowerCase()) : "";
  return [
    ...una("categoria", cual ? `No me ${/^(las|los) /.test(cual) ? "interesan" : "interesa"} ${cual}` : "No me interesa este tipo de premio"),
    ...una("precio", "Está muy caro para mí"),
    ...una("repetido", "Ya lo vi muchas veces"),
    ...una("rifador", "No quiero ver a este rifador"),
    ...una("video", "Solo este video"),
  ];
}

/** Junta los pedidos de un combo: todas las categorías en uno. */
export function juntarPedidos(marcas: MarcaNoInteresa[]): PedidoNoInteresa[] {
  const premios = marcas.flatMap((m) => m.pedido.premios ?? []);
  const otros = marcas.filter((m) => !m.pedido.premios).map((m) => m.pedido);
  return premios.length ? [{ motivo: "categoria", premios }, ...otros] : otros;
}

export const ICONO_RAZON: Record<PorQueVideo["razones"][number]["icono"], NombreIcono> = { gusto: "guardar", tema: "empresa", lugar: "ubicacion", persona: "seguir", reloj: "reloj", nuevo: "rayo" };

/** «6 miembros». */
export const miembros = (n: number): string => `${miles(n)} ${n === 1 ? "miembro" : "miembros"}`;
