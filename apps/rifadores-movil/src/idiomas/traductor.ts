/**
 * Traducción de los textos de la app (el mismo traductor de `@clover/ui-web`). El español es la clave: `t('Mis rifas')`. Lo que no está en el catálogo
 * sale en español, así una pantalla sin traducir nunca queda en blanco ni con un código a la vista.
 *
 * Una clave puede llevar huecos: `'Responde {n} preguntas': 'Answer {n} questions'` traduce «Responde 4 preguntas» ya
 * armado. Lo que cae en un hueco se pasa al formato del idioma (plata, fechas, horas y miles).
 */
export type CodigoIdioma = "es" | "en" | "pt";
export type Catalogo = Readonly<Record<string, string>>;
export type Traducir = (texto: string) => string;

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const EN_MESES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EN_DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PT_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const PT_DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const CORTOS = MESES.map((m) => m.slice(0, 3));
const palabras = (de: string[], a: string[]) => de.map((x, i) => [x, a[i] ?? x] as const);
const PALABRAS = {
  en: new Map([...palabras(MESES, EN_MESES), ...palabras(DIAS, EN_DIAS)]),
  pt: new Map([...palabras(MESES, PT_MESES), ...palabras(DIAS, PT_DIAS)]),
};

const hora12 = (h: string, m: string) => `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? "AM" : "PM"}`;

/** «miércoles 30 de diciembre de 2026» y sus partes, como se dicen en ese idioma. */
const FECHA_EN_PALABRAS = new RegExp(`(?:\\b(${DIAS.join("|")}) )?\\b(\\d{1,2})(?: de (${MESES.join("|")})(?: de (\\d{4}))?)?(?![\\d.,:/])`, "g");
function conFecha(texto: string, idioma: "en" | "pt"): string {
  return texto.replace(FECHA_EN_PALABRAS, (todo: string, dia?: string, n?: string, mes?: string, anio?: string) => {
    if (!dia && !mes) return todo;
    const d = dia ? (PALABRAS[idioma].get(dia) ?? dia) : "";
    const m = mes ? (PALABRAS[idioma].get(mes) ?? mes) : "";
    if (idioma === "pt") return [d, `${n}${m ? ` de ${m}` : ""}${anio ? ` de ${anio}` : ""}`].filter(Boolean).join(d && m ? ", " : " ");
    return m ? `${d ? `${d}, ` : ""}${m} ${n}${anio ? `, ${anio}` : ""}` : `${d} ${n}`;
  });
}

/** «15 ene 2027»: el mes corto, como se escribe en ese idioma. */
const FECHA_CORTA = new RegExp(`\\b(\\d{1,2}) (${CORTOS.join("|")})\\.?( \\d{4})?(?![\\p{L}])`, "gu");
function conMesCorto(texto: string, idioma: "en" | "pt"): string {
  return texto.replace(FECHA_CORTA, (_, n: string, mes: string, anio?: string) => {
    const m = ((idioma === "en" ? EN_MESES : PT_MESES)[CORTOS.indexOf(mes)] ?? mes).slice(0, 3);
    return idioma === "pt" ? `${n} ${m}${anio ?? ""}` : `${m} ${n}${anio ? `,${anio}` : ""}`;
  });
}

/** El texto entero es una fecha: «viernes 5 de febrero de 2027», «15 ene 2027» o «Febrero 2027». */
const SOLO_FECHA = new RegExp(`^(?:(?:(?:${DIAS.join("|")}) )?\\d{1,2} de (?:${MESES.join("|")})(?: de \\d{4})?|\\d{1,2} (?:${CORTOS.join("|")})(?: \\d{4})?|(?:${MESES.join("|")}) (?:de )?\\d{4})$`, "i");
const MES_Y_ANIO = new RegExp(`^(${MESES.join("|")}) (?:de )?(\\d{4})$`, "i");

/** «$ 3.040.000», «15/01/2027», «23:00», «64 %» y «1.000» como se escriben en ese idioma. La plata sigue en pesos. */
export function localizar(texto: string, idioma: CodigoIdioma, moneda = "COP"): string {
  if (idioma === "es") return texto;
  const palabra = PALABRAS[idioma].get(texto.toLowerCase());
  if (palabra) return texto[0] === texto[0]?.toLowerCase() ? palabra : palabra.charAt(0).toUpperCase() + palabra.slice(1);
  const mes = MES_Y_ANIO.exec(texto);
  if (mes) return `${localizar(mes[1] ?? "", idioma)}${idioma === "pt" ? " de" : ""} ${mes[2]}`;
  let s = conMesCorto(conFecha(texto, idioma), idioma).replace(/\$[ \u00A0]?(?=\d)/g, `${moneda}\u00A0`).replace(/(\d)[ \u00A0]%/g, "$1%")
    .replace(/\ba las (?=\d{1,2}:\d{2})/g, idioma === "en" ? "at " : "às ");
  if (idioma === "en") {
    const mes = (m: string) => (EN_MESES[Number(m) - 1] ?? m).slice(0, 3);
    s = s
      .replace(/^(\d[\d.]*) de (?=\d[\d.]*$)/, "$1 of ") // «0 de 3»
      .replace(/\bel (?=\d{2}\/\d{2}\b)/g, "") // «desde el 16/12/2026»: from Dec 16, 2026
      .replace(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g, (_, d: string, m: string, a: string) => `${mes(m)} ${Number(d)}, ${a}`)
      .replace(/\b(\d{2})\/(\d{2})\b/g, (_, d: string, m: string) => `${mes(m)} ${Number(d)}`)
      .replace(/(?<!:)\b([01]\d|2[0-3]):([0-5]\d)\b(?!:)/g, (_, h: string, m: string) => hora12(h, m))
      .replace(/\b\d{1,3}(?:\.\d{3})+\b(?![-.]\d)/g, (n) => n.replace(/\./g, ","));
  }
  return s;
}

