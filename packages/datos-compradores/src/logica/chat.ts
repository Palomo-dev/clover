/**
 * Regla del chat: no se comparten teléfonos ni enlaces de pago.
 * Esta función es una ayuda para la interfaz (avisar mientras se escribe y simular el eco local).
 * El filtro que vale es el del servidor.
 */

export const TELEFONO_OCULTO = 'teléfono oculto';
export const ENLACE_OCULTO = 'enlace de pago oculto';

// Celulares y fijos de Colombia, con o sin +57, con espacios, puntos o guiones.
const TELEFONO = /(?:\+?57[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\d{3}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{3})/g;
// Enlaces web (con o sin protocolo) y menciones de servicios de pago por enlace.
const ENLACE = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|co|me|link|ly|io|app|pay)(?:\/\S*)?/gi;

export interface Filtrado {
  texto: string;
  ocultos: ('telefono' | 'enlace_pago')[];
}

export function pareceTelefono(texto: string): boolean {
  return new RegExp(TELEFONO.source).test(texto);
}

export function pareceEnlace(texto: string): boolean {
  return new RegExp(ENLACE.source, 'i').test(texto);
}

/**
 * Parece un número de tarjeta: de 13 a 19 cifras seguidas, con o sin espacios o guiones (C30, C31).
 * Esos mensajes no se envían; la tarjeta solo se escribe en el formulario de la pasarela de pagos.
 */
export function pareceTarjeta(texto: string): boolean {
  return /(?:\d[\s-]?){12,18}\d/.test(texto);
}

export const AVISO_TARJETA =
  'No enviamos ese mensaje porque parece un número de tarjeta. Escríbelo solo en el formulario de la pasarela de pagos.';

export function filtrarMensaje(texto: string): Filtrado {
  const ocultos: Filtrado['ocultos'] = [];
  let limpio = texto.replace(ENLACE, () => {
    if (!ocultos.includes('enlace_pago')) ocultos.push('enlace_pago');
    return `[${ENLACE_OCULTO}]`;
  });
  limpio = limpio.replace(TELEFONO, () => {
    if (!ocultos.includes('telefono')) ocultos.push('telefono');
    return `[${TELEFONO_OCULTO}]`;
  });
  return { texto: limpio, ocultos };
}

/** Parte un texto filtrado en trozos para pintar el dato oculto con su estilo. */
export function trozos(texto: string): { texto: string; oculto: boolean }[] {
  const salida: { texto: string; oculto: boolean }[] = [];
  const re = /\[(teléfono oculto|enlace de pago oculto)\]/g;
  let ultimo = 0;
  for (const m of texto.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > ultimo) salida.push({ texto: texto.slice(ultimo, i), oculto: false });
    salida.push({ texto: m[1] ?? '', oculto: true });
    ultimo = i + m[0].length;
  }
  if (ultimo < texto.length) salida.push({ texto: texto.slice(ultimo), oculto: false });
  return salida;
}

/** Los boletos que alguien tiene en una rifa, en un renglón: «Tu boleto 0427», «Tus boletos 0427 y 0688», «Tienes 5 boletos». */
export function textoTusBoletos(numeros: readonly string[]): string {
  if (numeros.length === 0) return '';
  if (numeros.length === 1) return `Tu boleto ${numeros[0]}`;
  if (numeros.length > 3) return `Tienes ${numeros.length} boletos`;
  return `Tus boletos ${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}`;
}

/** El que se abre cuando hay varios: el ganador, o el primero. */
export function boletoPrincipal<T extends { boleto: { estado: string } }>(boletos: readonly T[]): T | null {
  return boletos.find((b) => b.boleto.estado === 'ganador') ?? boletos[0] ?? null;
}

/** Texto del aviso de bloqueo que va bajo el mensaje, para quien lo recibe. */
export function avisoBloqueo(oculto: 'telefono' | 'enlace_pago'): string {
  return oculto === 'telefono'
    ? 'Ocultamos un número de teléfono. Las conversaciones se quedan en Clover para que todo quede registrado y protegido.'
    : 'Ocultamos un enlace de pago. Los boletos se pagan solo dentro de Clover, con la pasarela de pagos, y quedan a tu nombre.';
}
