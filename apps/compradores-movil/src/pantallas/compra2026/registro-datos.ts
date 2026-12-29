/** Del formulario de una sola pantalla a los datos que pide la norma, y al revés. */
import type { BorradorJugador, CampoLectura, DatosJugador } from "@clover/datos-compradores";

/** Lo que se ve en el formulario: «Nombres» y «Apellidos» van en un solo campo cada uno, y las fechas en DD/MM/AAAA. */
export interface Formulario {
  nombres: string;
  apellidos: string;
  fechas: Record<CampoFecha, string>;
}
export type CampoFecha = "fechaExpedicion" | "fechaNacimiento" | "vencimientoDocumento";

const UNIDAS = new Set(["de", "del", "la", "las", "los", "san", "santa", "da", "di", "van", "von"]);

/** «Laura Marcela» → [Laura, Marcela]; «De la Cruz Pérez» → [De la Cruz, Pérez]. */
export function partirEnDos(texto: string): [string, string] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  let corte = 1;
  while (corte < palabras.length && UNIDAS.has((palabras[corte - 1] ?? "").toLowerCase())) corte += 1;
  return [palabras.slice(0, corte).join(" "), palabras.slice(corte).join(" ")];
}

const juntar = (a?: string, b?: string) => [a, b].filter(Boolean).join(" ");

/** «2012-03-14» → «14/03/2012». */
export const fechaEscrita = (iso?: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/** Pone las barras mientras se escribe: «14032012» → «14/03/2012». */
export function conBarras(texto: string): string {
  const n = texto.replace(/\D/g, "").slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join("/");
}

/** «14/03/2012» → «2012-03-14». A medias o vacía: tal cual, para que la validación diga qué revisar. */
export function fechaIso(texto: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : texto.trim();
}

export const formularioDe = (d: BorradorJugador): Formulario => ({
  nombres: juntar(d.primerNombre, d.segundoNombre),
  apellidos: juntar(d.primerApellido, d.segundoApellido),
  fechas: { fechaExpedicion: fechaEscrita(d.fechaExpedicion), fechaNacimiento: fechaEscrita(d.fechaNacimiento), vencimientoDocumento: fechaEscrita(d.vencimientoDocumento) },
});

/** Une lo escrito con lo demás del borrador. La autorización de datos se dio al crear la cuenta. */
export function datosDe(d: BorradorJugador, f: Formulario): DatosJugador {
  const [primerNombre, segundoNombre] = partirEnDos(f.nombres);
  const [primerApellido, segundoApellido] = partirEnDos(f.apellidos);
  const salida = {
    ...d,
    primerNombre,
    primerApellido,
    fechaExpedicion: fechaIso(f.fechas.fechaExpedicion),
    fechaNacimiento: fechaIso(f.fechas.fechaNacimiento),
    correo: (d.correo ?? "").trim(),
    autorizaDatos: true,
  } as DatosJugador;
  delete salida.segundoNombre;
  delete salida.segundoApellido;
  delete salida.vencimientoDocumento;
  if (segundoNombre) salida.segundoNombre = segundoNombre;
  if (segundoApellido) salida.segundoApellido = segundoApellido;
  if (f.fechas.vencimientoDocumento) salida.vencimientoDocumento = fechaIso(f.fechas.vencimientoDocumento);
  return salida;
}

/** Los datos de la norma que caben en un mismo campo de la pantalla. */
export const CAMPO_VISIBLE: Partial<Record<keyof DatosJugador, string>> = { primerNombre: "nombres", segundoNombre: "nombres", primerApellido: "apellidos", segundoApellido: "apellidos" };
export const visibleDe = (campo: string): string => CAMPO_VISIBLE[campo as keyof DatosJugador] ?? campo;

/** Los campos de la pantalla que hay que revisar tras leer el documento, sin repetir. */
export const porRevisarDe = (campos: readonly CampoLectura[]): string[] => [...new Set(campos.map(visibleDe))];
