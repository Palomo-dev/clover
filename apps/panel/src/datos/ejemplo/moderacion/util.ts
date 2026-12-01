/**
 * Utilidades del repositorio de ejemplo de moderación: fechas de la historia,
 * enmascarado de datos personales, paginación, motivos y respuestas.
 */
import type { Fecha, FechaHora, OpcionMotivo, Resultado, Riesgo } from "../../tipos/comun";
import type { ClaseDatoEnmascarado, FragmentoMensaje, MotivoModeracion } from "../../tipos/moderacion";
import { TEXTO_ERROR_MOTIVO, validarMotivo } from "../../../reglas/motivo";

const BOGOTA_MS = 5 * 3600_000;

/** «04/12/2026 08:47» → "2026-12-04T08:47:00-05:00". Así se copian las fechas del diseño tal cual. */
export function t(texto: string): FechaHora {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?$/.exec(texto);
  if (!m) throw new Error(`Fecha mal escrita en los datos de moderación: ${texto}`);
  const [, d, mes, a, h = "00", min = "00"] = m;
  return `${a}-${mes}-${d}T${h}:${min}:00-05:00`;
}

/** «14/09/2026» → "2026-09-14". */
export function f(texto: string): Fecha {
  return t(texto).slice(0, 10);
}

export function ms(iso: FechaHora): number {
  return new Date(iso).getTime();
}

/** Milisegundos → ISO con zona de Bogotá. */
export function deMs(valor: number): FechaHora {
  return new Date(valor - BOGOTA_MS).toISOString().slice(0, 19) + "-05:00";
}

export function masHoras(iso: FechaHora, horas: number): FechaHora {
  return deMs(ms(iso) + horas * 3600_000);
}

export function masDias(iso: FechaHora, dias: number): FechaHora {
  return masHoras(iso, dias * 24);
}

/** Fecha de Bogotá de un instante: "2026-12-04". */
export function diaDe(iso: FechaHora): Fecha {
  return deMs(ms(iso)).slice(0, 10);
}

export const ORDEN_RIESGO: Record<Riesgo, number> = { alto: 0, medio: 1, bajo: 2 };

/** Iniciales para el avatar: «Juan Carlos Pineda» → «JP»; «camilo.ar» → «CA». */
export function iniciales(nombre: string): string {
  const palabras = nombre.replace(/S\.A\.S\.?/g, "").split(/[\s._-]+/).filter((p) => /\p{L}/u.test(p));
  const primera = palabras[0] ?? "?";
  const ultima = palabras.length > 1 ? (palabras.at(-1) ?? "") : (palabras[0]?.slice(1) ?? "");
  return (primera.charAt(0) + ultima.charAt(0)).toUpperCase();
}

// ───────────────────────────── Enmascarado ─────────────────────────────

const PALABRAS_NUMERO = new Set([
  "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce",
  "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno",
  "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho",
  "veintinueve", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa",
]);

/** Formatos de máscara de g3 §0. Nunca devuelven el dato completo. */
export function enmascarar(clase: ClaseDatoEnmascarado, valor: string): string {
  switch (clase) {
    case "telefono": {
      const cifras = valor.replace(/\D/g, "");
      return `${cifras.charAt(0)}•• ••• ••${cifras.slice(-2)}`;
    }
    case "telefono_letras": {
      const palabras = valor.trim().split(/\s+/);
      const n = palabras.length;
      // Las dos últimas cifras: «cuarenta y cinco» (3 palabras) o «cuatro cinco» (2).
      const final = n >= 3 && palabras[n - 2] === "y" ? palabras.slice(-3) : palabras.slice(-2);
      return [...palabras.slice(0, 3), "••••", "••••", ...final].join(" ");
    }
    case "correo": {
      const [usuario = "", dominio = ""] = valor.split("@");
      const fin = dominio.includes(".") ? dominio.slice(dominio.lastIndexOf(".")) : "";
      return `${usuario.slice(0, 2)}•••@•••${fin}`;
    }
    case "enlace_pago": {
      const base = valor.replace(/^https?:\/\//, "").split("/")[0] ?? "";
      return `${base}/••••••`;
    }
    case "tarjeta":
      return "[número de tarjeta oculto]";
  }
}

interface Hallado {
  inicio: number;
  fin: number;
  clase: ClaseDatoEnmascarado;
}

const PATRONES: { clase: ClaseDatoEnmascarado; re: RegExp }[] = [
  { clase: "tarjeta", re: /\b(?:\d[ -]?){15,18}\d\b/g },
  { clase: "correo", re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { clase: "enlace_pago", re: /\b(?:https?:\/\/)?(?:nequi\.me|daviplata\.com|wa\.me|bit\.ly|link\.mercadopago\.com\.co|pago\.[\w-]+\.\w+)\/[^\s,;]+/gi },
  { clase: "telefono", re: /(?:\+?57[\s-]?)?\b3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}\b/g },
];

/** Busca un número de teléfono escrito en letras (siete o más palabras de número seguidas). */
function telefonosEnLetras(texto: string): Hallado[] {
  const salida: Hallado[] = [];
  const re = /\p{L}+/gu;
  let racha: { inicio: number; fin: number; numeros: number } | null = null;
  const cerrar = () => {
    if (racha && racha.numeros >= 7) salida.push({ inicio: racha.inicio, fin: racha.fin, clase: "telefono_letras" });
    racha = null;
  };
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    const palabra = m[0].toLowerCase();
    const esNumero = PALABRAS_NUMERO.has(palabra);
    const esY = palabra === "y" && racha !== null;
    const entre = racha ? texto.slice(racha.fin, m.index) : "";
    if ((esNumero || esY) && (!racha || /^\s+$/.test(entre))) {
      if (!racha) racha = { inicio: m.index, fin: m.index + m[0].length, numeros: 0 };
      racha.fin = m.index + m[0].length;
      if (esNumero) racha.numeros += 1;
    } else {
      cerrar();
      if (esNumero) racha = { inicio: m.index, fin: m.index + m[0].length, numeros: 1 };
    }
  }
  cerrar();
  return salida;
}

