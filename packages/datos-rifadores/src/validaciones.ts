/**
 * Validaciones de formularios y del chat. Devuelven el mensaje de error en español
 * (el que se muestra en rojo funcional bajo el campo) o `null` si el valor es válido.
 */
import { formatearPesos } from './formato';
import { simular } from './simulador';
import { buscarTamano, esFechaSorteoValida } from './sorteo';
import type { AvisoOcultado, CantidadBoletos, FechaISO, IdLoteria, Pesos, PropositoArchivo, ReglasRifa } from './tipos';

export type MensajeError = string | null;

export function validarCorreo(correo: string): MensajeError {
  if (!correo.trim()) return 'Escribe tu correo.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo.trim()) ? null : 'Revisa el correo: falta la @ o el dominio.';
}

/** Celular colombiano: 10 dígitos que empiezan por 3. */
export function validarCelular(celular: string): MensajeError {
  const d = celular.replace(/\D/g, '');
  if (!d) return 'Escribe tu celular.';
  return /^3\d{9}$/.test(d) ? null : 'El celular tiene 10 dígitos y empieza por 3.';
}

/** Código de verificación de 6 dígitos (R2). */
export function validarCodigo(codigo: string): MensajeError {
  return /^\d{6}$/.test(codigo) ? null : 'El código tiene 6 dígitos.';
}

/** NIT con dígito de verificación: `900.000.000-0`. Valida el formato, no el dígito. */
export function validarNit(nit: string): MensajeError {
  return /^\d{3}\.?\d{3}\.?\d{3}-\d$/.test(nit.trim()) ? null : 'Escribe el NIT con el dígito de verificación: 900.000.000-0.';
}

export function validarCedula(cedula: string): MensajeError {
  const d = cedula.replace(/\D/g, '');
  return d.length >= 6 && d.length <= 10 ? null : 'La cédula tiene entre 6 y 10 dígitos.';
}

/** Número de cuenta bancaria (R5): entre 6 y 20 dígitos. */
export function validarCuenta(cuenta: string): MensajeError {
  const d = cuenta.replace(/[\s-]/g, '');
  return /^\d{6,20}$/.test(d) ? null : 'El número de cuenta tiene entre 6 y 20 dígitos.';
}

/** La cuenta debe estar a nombre del rifador (R5). */
export function validarTitular(titular: string, nombreRifador: string): MensajeError {
  const norma = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return norma(titular) === norma(nombreRifador) ? null : 'La cuenta debe estar a tu nombre.';
}

/**
 * La cantidad debe estar en el catálogo; un tamaño «por validar» solo se acepta en ensayo.
 * Los mensajes no enumeran tamaños: la pantalla los muestra desde el catálogo.
 */
export function validarCantidadBoletos(n: number, reglas: ReglasRifa, ensayo: boolean): MensajeError {
  const t = buscarTamano(n, reglas.tamanos);
  if (!t) return 'Elige una de las cantidades disponibles.';
  if (t.estado === 'por validar' && !ensayo) return NOTA_POR_VALIDAR;
  return null;
}

/** Nota corta de los tamaños «por validar». */
export const NOTA_POR_VALIDAR = 'Falta que el operador apruebe este tamaño.';

export function validarPrecio(precio: Pesos): MensajeError {
  if (!Number.isInteger(precio) || precio <= 0) return 'Escribe el precio del boleto en pesos.';
  if (precio % 100 !== 0) return 'El precio va en múltiplos de $ 100.';
  return null;
}

export function validarValorPremio(valor: Pesos): MensajeError {
  return Number.isInteger(valor) && valor > 0 ? null : 'Escribe el valor del premio en pesos.';
}

/** Regla del premio mínimo: el mensaje de `COMUN.md`. */
export function validarPremioMinimo(boletos: CantidadBoletos, precio: Pesos, valorPremio: Pesos, reglas: ReglasRifa): MensajeError {
  const r = simular({ boletos, precio, valorPremio, porcentajes: reglas.porcentajes });
  if (r.cumplePremioMinimo) return null;
  return `Con este precio, el premio debe valer al menos ${formatearPesos(r.premioMinimo)}. El tuyo vale ${formatearPesos(valorPremio)}. Baja el precio o la cantidad de boletos.`;
}

