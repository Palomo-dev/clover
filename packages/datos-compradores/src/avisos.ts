/** Bandeja de avisos: lo que Clover le contó a la persona, con a dónde lleva cada uno. */
import type { FechaISO, Id } from './tipos';

/** Dibujo del aviso. Uno que no esté en la lista se muestra como `campana`. */
export type IconoAviso =
  | 'boleto'
  | 'regalo'
  | 'corona'
  | 'reloj'
  | 'cadena'
  | 'persona'
  | 'campana'
  | 'chat'
  | 'video'
  | 'plata'
  | 'escudo'
  | 'alerta';

export interface AvisoBandeja {
  id: Id;
  /** «ganaste», «resultado», «mensaje», «regalo»… */
  tipo: string;
  icono: IconoAviso;
  titulo: string;
  detalle: string;
  fecha: FechaISO;
  leido: boolean;
  /** A dónde lleva. `ruta` es de la web; `pantalla` y `datos` son para la app del celular. */
  enlace?: { pantalla: string; ruta: string; datos: Record<string, string> };
}

export interface PaginaAvisos {
  avisos: AvisoBandeja[];
  total: number;
  /** Página siguiente, si hay. */
  siguiente?: number;
}

export interface MetodosAvisos {
  avisos(opciones?: { soloNoLeidos?: boolean; pagina?: number }): Promise<PaginaAvisos>;
  avisosNoLeidos(): Promise<number>;
  /** Devuelve cuántos quedan sin leer. */
  leerAviso(id: Id): Promise<number>;
  leerTodosLosAvisos(): Promise<number>;
}

/** «Hoy», «Ayer» o la fecha, en hora de Colombia. */
export function grupoDeAviso(fecha: FechaISO, ahora: Date): 'hoy' | 'ayer' | 'antes' {
  const dia = (t: number) => Math.floor((t - 5 * 3_600_000) / 86_400_000);
  const d = dia(ahora.getTime()) - dia(Date.parse(fecha));
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : 'antes';
}