/**
 * Parte un texto en fragmentos y enmascara teléfonos (en cifras o en letras),
 * correos, enlaces de pago y números de tarjeta. Todo texto de chat, perfil o
 * apelación pasa por aquí antes de salir del repositorio.
 */
export function segmentar(texto: string): FragmentoMensaje[] {
  const hallados: Hallado[] = [];
  for (const { clase, re } of PATRONES) {
    re.lastIndex = 0;
    for (let m = re.exec(texto); m; m = re.exec(texto)) {
      const inicio = m.index, fin = m.index + m[0].length;
      if (!hallados.some((h) => inicio < h.fin && fin > h.inicio)) hallados.push({ inicio, fin, clase });
    }
  }
  for (const h of telefonosEnLetras(texto)) {
    if (!hallados.some((x) => h.inicio < x.fin && h.fin > x.inicio)) hallados.push(h);
  }
  hallados.sort((a, b) => a.inicio - b.inicio);
  const salida: FragmentoMensaje[] = [];
  let pos = 0;
  for (const h of hallados) {
    if (h.inicio > pos) salida.push({ tipo: "texto", texto: texto.slice(pos, h.inicio) });
    salida.push({ tipo: "enmascarado", clase: h.clase, texto: enmascarar(h.clase, texto.slice(h.inicio, h.fin)) });
    pos = h.fin;
  }
  if (pos < texto.length) salida.push({ tipo: "texto", texto: texto.slice(pos) });
  return salida;
}

// ───────────────────────────── Colas ─────────────────────────────

export function paginar<T>(lista: T[], pagina = 1, porPagina = 8) {
  const p = Math.max(1, Math.floor(pagina));
  return { elementos: lista.slice((p - 1) * porPagina, p * porPagina), total: lista.length, pagina: p, porPagina };
}

export function contiene(texto: string, busqueda?: string): boolean {
  if (!busqueda?.trim()) return true;
  const normal = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return normal(texto).includes(normal(busqueda.trim()));
}

// ───────────────────────────── Resultados ─────────────────────────────

export type Falla = Extract<Resultado, { ok: false }>;

export function falla(error: Falla["error"], mensaje: string): Falla {
  return { ok: false, error, mensaje };
}

export function exito<T>(valor: T, mensaje: string): Resultado<T> {
  return { ok: true, valor, mensaje };
}

export function exitoVacio(mensaje: string): Resultado {
  return { ok: true, valor: undefined, mensaje };
}

/**
 * Valida un motivo de moderación con `validarMotivo` (opción de la lista + texto
 * libre de 10 caracteres o más) y las casillas adicionales. `minimo` sube el
 * mínimo del texto (la nota para el rifador pide 20).
 */
export function revisarMotivo(
  motivo: Partial<MotivoModeracion> | undefined,
  opciones: OpcionMotivo[],
  minimo?: { caracteres: number; mensaje: string },
): Falla | null {
  const error = validarMotivo(motivo, opciones);
  if (error) return falla("motivo_requerido", TEXTO_ERROR_MOTIVO[error]);
  if (motivo?.otros?.some((o) => !opciones.some((x) => x.codigo === o))) {
    return falla("motivo_requerido", TEXTO_ERROR_MOTIVO.opcion_desconocida);
  }
  if (minimo && (motivo?.detalle ?? "").trim().length < minimo.caracteres) return falla("motivo_requerido", minimo.mensaje);
  return null;
}

/** Copia limpia del motivo para guardarlo. */
export function limpiarMotivo(m: MotivoModeracion): MotivoModeracion {
  const salida: MotivoModeracion = { codigo: m.codigo, detalle: m.detalle.trim() };
  const otros = (m.otros ?? []).filter((o) => o !== m.codigo);
  if (otros.length) salida.otros = [...new Set(otros)];
  if (m.notaInterna?.trim()) salida.notaInterna = m.notaInterna.trim();
  return salida;
}

/** Texto de una opción por su código. */
export function textoOpcion(opciones: OpcionMotivo[], codigo: string): string {
  return opciones.find((o) => o.codigo === codigo)?.texto ?? codigo;
}

/** Generador determinista (para las filas generadas). */
export function aleatorio(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    s = Math.imul(s ^ (s >>> 13), 3266489909) >>> 0;
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
}

export function elegir<T>(lista: readonly T[], azar: () => number): T {
  const x = lista[Math.floor(azar() * lista.length)];
  if (x === undefined) throw new Error("Lista vacía en los datos generados");
  return x;
}

/** Id con prefijo y 5 cifras: id("VD", 314) → "VD-00314". */
export function id5<P extends string>(prefijo: P, n: number): `${P}-${string}` {
  return `${prefijo}-${String(n).padStart(5, "0")}`;
}
