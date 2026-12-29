/**
 * Flujo 7 · lógica pura de perfil, videos, asistente y respuestas automáticas.
 * Textos de error y de ejemplo de diseno/rifa/f7.md; cifras siempre desde los datos.
 */
import {
  capitalizar,
  cifrasEnPalabras,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  mesEnPalabras,
  ocultarContactos,
  type ReglasRifa,
  type Rifa,
  type Rifador,
  type TemaAutomatico,
  type Video,
} from '@clover/datos-rifadores';

// ---------------------------------------------------------------- Promesas de ganar

/** Frases que prometen ganar (regla de contenido «Promesas como “gana seguro”»). */
const PROMESAS: RegExp[] = [
  /gan[aá]s?\s+segur[oa]/i,
  /segur[oa]\s+(?:te\s+la\s+llevas|ganas|ganar[aá]s|que\s+ganas)/i,
  /aqu[ií]\s+s[ií]\s+ganas/i,
  /g[aá]natel[ao]/i,
  /premio\s+asegurado/i,
  /ganador\s+asegurado/i,
  /no\s+pierdes/i,
  /100\s*%\s*segur[oa]/i,
];

/** Devuelve la frase con la promesa tal como la escribió, o `null`. */
export function detectarPromesa(texto: string): string | null {
  for (const re of PROMESAS) {
    const m = re.exec(texto);
    if (m) return m[0];
  }
  return null;
}

// ---------------------------------------------------------------- Errores de texto público

export const MAX_NOMBRE = 40;
export const MAX_DESCRIPCION = 300;
export const MAX_TEXTO_VIDEO = 150;

/** Errores de la descripción del perfil (R19, variante 5). */
export function erroresDescripcion(texto: string): string[] {
  const errores: string[] = [];
  if (texto.length > MAX_DESCRIPCION) errores.push(`Máximo ${MAX_DESCRIPCION} caracteres. Llevas ${texto.length}.`);
  const { avisos } = ocultarContactos(texto);
  if (avisos.includes('telefono')) errores.push('Quita el número de teléfono. Los datos de contacto no se publican en Clover.');
  if (avisos.includes('enlace-pago')) errores.push('Quita el enlace. Tu perfil no puede llevar enlaces.');
  const promesa = detectarPromesa(texto);
  if (promesa) errores.push(`Quita “${promesa}”. En Clover no se promete ganar.`);
  return errores;
}

export function errorNombre(nombre: string): string | null {
  if (!nombre.trim()) return 'Escribe tu nombre público.';
  return null;
}

/**
 * Errores del texto del video (R20, variante 13). La promesa usa el mismo texto que el perfil
 * (R19): «Quita “…”. En Clover no se promete ganar.»
 */
export function erroresTextoVideo(texto: string): string[] {
  const errores: string[] = [];
  if (texto.length > MAX_TEXTO_VIDEO) errores.push(`Máximo ${MAX_TEXTO_VIDEO} caracteres. Llevas ${texto.length}.`);
  const { avisos } = ocultarContactos(texto);
  if (avisos.includes('telefono')) errores.push('Quita el número de teléfono del texto. Los datos de contacto no se publican en Clover.');
  if (avisos.includes('enlace-pago')) errores.push('Quita el enlace del texto. Los videos no pueden llevar enlaces.');
  const promesa = detectarPromesa(texto);
  if (promesa) errores.push(`Quita “${promesa}”. En Clover no se promete ganar.`);
  return errores;
}

// ---------------------------------------------------------------- Video: fecha y precio

/** Lo que el asistente propone agregar al texto: «Sorteo el 15/01/2027 con la Lotería de Medellín. Boleto a $ 80.000.» */
export function fraseSorteoYPrecio(rifa: Pick<Rifa, 'fechaSorteo' | 'loteria' | 'precio'>): string {
  return `Sorteo el ${formatearFecha(rifa.fechaSorteo)} con la ${loteria(rifa.loteria).nombre}. Boleto a ${formatearPesos(rifa.precio)}.`;
}

/** El texto dice la fecha del sorteo y el precio del boleto. */
export function mencionaFechaYPrecio(texto: string, rifa: Pick<Rifa, 'fechaSorteo' | 'precio'>): boolean {
  const limpio = texto.replace(/\s+/g, ' ');
  const precio = formatearPesos(rifa.precio).replace(/\s/g, ' ');
  return limpio.includes(formatearFecha(rifa.fechaSorteo)) && (limpio.includes(precio) || limpio.includes(precio.replace('$ ', '$')));
}

/** Une el texto y la frase nueva con un espacio. */
export function agregarFrase(texto: string, frase: string): string {
  const base = texto.trim();
  return base ? `${base}${/[.!?…]$/.test(base) ? '' : '.'} ${frase}` : frase;
}

