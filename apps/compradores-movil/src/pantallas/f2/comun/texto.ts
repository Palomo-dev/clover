/**
 * Textos calculados del flujo 2 (C9 a C16): etiquetas de estado, cuenta regresiva y cómo se elige
 * al ganador. Lógica pura: quien la usa pasa la hora actual. Nada asume 4 cifras: los números se
 * escriben con `numeroBoleto(n, rifa.cifras)` y la regla sale de `reglaSorteo(rifa.cantidadBoletos)`.
 */
import {
  type EstadoBoleto,
  type ResultadoSorteo,
  type Rifa,
  fecha,
  miles,
  nombreLoteria,
  numeroBoleto,
  numeroGanador,
  rangoBoletos,
  reglaSorteo,
} from "@clover/datos-compradores";
import { type NombreIcono, type TonoEtiqueta } from "@/locales";

/** Etiquetas de estado de boleto (textos fijos compartidos). */
export const ETIQUETA_BOLETO: Record<EstadoBoleto, { texto: string; tono: TonoEtiqueta; icono?: NombreIcono }> = {
  en_venta: { texto: "En venta", tono: "activa" },
  sorteo_pendiente: { texto: "Sorteo pendiente", tono: "pendiente", icono: "reloj" },
  ganador: { texto: "Ganador", tono: "ganador", icono: "ganador" },
  no_ganador: { texto: "No ganador", tono: "neutra" },
};

/** Motivo de rechazo de ejemplo (el repositorio aún no lo trae; ver informe). */
export const MOTIVO_RECHAZO = "La foto del respaldo de la cédula está borrosa y no se leen los datos.";

/** Cierra una frase con punto sin duplicarlo («… Cali S.A.S.»). */
export const conPunto = (t: string) => (t.endsWith(".") ? t : `${t}.`);

const dos = (n: number) => n.toString().padStart(2, "0");
const DIA_MS = 24 * 60 * 60 * 1000;
/** Tiempo que se muestra «Sorteo en curso» después de la hora del sorteo. */
const SORTEO_EN_CURSO_MS = 30 * 60 * 1000;

export interface Cuenta {
  texto: string;
  /** HH:MM:SS: va en Geist Mono. */
  reloj: boolean;
  /** Versión para el lector de pantalla (cambia solo con el día o el estado). */
  hablado: string;
}

/**
 * Cuenta regresiva del flujo: «Faltan N días» (o «Falta 1 día»), «Faltan HH:MM:SS» en las últimas
 * 24 horas, «Sorteo en curso» a la hora del sorteo y «Confirmando el resultado» después.
 * Con resultado publicado no hay cuenta.
 */
export function cuentaRegresiva(rifa: Pick<Rifa, "fechaSorteo" | "resultado">, ahora: Date): Cuenta | null {
  if (rifa.resultado) return null;
  const ms = Date.parse(rifa.fechaSorteo) - ahora.getTime();
  if (ms > 0) {
    const dias = Math.floor(ms / DIA_MS);
    if (dias >= 1) {
      const texto = dias === 1 ? "Falta 1 día" : `Faltan ${miles(dias)} días`;
      return { texto, reloj: false, hablado: texto };
    }
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return {
      texto: `Faltan ${dos(h)}:${dos(m)}:${dos(s % 60)}`,
      reloj: true,
      hablado: h > 0 ? `Faltan menos de ${h + 1} horas` : "Falta menos de 1 hora",
    };
  }
  if (-ms < SORTEO_EN_CURSO_MS) return { texto: "Sorteo en curso", reloj: false, hablado: "Sorteo en curso" };
  return { texto: "Confirmando el resultado", reloj: false, hablado: "Confirmando el resultado" };
}

/** Parte de un texto: las cifras van en Geist Mono. */
export type Parte = string | { mono: string };

/** «El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín» (o de la serie y el premio mayor). */
export function origenGanador(rifa: Pick<Rifa, "cantidadBoletos" | "loteria">): string {
  if (!rifa.loteria) return "El ganador sale de las últimas cifras de un número al azar";
  return reglaSorteo(rifa.cantidadBoletos).usaSerie
    ? `El ganador sale de la serie y el premio mayor de la ${nombreLoteria(rifa.loteria)}`
    : `El ganador sale de las últimas cifras del premio mayor de la ${nombreLoteria(rifa.loteria)}`;
}

/** «Esta rifa tiene 1.000 boletos (0000 a 0999).» + la regla de `reglaSorteo`. */
function tamanoYRegla(rifa: Pick<Rifa, "cantidadBoletos" | "cifras">): Parte[] {
  const regla = reglaSorteo(rifa.cantidadBoletos);
  return [
    "Esta rifa tiene ",
    { mono: miles(rifa.cantidadBoletos) },
    " boletos (",
    { mono: rangoBoletos(rifa.cantidadBoletos, rifa.cifras) },
    `). ${regla.descripcion}`,
  ];
}

