/**
 * Idioma, país y textos legales, y la videollamada de verificación.
 * Idioma y país son dos cosas: se puede usar la app en inglés y rifar en Colombia. Se decide por código, nunca por el
 * texto que llega (cambia con el idioma).
 */
import type { InstanteISO, Verificacion } from '../tipos';

export type CodigoIdioma = 'es' | 'en' | 'pt';
export type ClaveTextoLegal = 'terminos' | 'terminos-rifadores' | 'politica-datos';

export interface IdiomaApp {
  codigo: CodigoIdioma;
  /** En su propio idioma: «Português». */
  nombre: string;
}

export interface PaisApp {
  /** ISO de 2 letras. */
  codigo: string;
  nombre: string;
  /** `false`: todavía no se puede elegir. */
  activo: boolean;
  moneda: string;
}

export interface PreferenciasRegion {
  /** `null`: el del navegador. */
  idioma: CodigoIdioma | null;
  pais: string;
}

export interface TextoLegal {
  clave: ClaveTextoLegal;
  /** En el que viene. Si no hay traducción, es el del país. */
  idioma: CodigoIdioma;
  version: string;
  titulo: string;
  corto: { titulo: string; texto: string }[];
  puntos: { titulo: string; texto: string }[];
  /** `false`: es una traducción para leer; vale el idioma del país. */
  vale: boolean;
  /** Va arriba de una traducción. */
  aviso?: string;
  /** «Por revisar por abogado». Mientras llegue, el texto es un borrador y así se muestra. */
  porRevisar?: string;
}

export interface TextoPendiente {
  clave: ClaveTextoLegal;
  titulo: string;
  version: string;
}

export interface MisTextosLegales {
  aceptados: { clave: ClaveTextoLegal; version: string; idioma: string; cuando: InstanteISO }[];
  /** Versiones vigentes sin aceptar. No frenan nada, salvo publicar o cobrar. */
  pendientes: TextoPendiente[];
}

export interface ServiciosInternacional {
  listarIdiomas(): Promise<IdiomaApp[]>;
  listarPaises(): Promise<PaisApp[]>;
  obtenerPreferenciasRegion(): Promise<PreferenciasRegion>;
  guardarPreferenciasRegion(cambios: Partial<PreferenciasRegion>): Promise<PreferenciasRegion>;
  /** Sin idioma, el de la app. */
  leerTextoLegal(clave: ClaveTextoLegal, idioma?: CodigoIdioma): Promise<TextoLegal>;
  misTextosLegales(): Promise<MisTextosLegales>;
  /** `TEXTO_CON_OTRA_VERSION`: ya hay otra versión, toca leerla de nuevo. */
  aceptarTextoLegal(texto: { clave: ClaveTextoLegal; version: string; idioma: CodigoIdioma }): Promise<MisTextosLegales>;
  /** En vez de las fotos: una persona de Clover llama y verifica la identidad. */
  pedirVideollamada(): Promise<Verificacion>;
}
