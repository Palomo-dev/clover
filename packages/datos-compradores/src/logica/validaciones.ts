import { cifrasDe, numeroBoleto } from './formato';

/**
 * Validaciones de formularios del comprador. Devuelven `null` si el valor es válido
 * o el texto exacto del error para mostrar bajo el campo.
 */

export type Validacion = string | null;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validarCorreo(valor: string): Validacion {
  const v = valor.trim();
  if (!v) return 'Escribe tu correo.';
  if (!CORREO.test(v)) return 'Revisa el correo. Debe verse como nombre@correo.com.';
  return null;
}

/** Deja solo las cifras de un celular colombiano, sin el indicativo 57. */
export function limpiarCelular(valor: string): string {
  let d = valor.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return d;
}

export function validarCelular(valor: string): Validacion {
  const d = limpiarCelular(valor);
  if (!d) return 'Escribe tu celular.';
  if (d.length !== 10 || !d.startsWith('3')) return 'Revisa el celular. Son 10 cifras y empieza por 3.';
  return null;
}

/** «3000000000» → «300 000 0000» */
export function formatoCelular(valor: string): string {
  const d = limpiarCelular(valor);
  if (d.length !== 10) return valor;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

/** Correo o celular en un solo campo (C5). */
export function tipoContacto(valor: string): 'correo' | 'celular' | null {
  if (valor.includes('@')) return 'correo';
  if (/^[\d\s+()-]+$/.test(valor.trim()) && valor.trim()) return 'celular';
  return null;
}

export function validarContacto(valor: string): Validacion {
  const tipo = tipoContacto(valor);
  if (tipo === 'correo') return validarCorreo(valor);
  if (tipo === 'celular') return validarCelular(valor);
  return valor.trim() ? 'Escribe un correo o un celular.' : 'Escribe tu correo o tu celular.';
}

export function validarCodigo(valor: string, largo = 6): Validacion {
  const d = valor.replace(/\D/g, '');
  if (d.length !== largo) return `El código tiene ${largo} cifras.`;
  return null;
}

export function validarNombre(valor: string): Validacion {
  const v = valor.trim();
  if (!v) return 'Escribe tu nombre como aparece en tu documento.';
  if (v.length < 2 || /\d/.test(v)) return 'Revisa tu nombre.';
  return null;
}

export type TipoDocumento = 'CC' | 'CE' | 'PPT' | 'PA' | 'PEP';

export const TIPOS_DOCUMENTO: Record<TipoDocumento, string> = {
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  PPT: 'Permiso por protección temporal',
  PA: 'Pasaporte',
  PEP: 'Permiso especial de permanencia',
};

export function validarDocumento(tipo: TipoDocumento, valor: string): Validacion {
  const v = valor.replace(/[\s.]/g, '');
  if (!v) return 'Escribe tu número de documento.';
  if (tipo === 'CC' && !/^\d{6,10}$/.test(v)) return 'Revisa el número. La cédula tiene entre 6 y 10 cifras.';
  if (tipo !== 'CC' && !/^[A-Za-z0-9]{5,15}$/.test(v)) return 'Revisa el número del documento.';
  return null;
}

/** Edad cumplida en `hoy` para alguien nacido en `nacimiento` (AAAA-MM-DD). */
export function edad(nacimiento: string, hoy: Date): number {
  const [a = 0, m = 1, d = 1] = nacimiento.split('-').map(Number);
  let e = hoy.getUTCFullYear() - a;
  const mes = hoy.getUTCMonth() + 1;
  if (mes < m || (mes === m && hoy.getUTCDate() < d)) e -= 1;
  return e;
}

export function validarMayoriaEdad(declara: boolean): Validacion {
  return declara ? null : 'Para comprar debes ser mayor de edad.';
}

/** Pregunta pública (C20): de 10 a 280 caracteres. */
export function validarPregunta(valor: string): Validacion {
  const v = valor.trim();
  if (v.length < 10) return 'Escribe al menos 10 caracteres.';
  if (v.length > 280) return 'Máximo 280 caracteres.';
  return null;
}

/** Busca un número dentro del rango de la rifa (C4). */
export function validarNumeroBuscado(
  valor: string,
  cantidadBoletos: number,
  cifras = cifrasDe(cantidadBoletos),
): Validacion {
  const d = valor.replace(/\D/g, '');
  if (!d) return 'Escribe un número.';
  if (Number(d) > cantidadBoletos - 1) {
    return `Esta rifa va del ${numeroBoleto(0, cifras)} al ${numeroBoleto(cantidadBoletos - 1, cifras)}.`;
  }
  return null;
}

/** Formato del código de verificación de un boleto: CLV-0427-7KQ2 (el número lleva 4 cifras o más). */
export const CODIGO_BOLETO = /^CLV-\d{4,}-[A-Z0-9]{4}$/;

export function normalizarCodigo(valor: string): string {
  return valor.toUpperCase().replace(/\s/g, '');
}

export function validarCodigoBoleto(valor: string): Validacion {
  const v = normalizarCodigo(valor);
  if (!v) return 'Escribe el código del boleto.';
  if (!CODIGO_BOLETO.test(v)) return 'Revisa el código. Se ve así: CLV-0427-7KQ2.';
  return null;
}