const plano = (t: string) => t.replace(/\u00A0/g, " ");
const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface Patron {
  busca: RegExp;
  huecos: string[];
  valor: string;
  /** Empieza contando («{n} premios»): sin una cifra es otra frase («Todos los premios») y no se traduce a medias. */
  cuenta: boolean;
  /** Habla de cuánto dura o cuánto queda («En el segundo {n}»): ahí «00:21» no es una hora del día. */
  tiempo: boolean;
}

const RELOJ = /^\d{2}:\d{2}$/;

export function crearTraductor(idioma: CodigoIdioma, catalogo: Catalogo): Traducir {
  if (idioma === "es") return (t) => t;
  const exactas = new Map<string, string>();
  const patrones: Patron[] = [];
  for (const [clave, valor] of Object.entries(catalogo)) {
    const c = plano(clave);
    if (!c.includes("{")) {
      exactas.set(c, valor);
      continue;
    }
    const huecos: string[] = [];
    const partes = c.split(/\{(\w+)\}/).map((p, i) => {
      if (i % 2 === 0) return escapar(p);
      huecos.push(p);
      return "(.+?)";
    });
    patrones.push({ busca: new RegExp(`^${partes.join("")}$`), huecos, valor, cuenta: c.startsWith("{n} "), tiempo: /\b(segundo|dura|grabado|quedan?|vence en|reenviar|pedir otro|código nuevo)\b/i.test(c) });
  }
  // Primero la clave con más texto fijo: la más precisa.
  const fijo = (p: Patron) => p.busca.source.replace(/\(\.\+\?\)/g, "").length;
  patrones.sort((a, b) => fijo(b) - fijo(a));

  const una = (texto: string): string | null => {
    const s = plano(texto);
    const exacta = exactas.get(s);
    if (exacta !== undefined) return exacta;
    for (const p of patrones) {
      const m = p.busca.exec(s);
      // Un hueco no se come el punto medio: esas líneas se traducen por partes.
      if (!m || (p.cuenta && !/\d/.test(m[1] ?? "")) || m.slice(1).some((x) => x.includes(" · ") || x.startsWith("· "))) continue;
      return p.valor.replace(/\{(\w+)\}/g, (_, h: string) => {
        const entero = m[p.huecos.indexOf(h) + 1] ?? "";
        const v = entero.trimStart();
        if (p.tiempo && RELOJ.test(v)) return entero;
        return entero.slice(0, entero.length - v.length) + (exactas.get(v) ?? una(v) ?? porTrozos(v));
      });
    }
    return null;
  };
  /** Lo que cae en un hueco puede traer varias cosas («6: Evidencias»): cada una por su cuenta, de la más grande a la más chica. */
  const porTrozos = (v: string, separadores = [". ", ": ", ", "]): string => {
    const [separador, ...mas] = separadores;
    if (!separador) return localizar(v, idioma);
    const trozos = v.split(separador);
    return trozos.map((p) => (trozos.length > 1 ? una(p) : null) ?? porTrozos(p, mas)).join(separador);
  };
  const guardadas = new Map<string, string>();
  return (texto) => {
    const ya = guardadas.get(texto);
    if (ya !== undefined) return ya;
    const partes = texto.split(" · ");
    // «Sortea el 15/01/2027 · Lotería de Medellín · $ 80.000»: cada parte por su cuenta.
    const suelta = (s: string): string | null => {
      const hecha = una(s);
      if (hecha !== null) return hecha;
      const punto = /^(\d+\. )(.+)$/.exec(s); // «1. Muestra el premio»
      if (punto) return (punto[1] ?? "") + (una(punto[2] ?? "") ?? punto[2]);
      if (/^\d[\d.]* de \d[\d.]*$/.test(s)) return localizar(s, idioma);
      // Varias frases seguidas: solo si están todas; una línea a medias se lee peor.
      const frases = s.split(/(?<=[.?!…]) (?=[A-ZÁÉÍÓÚÑ¿¡])/);
      const hechas = frases.length > 1 ? frases.map(una) : [null];
      return hechas.every((h) => h !== null) ? hechas.join(" ") : null;
    };
    const r = suelta(texto) ?? (partes.length > 1 ? partes.map((p) => suelta(p) ?? porTrozos(p)).join(" · ") : /^[\W\d]+$/.test(texto) || SOLO_FECHA.test(texto) ? localizar(texto, idioma) : texto);
    if (guardadas.size > 2000) guardadas.clear();
    guardadas.set(texto, r);
    return r;
  };
}
