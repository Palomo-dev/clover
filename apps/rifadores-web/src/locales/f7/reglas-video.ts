/** R20 · reglas del video: qué se pide, qué no se acepta y los textos de cada error. */
import { formatearCantidad, formatearFecha, formatearPesos, ocultarContactos, type Rifa } from '@clover/datos-rifadores';
import { detectarPromesa, MAX_TEXTO_VIDEO, mencionaFechaYPrecio, mmss, VIDEO_MAX_MB, VIDEO_MAX_S, VIDEO_MIN_S } from './logica';

const MB = 1024 * 1024;

export interface ErrorVideo {
  titulo: string;
  texto: string;
}

export interface MedidasVideo {
  ancho: number;
  alto: number;
  segundos: number;
}

export const NO_SE_LEE: ErrorVideo = { titulo: 'No pudimos leer ese video', texto: 'Usa un archivo MP4 o MOV.' };

/** Tipo y peso, antes de leer el video. */
export function errorDeArchivo(nombre: string, tipo: string, bytes: number): ErrorVideo | null {
  if (!/^video\/(mp4|quicktime)$/.test(tipo) && !/\.(mp4|mov)$/i.test(nombre)) return NO_SE_LEE;
  if (bytes > VIDEO_MAX_MB * MB) return { titulo: `Ese video pesa ${formatearCantidad(Math.round(bytes / MB))} MB`, texto: `El máximo es ${VIDEO_MAX_MB} MB. Baja la calidad o recórtalo.` };
  return null;
}

/** Forma y duración, ya leído. */
export function errorDeMedidas({ ancho, alto, segundos }: MedidasVideo): ErrorVideo | null {
  if (ancho > alto) return { titulo: 'Ese video está acostado', texto: 'Grábalo con el celular parado, en vertical.' };
  if (segundos >= VIDEO_MAX_S + 1) return { titulo: `Ese video dura ${mmss(segundos).replace(/^0/, '')}`, texto: `El máximo es ${VIDEO_MAX_S} segundos. Recórtalo en tu computador.` };
  if (Math.round(segundos) < VIDEO_MIN_S) return { titulo: `Ese video dura ${Math.round(segundos)} segundos`, texto: `El mínimo es ${VIDEO_MIN_S} segundos.` };
  return null;
}

/** El primer problema del texto del video, o `''`. */
export function errorTextoVideo(texto: string): string {
  const sobran = texto.length - MAX_TEXTO_VIDEO;
  if (sobran > 0) return `Te pasaste por ${sobran} ${sobran === 1 ? 'letra' : 'letras'}.`;
  const { avisos } = ocultarContactos(texto);
  if (avisos.includes('telefono')) return 'Quita el teléfono. Los compradores te escriben por Clover.';
  if (avisos.includes('enlace-pago')) return 'Quita el enlace. Los videos no pueden llevar enlaces.';
  const promesa = detectarPromesa(texto);
  return promesa ? `«${promesa.charAt(0).toUpperCase()}${promesa.slice(1)}» es una promesa. Nadie puede asegurar un premio.` : '';
}

/** Lo que el asistente propone agregar: «Boleto: $ 80.000. Sorteo: 15/01/2027.» */
export const fraseFechaYPrecio = (rifa: Pick<Rifa, 'fechaSorteo' | 'precio'>) => `Boleto: ${formatearPesos(rifa.precio)}. Sorteo: ${formatearFecha(rifa.fechaSorteo)}.`;

// ---------------------------------------------------------------- revisión previa

export interface Observacion {
  /** `fecha` ofrece agregarla al texto. Con la API, el código del servidor. */
  id: string;
  titulo: string;
  texto: string;
  /** Segundo del video donde pasa. */
  segundo?: number;
}

export interface Revision {
  cumplen: string[];
  observaciones: Observacion[];
}

/** Las nueve reglas, con lo que cumple y lo que falta. `audio`: lo que se oye en el video (hoy, solo en el de ejemplo). */
export function revisar({ texto, rifa, vertical, audio }: { texto: string; rifa: Rifa; vertical: boolean; audio?: { frase: string; segundo: number } | undefined }): Revision {
  const cumplen: string[] = [];
  const observaciones: Observacion[] = [];
  if (vertical) cumplen.push('Está en vertical');
  cumplen.push('Va con una rifa en venta', 'Se ve el premio', 'Solo hay adultos', 'Sin dinero en efectivo ni lujo');
  if (ocultarContactos(texto).avisos.length) observaciones.push({ id: 'contacto', titulo: 'Hay un teléfono o un enlace', texto: 'Quítalo del texto. Los compradores te escriben por Clover.' });
  else cumplen.push('Sin teléfonos ni enlaces');
  cumplen.push(rifa.autorizacion ? 'Sin menores de edad' : 'No dice que tenga autorización');
  if (mencionaFechaYPrecio(texto, rifa)) cumplen.push('Dice la fecha y el precio');
  else observaciones.unshift({ id: 'fecha', titulo: 'Falta la fecha y el precio', texto: 'No se oyen ni se leen en el video. Puedes ponerlos en el texto.' });
  const promesa = detectarPromesa(texto);
  if (audio) observaciones.push({ id: 'promesa', titulo: 'Suena a promesa', texto: `En el segundo ${audio.segundo} dices «${audio.frase}». Repite esa parte o córtala.`, segundo: audio.segundo });
  else if (promesa) observaciones.push({ id: 'promesa', titulo: 'Suena a promesa', texto: `Quita «${promesa}» del texto.` });
  else cumplen.push('Sin promesas de ganar');
  return { cumplen, observaciones };
}

// ---------------------------------------------------------------- lo que se le dice a quien sube

export const DEBE_TENER = ['Formato vertical, de 15 a 60 segundos', 'Una rifa que esté en venta', 'El premio real, el mismo de la rifa', 'Solo personas adultas', 'La fecha del sorteo y el precio del boleto'];

export const NO_PUEDE_TENER = ['Menores de edad', 'Dinero en efectivo ni lujo ostentoso', 'Promesas como «seguro ganas»', 'Teléfonos, redes, enlaces o datos de pago'];
/** Solo si la rifa no tiene autorización. */
export const SIN_AUTORIZACION = 'Decir que la rifa tiene autorización o póliza: todavía no las tiene';

export const REGLAS_VIDEO: readonly { titulo: string; texto: string }[] = [
  { titulo: 'El video', texto: 'Vertical, de 15 a 60 segundos, con el premio real sobre un fondo limpio.' },
  { titulo: 'Las personas', texto: 'Solo adultos. Nunca menores de edad, ni de fondo.' },
  { titulo: 'Lo que dices', texto: 'Di o escribe la fecha del sorteo y el precio. Nada de «seguro ganas», ni de «últimos boletos» si no es verdad. Nada que invite a endeudarse.' },
  { titulo: 'Lo que no se muestra', texto: 'Dinero en efectivo, lujo ostentoso, casinos o apuestas.' },
  { titulo: 'Contacto y pagos', texto: 'Sin teléfonos, redes, correos, enlaces ni cuentas. Los boletos se pagan solo en Clover.' },
  { titulo: 'Lo que agrega Clover', texto: 'El sello de tu rifa y la línea de juego responsable salen solos en el video.' },
];