export function validarFechaSorteo(fecha: FechaISO | undefined, idLoteria: IdLoteria | undefined, hoy: FechaISO, reglas: ReglasRifa): MensajeError {
  if (!idLoteria) return 'Elige la lotería.';
  if (!fecha) return 'Elige la fecha del sorteo.';
  return esFechaSorteoValida(fecha, idLoteria, hoy, reglas.diasMinimosSorteo)
    ? null
    : `Elige un día de sorteo de esa lotería, a más de ${reglas.diasMinimosSorteo} días de hoy.`;
}

/** Tamaño máximo de un archivo de evidencia (R10). */
export const MAXIMO_EVIDENCIA_MB = 10;

export function validarArchivoEvidencia(nombre: string, bytes: number): MensajeError {
  if (bytes > MAXIMO_EVIDENCIA_MB * 1024 * 1024) return `Pesa más de ${MAXIMO_EVIDENCIA_MB} MB.`;
  return /\.(pdf|jpe?g|png)$/i.test(nombre) ? null : 'Sube un PDF, JPG o PNG.';
}

// ---------------------------------------------------------------- Chat

/** Teléfonos: 7 o más dígitos seguidos, con espacios, puntos, guiones o +57. */
const TELEFONO = /(?:\+?57[\s.-]?)?(?:\d[\s.-]?){6,}\d/g;
/** Enlaces: http(s), www. o dominio con ruta. */
const ENLACE = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:co|com|net|org|me|link|ly|io)(?:\/\S*)?/gi;

export const AVISOS_CHAT: Record<AvisoOcultado, string> = {
  telefono: 'Ocultamos un número de teléfono. En Clover los pagos y los datos de contacto no se comparten por chat.',
  'enlace-pago': 'Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.',
};

/** Dominios propios que sí se pueden compartir. */
const PERMITIDOS = /(^|\.)goclover\.app(\/|$)/i;

export interface TextoFiltrado {
  texto: string;
  avisos: AvisoOcultado[];
}

/**
 * Oculta teléfonos y enlaces de pago antes de enviar un mensaje (R23, R24, R26).
 * Lo oculto se reemplaza por `••••`.
 */
