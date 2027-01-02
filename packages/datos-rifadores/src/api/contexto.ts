import type { ArchivoParaSubir, ArchivoSubido, PropositoArchivo } from '../tipos';

type Init = RequestInit & { json?: unknown };

/** Lo que `crearRepositorioApi` les presta a los módulos de esta carpeta. */
export interface ContextoApi {
  /** Llamada con sesión; en ensayo entra sola. */
  conSesion: <T>(ruta: string, init?: Init) => Promise<T>;
  /** Lo mismo, para una llamada cruda (archivos). */
  protegida: <T>(llamar: () => Promise<T>) => Promise<T>;
  /** Sin sesión: rutas públicas. */
  pedir: <T>(ruta: string, init?: Init) => Promise<T>;
  /** Lo igual para todos que se pide seguido: sin sesión, sin idioma y sin encabezados propios. */
  pedirPublico: <T>(ruta: string) => Promise<T>;
  pedirCrudo: (ruta: string, init?: Init) => Promise<Response>;
  /** Recorre las páginas de una lista con cursor, hasta 200 elementos. */
  todas: <T>(ruta: string) => Promise<T[]>;
  subir: (proposito: PropositoArchivo, archivo: ArchivoParaSubir, nombre?: string) => Promise<ArchivoSubido>;
  rutaRifa: (id: string) => string;
  /** Ruta de una foto pública («/perfiles/US-200005/foto?v=…») → `{ foto }` con la dirección completa, o nada. */
  fotoDe: (ruta: string | null | undefined) => { foto?: string };
  /** Borra lo que se recordaba: lo próximo que se pida llega fresco. */
  olvidar: () => void;
}
