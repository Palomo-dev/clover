/**
 * Bloqueo de teléfonos y enlaces de pago en el chat (R23, R24, R26, grupos). La detección y el
 * reemplazo son de `ocultarContactos` del paquete; aquí se parte el texto filtrado en trozos
 * para pintar cada fragmento oculto como píldora «Teléfono oculto» o «Enlace oculto».
 */
import { AVISOS_CHAT, ocultarContactos, type AvisoOcultado } from "@clover/datos-rifadores";

export { AVISOS_CHAT };

/** Lo que deja `ocultarContactos` en lugar de lo oculto. */
export const MARCA_OCULTO = "••••";

export const TEXTO_OCULTO: Record<AvisoOcultado, string> = {
  telefono: "Teléfono oculto",
  "enlace-pago": "Enlace oculto",
};

export type Parte = { tipo: "texto"; texto: string } | { tipo: "oculto"; aviso: AvisoOcultado; /** Lo que dice el servidor: «Correo oculto». */ texto?: string };

/** El servidor deja «[teléfono oculto]», «[correo oculto]»… en lugar de lo que quitó. */
const MARCA_SERVIDOR = /\[([^[\]]{2,40}) oculto\]/g;
const deServidor = (que: string): Parte => {
  const aviso: AvisoOcultado = /enlace|pago|tarjeta/i.test(que) ? "enlace-pago" : "telefono";
  return { tipo: "oculto", aviso, ...(/^(teléfono|enlace de pago)$/i.test(que) ? {} : { texto: `${que.charAt(0).toUpperCase()}${que.slice(1)} oculto` }) };
};
export const textoDeParte = (p: Parte): string => (p.tipo === "texto" ? p.texto : (p.texto ?? TEXTO_OCULTO[p.aviso]));

/** Para las vistas previas: «Escríbeme al Teléfono oculto». */
export const sinMarcas = (texto: string): string => textoPlano(partesDeMensaje(texto));

/**
 * Parte un texto ya filtrado en trozos de texto y fragmentos ocultos. Si se conoce el original
 * (eco local de lo que escribió el rifador), cada fragmento sabe si era teléfono o enlace; si no,
 * se usa el primer aviso del mensaje.
 */
export function partesDeMensaje(filtrado: string, avisos: readonly AvisoOcultado[] = [], original?: string): Parte[] {
  if (filtrado.search(MARCA_SERVIDOR) >= 0) {
    const de = filtrado.split(MARCA_SERVIDOR);
    // `split` con un grupo deja, en los lugares impares, lo que se ocultó.
    return de.flatMap((t, i): Parte[] => (i % 2 ? [deServidor(t)] : t ? [{ tipo: "texto", texto: t }] : []));
  }
  const trozos = filtrado.split(MARCA_OCULTO);
  const porDefecto: AvisoOcultado = avisos[0] ?? "telefono";
  const partes: Parte[] = [];
  let resto = original;
  trozos.forEach((trozo, i) => {
    if (trozo) partes.push({ tipo: "texto", texto: trozo });
    if (resto !== undefined && resto.startsWith(trozo)) resto = resto.slice(trozo.length);
    if (i === trozos.length - 1) return;
    let aviso = porDefecto;
    if (resto !== undefined) {
      const siguiente = trozos[i + 1] ?? "";
      const fin = siguiente ? resto.indexOf(siguiente) : resto.length;
      const escondido = fin > 0 ? resto.slice(0, fin) : "";
      const detectado = escondido ? ocultarContactos(escondido).avisos[0] : undefined;
      if (detectado) aviso = detectado;
      resto = fin > 0 ? resto.slice(fin) : resto;
    }
    partes.push({ tipo: "oculto", aviso });
  });
  return partes;
}

/** Avisos únicos en el orden en que aparecen (para pintar un aviso por tipo bajo el mensaje). */
export function avisosDe(partes: readonly Parte[]): AvisoOcultado[] {
  const vistos: AvisoOcultado[] = [];
  for (const p of partes) if (p.tipo === "oculto" && !vistos.includes(p.aviso)) vistos.push(p.aviso);
  return vistos;
}

/** Texto plano para vistas previas y lectores de pantalla: «… Enlace oculto». */
export function textoPlano(partes: readonly Parte[]): string {
  return partes.map(textoDeParte).join("");
}

/** Qué ocultaría el sistema si se enviara este texto (aviso antes de enviar, errores de formulario). */
export function detectarContactos(texto: string): AvisoOcultado[] {
  return texto.trim() ? ocultarContactos(texto).avisos : [];
}

/** Error de formulario si el texto lleva teléfono o enlace (perfil, novedad, respuesta pública). */
export function errorContacto(texto: string, mensajes: Record<AvisoOcultado, string>): string | null {
  const avisos = detectarContactos(texto);
  if (avisos.includes("telefono")) return mensajes.telefono;
  if (avisos.includes("enlace-pago")) return mensajes["enlace-pago"];
  return null;
}

/** Promesas de ganar que el asistente detecta en textos públicos (guionizado). */
const PROMESAS = /(aqu[ií] s[ií] ganas|gana seguro|seguro te la llevas|seguro te la ganas|seguro ganas|ganar es f[aá]cil|tu suerte va a cambiar)/i;

export function promesaEn(texto: string): string | null {
  const m = PROMESAS.exec(texto);
  return m ? m[0] : null;
}