export function ocultarContactos(texto: string): TextoFiltrado {
  const avisos = new Set<AvisoOcultado>();
  let salida = texto.replace(ENLACE, (enlace) => {
    if (PERMITIDOS.test(enlace.replace(/^https?:\/\//i, '').replace(/^www\./i, ''))) return enlace;
    avisos.add('enlace-pago');
    return '••••';
  });
  salida = salida.replace(TELEFONO, (tel: string, posicion: number, completo: string) => {
    const digitos = tel.replace(/\D/g, '');
    // Números de boleto (4 dígitos) y fechas no llegan a 7 dígitos.
    if (digitos.length < 7) return tel;
    // Montos en pesos: `$ 18.240.000` o `32.000.000` (grupos de tres con punto).
    if (/^\d{1,3}(\.\d{3})+$/.test(tel.trim()) || /\$\s*$/.test(completo.slice(Math.max(0, posicion - 3), posicion))) return tel;
    avisos.add('telefono');
    return '••••';
  });
  return { texto: salida, avisos: [...avisos] };
}

// ---------------------------------------------------------------- Archivos

/**
 * Tipos y tamaño máximo por propósito. Coljuegos 2025 (A-13, RQ-146): los documentos van **solo en PDF**
 * (evidencias, póliza, certificados, acta y declaración jurada); fotos e identidad siguen como imagen.
 * La API revisa otra vez por los bytes.
 */
export const LIMITES_ARCHIVO: Record<PropositoArchivo, { tipos: readonly string[]; mb: number }> = {
  foto_premio: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  foto_perfil: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  foto_regalo: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  prueba_regalo: { tipos: ['JPG', 'PNG', 'PDF', 'MP4', 'MOV'], mb: 100 },
  foto_entrega: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  video_premio: { tipos: ['MOV', 'MP4'], mb: 100 },
  evidencia: { tipos: ['PDF'], mb: 10 },
  poliza: { tipos: ['PDF'], mb: 10 },
  certificado_camara: { tipos: ['PDF'], mb: 10 },
  certificacion_bancaria: { tipos: ['PDF'], mb: 10 },
  acta_entrega: { tipos: ['PDF'], mb: 10 },
  declaracion_jurada: { tipos: ['PDF'], mb: 10 },
  identidad: { tipos: ['JPG', 'PNG'], mb: 10 },
  evidencia_foto: { tipos: ['JPG', 'PNG', 'PDF'], mb: 10 },
  video_contenido: { tipos: ['MOV', 'MP4'], mb: 200 },
  portada_video: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  adjunto_mensaje: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  foto_grupo: { tipos: ['JPG', 'PNG', 'WEBP'], mb: 10 },
  adjunto_reclamo: { tipos: ['JPG', 'PNG', 'PDF'], mb: 10 },
};

/** «Solo PDF, hasta 10 MB.» / «JPG, PNG o WEBP, hasta 10 MB.»: lo que se dice antes de subir. */
export function textoArchivosPermitidos(proposito: PropositoArchivo): string {
  const l = LIMITES_ARCHIVO[proposito];
  const tipos = l.tipos.length === 1 ? `Solo ${l.tipos[0] ?? ''}` : enumerar([...l.tipos]);
  return `${tipos}, hasta ${l.mb} MB.`;
}

const EXTENSION: Record<string, string> = {
  jpg: 'JPG', jpeg: 'JPG', png: 'PNG', webp: 'WEBP', pdf: 'PDF', mp4: 'MP4', mov: 'MOV',
  'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WEBP', 'application/pdf': 'PDF', 'video/mp4': 'MP4', 'video/quicktime': 'MOV',
};

function enumerar(lista: readonly string[]): string {
  return lista.length < 2 ? (lista[0] ?? '') : `${lista.slice(0, -1).join(', ')} o ${lista[lista.length - 1]}`;
}

/** «Este archivo no es PDF. Sube un archivo PDF.»: con los tipos que se ofrecen aquí para ese propósito. */
export function mensajeDeTipo(proposito: PropositoArchivo): string {
  const lista = enumerar([...LIMITES_ARCHIVO[proposito].tipos].sort());
  return `Este archivo no es ${lista}. Sube un archivo ${lista}.`;
}

/**
 * Revisión previa en el dispositivo, con los mismos mensajes de la API (`TIPO_NO_PERMITIDO`,
 * `ARCHIVO_DEMASIADO_GRANDE`, `ARCHIVO_VACIO`). La API vuelve a revisar por el contenido.
 */
export function validarArchivo(proposito: PropositoArchivo, archivo: { nombre: string; tipo?: string; tamano: number }): { codigo: string; mensaje: string } | null {
  const limite = LIMITES_ARCHIVO[proposito];
  const porTipo = archivo.tipo ? EXTENSION[archivo.tipo.toLowerCase()] : undefined;
  const porNombre = EXTENSION[(archivo.nombre.split('.').pop() ?? '').toLowerCase()];
  const reconocido = porTipo ?? porNombre;
  if (!reconocido || !limite.tipos.includes(reconocido)) {
    return { codigo: 'TIPO_NO_PERMITIDO', mensaje: mensajeDeTipo(proposito) };
  }
  if (archivo.tamano <= 0) return { codigo: 'ARCHIVO_VACIO', mensaje: 'El archivo está vacío. Elige otro.' };
  if (archivo.tamano > limite.mb * 1024 * 1024) {
    return { codigo: 'ARCHIVO_DEMASIADO_GRANDE', mensaje: `El archivo pesa más de ${limite.mb} MB. Sube uno más liviano.` };
  }
  return null;
}
