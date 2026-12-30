/** Las fechas de un sorteo dichas como en una conversación: «viernes 1 de enero», «jue 31/12, 23:00». */
import { fechaCorta, hora } from "@/locales/formato";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «2027-01-01» o una fecha con hora de Bogotá. */
const partes = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return { a, m, d, semana: DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] ?? "" };
};
export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** «viernes 1 de enero». */
export const diaLargo = (iso: string) => {
  const { m, d, semana } = partes(iso);
  return `${semana} ${d} de ${MESES[m - 1]}`;
};
/** «sábado 2». */
export const diaCorto = (iso: string) => {
  const { d, semana } = partes(iso);
  return `${semana} ${d}`;
};
export const semanaDe = (iso: string) => partes(iso).semana;
export const anioDe = (iso: string) => String(partes(iso).a);
/** «jue 31/12, 23:00». */
export const vence = (iso: string) => `${partes(iso).semana.slice(0, 3)} ${fechaCorta(iso).slice(0, 5)}, ${hora(iso)}`;
/** «Jueves 31/12, 23:00». */
export const venceLargo = (iso: string) => `${mayuscula(partes(iso).semana)} ${fechaCorta(iso).slice(0, 5)}, ${hora(iso)}`;