/** El cuadro elegido como portada, en JPG. `null` si el navegador no lo puede sacar: queda solo el segundo. */
export function cuadroDeVideo(url: string, segundo: number): Promise<Blob | null> {
  return new Promise((listo) => {
    const v = document.createElement('video');
    const fin = (b: Blob | null) => {
      clearTimeout(limite);
      v.removeAttribute('src');
      listo(b);
    };
    const limite = setTimeout(() => fin(null), 8000);
    v.muted = true;
    v.preload = 'auto';
    v.onerror = () => fin(null);
    v.onloadeddata = () => {
      v.onseeked = () => {
        const lienzo = document.createElement('canvas');
        lienzo.width = v.videoWidth;
        lienzo.height = v.videoHeight;
        const dibujo = lienzo.getContext('2d');
        if (!dibujo || !v.videoWidth) return fin(null);
        dibujo.drawImage(v, 0, 0);
        lienzo.toBlob(fin, 'image/jpeg', 0.88);
      };
      v.currentTime = Math.min(segundo, Math.max(0, v.duration - 0.1));
    };
    v.src = url;
  });
}

/** `mm:ss` de una duración en segundos. */
export function mmss(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Tamaño de archivo en MB enteros: 48 MB. */
export function megas(bytes: number): string {
  return `${formatearCantidad(Math.max(1, Math.round(bytes / (1024 * 1024))))} MB`;
}

export const VIDEO_MIN_S = 15;
export const VIDEO_MAX_S = 60;
export const VIDEO_MAX_MB = 200;

/** Revisa tipo y peso antes de leer el video. */
export function errorArchivoVideo(nombre: string, tipo: string, bytes: number): string | null {
  const valido = /^video\/(mp4|quicktime)$/.test(tipo) || /\.(mp4|mov)$/i.test(nombre);
  if (!valido) return 'No podemos leer este archivo. Usa un video MP4 o MOV.';
  if (bytes > VIDEO_MAX_MB * 1024 * 1024) return `El video pesa ${formatearCantidad(Math.round(bytes / (1024 * 1024)))} MB. El máximo es ${VIDEO_MAX_MB} MB.`;
  return null;
}

/** Revisa forma y duración una vez leído. */
export function errorMedidasVideo(ancho: number, alto: number, segundos: number): string | null {
  if (ancho > alto) return 'Este video es horizontal. Clover solo publica videos verticales (9:16).';
  if (segundos > VIDEO_MAX_S) return `El video dura ${mmss(segundos)}. El máximo es ${mmss(VIDEO_MAX_S)}.`;
  if (segundos < VIDEO_MIN_S) return `El video dura ${mmss(segundos)}. El mínimo es ${mmss(VIDEO_MIN_S)}.`;
  return null;
}

/** Título del video para la lista (R21): la primera frase del texto, sin pasar de 60 caracteres. */
export function tituloDesdeTexto(texto: string, archivo: string): string {
  const frase = texto.trim().split(/(?<=[.!?])\s/)[0]?.replace(/[.!?]$/, '') ?? '';
  if (frase) return frase.length > 60 ? `${frase.slice(0, 59).trimEnd()}…` : frase;
  return archivo.replace(/\.[a-z0-9]+$/i, '');
}

// ---------------------------------------------------------------- Mis videos

export type FiltroVideo = 'todos' | 'En revisión' | 'Publicado' | 'Rechazado' | 'Retirado';

export const FILTROS: { id: FiltroVideo; texto: string; vacio: string }[] = [
  { id: 'todos', texto: 'Todos', vacio: '' },
  { id: 'En revisión', texto: 'En revisión', vacio: 'No tienes videos en revisión.' },
  { id: 'Publicado', texto: 'Publicados', vacio: 'No tienes videos publicados.' },
  { id: 'Rechazado', texto: 'Rechazados', vacio: 'No tienes videos rechazados.' },
  { id: 'Retirado', texto: 'Retirados', vacio: 'No tienes videos retirados.' },
];

export function contarPorEstado(videos: Video[]): Record<FiltroVideo, number> {
  const c: Record<FiltroVideo, number> = { todos: videos.length, 'En revisión': 0, Publicado: 0, Rechazado: 0, Retirado: 0 };
  for (const v of videos) c[v.estado] += 1;
  return c;
}

/** Cifras del mes (fila de métricas): suma de los videos publicados enviados en el mes de `hoy`. */
export function metricasDelMes(videos: Video[], hoy: string): { vistas: number; guardados: number; ventas: number; titulo: string } {
  const mes = hoy.slice(0, 7);
  const delMes = videos.filter((v) => v.estado === 'Publicado' && v.enviado.slice(0, 7) === mes);
  return {
    vistas: delMes.reduce((s, v) => s + v.vistas, 0),
    guardados: delMes.reduce((s, v) => s + v.guardados, 0),
    ventas: delMes.reduce((s, v) => s + v.ventas, 0),
    titulo: `${capitalizar(mesEnPalabras(hoy))} de ${hoy.slice(0, 4)} · videos publicados`,
  };
}

const VERBO: Record<Video['estado'], string> = {
  'En revisión': 'Enviado el',
  Publicado: 'Publicado el',
  Rechazado: 'Rechazado el',
  Retirado: 'Retirado el',
};

/** «Publicado el 24/11/2026 · 00:30». */
export function lineaVideo(v: Video): string {
  return `${VERBO[v.estado]} ${formatearFecha(v.enviado)} · ${v.duracion}`;
}

export function cifraOGuion(v: Video, n: number): string {
  return v.estado === 'En revisión' || v.estado === 'Rechazado' ? '—' : formatearCantidad(n);
}

// ---------------------------------------------------------------- Respuestas automáticas

/** Temas que se eligen en R28 (el pago por fuera nunca se contesta: va en «Nunca contesta»). */
export const TEMAS_VISIBLES: { id: TemaAutomatico; titulo: string; enDialogo: string }[] = [
  { id: 'fecha', titulo: 'Fecha y lotería del sorteo', enDialogo: 'fecha y lotería del sorteo' },
  { id: 'precio', titulo: 'Precio y boletos disponibles', enDialogo: 'precio y boletos disponibles' },
  { id: 'premio', titulo: 'Cómo se elige al ganador', enDialogo: 'cómo se elige al ganador' },
  { id: 'autorizacion', titulo: 'Autorización y garantías', enDialogo: 'autorización y garantías' },
  { id: 'entrega', titulo: 'Entrega del premio', enDialogo: 'entrega del premio' },
];

/** Une con comas e «y» al final: «a, b y c». */
export function unirConY(partes: string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** Cifras del ganador según el catálogo de tamaños (3 para 1.000 boletos). */
export function cifrasDelGanador(rifa: Pick<Rifa, 'boletos'>, reglas: ReglasRifa): number {
  const t = reglas.tamanos.find((x) => x.boletos === rifa.boletos);
  if (!t) return String(Math.max(0, rifa.boletos - 1)).length;
  return t.regla.tipo === 'ultimas-cifras' ? t.regla.cifras : t.regla.cifrasNumero + t.regla.cifrasSerie;
}

/** Boletos que quedan a la venta: emitidos menos vendidos y reservados. */
export function disponibles(rifa: Pick<Rifa, 'boletos' | 'vendidos' | 'reservados'>): number {
  return rifa.boletos - rifa.vendidos - rifa.reservados;
}

/** Ejemplo de lo que diría el asistente en cada tema (R28, «Casilla con ejemplo»). */
export function ejemploTema(tema: TemaAutomatico, rifa: Rifa, reglas: ReglasRifa, rifador: Pick<Rifador, 'ciudad'>): string {
  const fecha = formatearFecha(rifa.fechaSorteo);
  const lot = loteria(rifa.loteria).nombre;
  switch (tema) {
    case 'fecha':
      return `El sorteo es el ${fecha} a las ${rifa.horaSorteo}, con la ${lot}.`;
    case 'precio':
      return `Cada boleto cuesta ${formatearPesos(rifa.precio)}. Quedan ${formatearCantidad(disponibles(rifa))} de ${formatearCantidad(rifa.boletos)}.`;
    case 'premio':
      return `Gana el boleto cuyas últimas ${cifrasEnPalabras(cifrasDelGanador(rifa, reglas))} cifras coinciden con las del premio mayor de la ${lot} del ${fecha}.`;
    case 'autorizacion':
      return `La rifa está autorizada con la ${rifa.autorizacion ?? 'resolución en trámite'} y tiene ${rifa.poliza?.numero ?? 'póliza'} por ${formatearPesos(rifa.poliza?.valorAsegurado ?? rifa.premio.valor)}.`;
    case 'entrega':
      return `Se entrega en nuestra sede de ${rifador.ciudad}, matriculada y con SOAT. Coordinamos la fecha con quien gane.`;
    case 'ganador':
      return 'Clover le avisa a quien gana por la app y por correo. Nadie paga por recibir el premio.';
    case 'pago':
      return '';
  }
}

/** Tema de una respuesta del registro, por sus palabras (el registro no trae el tema). */
export function temaDeRegistro(pregunta: string, respuesta: string): TemaAutomatico | null {
  const t = `${pregunta} ${respuesta}`.toLowerCase();
  if (/autorizad|p[oó]liza|resoluci[oó]n|res\./.test(t)) return 'autorizacion';
  if (/vale|cuesta|precio|quedan/.test(t)) return 'precio';
  if (/elig|ganador|cifras/.test(t)) return 'premio';
  if (/entreg/.test(t)) return 'entrega';
  if (/sorteo|cu[aá]ndo|hora|loter[ií]a/.test(t)) return 'fecha';
  return null;
}