/** C10 · «Cómo se elige al ganador» para un número de la rifa. */
export function comoSeElige(rifa: Pick<Rifa, "cantidadBoletos" | "cifras" | "loteria" | "fechaSorteo">, numero: string): Parte[][] {
  const completo = numeroBoleto(numero, rifa.cifras);
  if (!rifa.loteria)
    return [
      [`${origenGanador(rifa)} que se pide en vivo el `, { mono: fecha(rifa.fechaSorteo) }, "."],
      ["Si termina en ", { mono: completo }, ", ganas."],
    ];
  const regla = reglaSorteo(rifa.cantidadBoletos);
  const ultimas = completo.slice(-regla.cifrasQueCuentan);
  const si = regla.usaSerie ? " Si la serie y el premio mayor, escritos juntos, terminan en " : " Si el premio mayor termina en ";
  return [
    [`${origenGanador(rifa)} del `, { mono: fecha(rifa.fechaSorteo) }, "."],
    [...tamanoYRegla(rifa), si, { mono: ultimas }, ", ganas."],
  ];
}

/** Número ganador con las cifras de la rifa, calculado con la regla (o el publicado si no se puede calcular). */
export function ganadorDe(rifa: Pick<Rifa, "cantidadBoletos" | "cifras">, resultado: ResultadoSorteo): string {
  try {
    return numeroGanador(resultado.premioMayor, resultado.serie, reglaSorteo(rifa.cantidadBoletos).cifrasQueCuentan, rifa.cifras);
  } catch {
    return numeroBoleto(resultado.numeroGanador, rifa.cifras);
  }
}

/** C11 · «Cómo se eligió». */
export function comoSeEligio(rifa: Pick<Rifa, "cantidadBoletos" | "cifras" | "loteria">, resultado: ResultadoSorteo): Parte[][] {
  const regla = reglaSorteo(rifa.cantidadBoletos);
  const ganador = ganadorDe(rifa, resultado);
  const fue: Parte[] = regla.usaSerie
    ? [" La serie fue ", { mono: resultado.serie ?? "" }, " y el premio mayor ", { mono: resultado.premioMayor }, ": escritos juntos terminan en "]
    : [" El premio mayor fue ", { mono: resultado.premioMayor }, ": termina en "];
  return [
    [`${origenGanador(rifa)}.`],
    [...tamanoYRegla(rifa), ...fue, { mono: ganador.slice(-regla.cifrasQueCuentan) }, ...(resultado.sinVender ? [", el boleto ", { mono: ganador }, ", que nadie compró."] : [", gana el boleto ", { mono: ganador }, "."])],
    ["Boletos vendidos al cierre: ", { mono: `${miles(resultado.vendidosAlCierre)} de ${miles(rifa.cantidadBoletos)}` }, "."],
  ];
}

/**
 * Partes del premio mayor y la serie con las cifras que cuentan marcadas:
 * «Premio mayor 40[58] · Serie 117». Con serie que cuenta, se marcan sus últimas cifras y todo el premio mayor.
 */
export function premioMarcado(rifa: Pick<Rifa, "cantidadBoletos">, resultado: ResultadoSorteo): { texto: string; marcado?: boolean }[] {
  const cuentan = reglaSorteo(rifa.cantidadBoletos).cifrasQueCuentan;
  const premio = resultado.premioMayor;
  const serie = resultado.serie;
  const partes: { texto: string; marcado?: boolean }[] = [{ texto: "Premio mayor " }];
  if (cuentan <= premio.length) {
    partes.push({ texto: premio.slice(0, premio.length - cuentan) }, { texto: premio.slice(-cuentan), marcado: true });
    if (serie) partes.push({ texto: ` · Serie ${serie}` });
  } else {
    const deSerie = cuentan - premio.length;
    partes.push({ texto: premio, marcado: true });
    if (serie) partes.push({ texto: ` · Serie ${serie.slice(0, serie.length - deSerie)}` }, { texto: serie.slice(-deSerie), marcado: true });
  }
  return partes.filter((p) => p.texto.length > 0);
}

/** «Faltan: respaldo de la cédula, selfie y autorización.» */
export function textoFaltan(faltan: string[]): string {
  if (faltan.length === 0) return "";
  if (faltan.length === 1) return `Falta: ${faltan[0]}.`;
  return `Faltan: ${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}.`;
}

/** «1,2 MB» o «850 KB». */
export function pesoArchivo(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Extrae un código de boleto (CLV-0427-7KQ2) de un texto o un enlace del QR. */
export function codigoDeTexto(texto: string): string | null {
  const m = texto.toUpperCase().match(/CLV-\d{4,}-[A-Z0-9]{4}/);
  return m ? m[0] : null;
}

/**
 * Formato del campo de código mientras se escribe: «CLV-» y el guion antes de las 4 últimas
 * (el número puede tener 4 cifras o más). Ej.: «clv04277kq2» → «CLV-0427-7KQ2».
 */
export function formatearCodigo(valor: string): string {
  let t = valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
  // El código de un respaldo de entrega: «rc00142» → «RC-00142».
  if (t.startsWith("RC")) {
    const cifras = t.slice(2).replace(/\D/g, "").slice(0, 8);
    return cifras || valor.includes("-") ? `RC-${cifras}` : "RC";
  }
  if (t === "R") return t;
  if (t.startsWith("CLV")) t = t.slice(3);
  else if ("CLV".startsWith(t)) return t;
  const cuerpo = t.slice(0, 11);
  if (cuerpo.length === 0) return valor.includes("-") ? "CLV-" : "CLV";
  if (cuerpo.length < 8) return `CLV-${cuerpo}`;
  return `CLV-${cuerpo.slice(0, -4)}-${cuerpo.slice(-4)}`;
}
