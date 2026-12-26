/**
 * Validaciones del alta con los textos exactos de f4.md. Las de `@clover/datos-rifadores`
 * dicen otra cosa («Revisa el correo: falta la @ o el dominio.»), por eso viven aquí.
 */
import type { TipoPersona } from "@clover/datos-rifadores";

export type Error_ = string | null;

export function validarCorreoAlta(correo: string): Error_ {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo.trim()) ? null : "Revisa el correo. Debe verse así: nombre@empresa.com";
}

export function soloDigitos(t: string): string {
  return t.replace(/\D/g, "");
}

export function validarCelularAlta(celular: string): Error_ {
  return soloDigitos(celular).length === 10 ? null : "El celular tiene 10 dígitos. Revisa el número.";
}

/** `3000000000` → `300 000 0000`. */
export function formatearCelular(celular: string): string {
  const d = soloDigitos(celular).slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ");
}

/** NIT marcador del diseño (`900.000.000-0`): se acepta aunque su dígito no cuadre. */
export const NIT_MARCADOR = "900.000.000-0";

/** Dígito de verificación de la DIAN para los nueve dígitos de un NIT. */
export function digitoVerificacion(nueve: string): number {
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const d = nueve.split("").reverse();
  const suma = d.reduce((s, c, i) => s + Number(c) * (pesos[i] ?? 0), 0);
  const r = suma % 11;
  return r > 1 ? 11 - r : r;
}

export function validarNitAlta(nit: string): Error_ {
  const t = nit.trim();
  if (!t) return "Escribe el NIT.";
  const m = /^(\d{3})\.?(\d{3})\.?(\d{3})-(\d)$/.exec(t);
  if (!m) return "Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0.";
  if (t === NIT_MARCADOR) return null;
  return digitoVerificacion(`${m[1]}${m[2]}${m[3]}`) === Number(m[4]) ? null : "El dígito de verificación no coincide.";
}

/** `9000000000` → `900.000.000-0` mientras se escribe. */
export function formatearNit(t: string): string {
  const d = soloDigitos(t).slice(0, 10);
  const cuerpo = d.slice(0, 9).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return d.length > 9 ? `${cuerpo}-${d.slice(9)}` : cuerpo;
}

/** Cédula con puntos de miles: `0000000000` → `0.000.000.000`. */
export function formatearCedula(t: string): string {
  return soloDigitos(t).slice(0, 10).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function validarCedulaAlta(cedula: string, vacia: string): Error_ {
  const n = soloDigitos(cedula).length;
  if (n === 0) return vacia;
  return n >= 6 && n <= 10 ? null : "La cédula tiene entre 6 y 10 números.";
}

export interface FormularioRegistro {
  medio: "correo" | "celular";
  correo: string;
  celular: string;
  tipo: TipoPersona | null;
  razonSocial: string;
  nit: string;
  representante: string;
  cedulaRepresentante: string;
  nombreCompleto: string;
  cedula: string;
  certificado: boolean;
  mayor: boolean;
  terminos: boolean;
  datos: boolean;
}

export type CampoRegistro =
  | "contacto"
  | "tipo"
  | "razonSocial"
  | "nit"
  | "representante"
  | "cedulaRepresentante"
  | "nombreCompleto"
  | "cedula"
  | "certificado"
  | "mayor"
  | "terminos"
  | "datos";

/** Orden en pantalla: la vista sube al primero con error. */
export const ORDEN_CAMPOS: CampoRegistro[] = [
  "contacto",
  "tipo",
  "certificado",
  "razonSocial",
  "nit",
  "representante",
  "cedulaRepresentante",
  "nombreCompleto",
  "cedula",
  "mayor",
  "terminos",
  "datos",
];

export function validarRegistro(f: FormularioRegistro): Partial<Record<CampoRegistro, string>> {
  const e: Partial<Record<CampoRegistro, string>> = {};
  const contacto = f.medio === "correo" ? validarCorreoAlta(f.correo) : validarCelularAlta(f.celular);
  if (contacto) e.contacto = contacto;
  if (!f.tipo) e.tipo = "Elige a nombre de quién vas a rifar.";
  if (f.tipo === "juridica") {
    if (!f.razonSocial.trim()) e.razonSocial = "Escribe la razón social.";
    const nit = validarNitAlta(f.nit);
    if (nit) e.nit = nit;
    if (!f.representante.trim()) e.representante = "Escribe el nombre del representante.";
    const cedula = validarCedulaAlta(f.cedulaRepresentante, "Escribe la cédula del representante.");
    if (cedula) e.cedulaRepresentante = cedula;
    if (!f.certificado) e.certificado = "Sube el certificado de Cámara de Comercio.";
  }
  if (f.tipo === "natural") {
    if (!f.nombreCompleto.trim()) e.nombreCompleto = "Escribe tu nombre completo.";
    const cedula = validarCedulaAlta(f.cedula, "Escribe tu número de cédula.");
    if (cedula) e.cedula = cedula;
  }
  if (!f.mayor) e.mayor = "Confirma que tienes más de 18 años para seguir.";
  if (!f.terminos) e.terminos = "Acepta los términos para seguir.";
  if (!f.datos) e.datos = "Acepta la política de datos para seguir.";
  return e;
}

/** Las tres pantallas del registro: a dónde te escribimos, tus datos y lo que aceptas. */
export type PasoRegistro = 1 | 2 | 3;

export function pasoDeCampo(c: CampoRegistro): PasoRegistro {
  if (c === "contacto" || c === "tipo") return 1;
  return c === "mayor" || c === "terminos" || c === "datos" ? 3 : 2;
}

/** Solo los errores de una pantalla: no se avanza con ellos, y los de más adelante no se muestran todavía. */
export function erroresDelPaso(f: FormularioRegistro, paso: PasoRegistro): Partial<Record<CampoRegistro, string>> {
  return Object.fromEntries(Object.entries(validarRegistro(f)).filter(([c]) => pasoDeCampo(c as CampoRegistro) === paso));
}

/** Número de cuenta en grupos de cuatro: `000000004321` → `0000 0000 4321`. */
export function formatearCuenta(t: string): string {
  return soloDigitos(t)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}

export interface FormularioCuenta {
  banco: string;
  tipo: "Ahorros" | "Corriente" | "";
  numero: string;
  confirmacion: string;
  certificacion: boolean;
}

export type CampoCuenta = "banco" | "tipo" | "numero" | "confirmacion" | "certificacion";

export function validarCuentaAlta(f: FormularioCuenta): Partial<Record<CampoCuenta, string>> {
  const e: Partial<Record<CampoCuenta, string>> = {};
  if (!f.banco) e.banco = "Elige tu banco.";
  if (!f.tipo) e.tipo = "Elige si es de ahorros o corriente.";
  const n = soloDigitos(f.numero);
  if (n.length < 9 || n.length > 16) e.numero = "El número tiene entre 9 y 16 cifras.";
  else if (soloDigitos(f.confirmacion) !== n) e.confirmacion = "No es igual al de arriba. Revísalo.";
  if (!f.certificacion) e.certificacion = "Sube la certificación bancaria.";
  return e;
}

/** `mm:ss` para las cuentas regresivas. */
export function reloj(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
